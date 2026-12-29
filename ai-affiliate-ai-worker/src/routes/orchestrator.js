import { applyCorsHeaders, jsonError, jsonOk } from "../lib/response.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadManagedTavilyAccounts } from "../lib/tavilyAccounts.js";
import { applySecretPlaceholder, detectSecretProvider, isHostAllowedForProvider, resolveDynamicSecretPool } from "../lib/dynamicSecrets.js";
import { loadAiPermissionsMap, mapOrchestratorToolToPermissionKey } from "../lib/aiPermissions.js";
import { loadActivePromptByKey } from "../lib/aiLearnings.js";
import { handleChatLearningCoach } from "./learnings.js";
import { callTavilyExtract, callTavilySearch, cleanImageUrls, handleEnrichProduct } from "./enrichProduct.js";
import { handleGenerateScript } from "./script.js";
import { handleGenerateImage } from "./image.js";
import { handleGenerateVoice } from "./voice.js";
import { handleQaVideo } from "./qa.js";
import {
  callD1,
  computeWordOverlap,
  d1Fetch,
  detectExistingPromptAlias,
  extractReasoningText,
  fetchAllRules,
  fetchGroupedPrompts,
  normScope,
  parseRuleId,
  pickProductFields,
  renderTemplateStr,
  resolveLlm,
  sanitizeTavilyPatch,
} from "./orchestrator/helpers.js";
import {
  ORCHESTRATOR_TOOLS,
  SYSTEM_PROMPT,
  buildDynamicToolDef,
  loadDynamicAiTools,
} from "./orchestrator/tools.js";
import {
  autoLearnAfterTurn,
  buildMemoryBlock,
  loadSystemMap,
} from "./orchestrator/memory.js";

async function runOrchestrateCore(env, body, emit = () => {}, ctx = null) {
  const startedAt = Date.now();
  const llmResolved = await resolveLlm(env);
  if (!llmResolved || !llmResolved.ok || !llmResolved.candidates?.length) {
    throw Object.assign(
      new Error(llmResolved?.error || "Chưa có tài khoản LLM khả dụng trong Cấu hình AI."),
      { status: 400 }
    );
  }
  const llmCandidates = llmResolved.candidates;
  let activeCandidateIdx = 0;
  let llm = llmCandidates[activeCandidateIdx];

  const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
  const history = rawMessages
    .slice(-14)
    .map((m) => ({
      role: m?.role === "assistant" ? "assistant" : "user",
      content: String(m?.content || "").trim(),
    }))
    .filter((m) => m.content);

  if (!history.length) {
    throw Object.assign(new Error("Vui lòng nhập nội dung yêu cầu."), { status: 400 });
  }

  const toolTrace = [];
  const reasoningLog = [];
  const proposals = [];
  let cachedRules = null;

  const getRules = async () => {
    if (!cachedRules) cachedRules = await fetchAllRules(env);
    return cachedRules;
  };

  const initialUserMsg = [...history].reverse().find((m) => m.role === "user")?.content || "";
  const memoryBlock = await buildMemoryBlock(env, getRules, initialUserMsg);
  const messages = [{ role: "system", content: SYSTEM_PROMPT + memoryBlock }, ...history];

  const permsMap = await loadAiPermissionsMap(env);
  const dynamicToolsList = await loadDynamicAiTools(env);
  const dynamicToolsMap = new Map(dynamicToolsList.map((r) => [String(r.tool_name), r]));
  let finalReply = "";
  let emptyPromiseNudges = 0;
  const isCfGateway = String(llm.baseUrl || "").includes("gateway.ai.cloudflare.com");
  let useIncludeReasoning = !isCfGateway;

  for (let round = 0; round < 8; round++) {
    emit("status", {
      text: round === 0 ? "Đang phân tích yêu cầu & chọn tool phù hợp..." : "Đang tổng hợp dữ liệu từ D1...",
      round,
    });

    const buildBody = (withReasoning) => ({
      model: llm.model,
      messages,
      tools: (() => {
        const builtin = ORCHESTRATOR_TOOLS.filter((t) => {
          const perm = permsMap.get(mapOrchestratorToolToPermissionKey(t?.function?.name));
          return !perm || perm.mode !== "off";
        });
        const seen = new Set(builtin.map((t) => String(t?.function?.name || "").trim()).filter(Boolean));
        const dyn = dynamicToolsList
          .map(buildDynamicToolDef)
          .filter((t) => {
            const name = String(t?.function?.name || "").trim();
            if (!name || seen.has(name)) return false;
            seen.add(name);
            return true;
          });
        return [...builtin, ...dyn];
      })(),
      tool_choice: "auto",
      max_tokens: 2200,
      ...(withReasoning ? { include_reasoning: true } : {}),
    });

    const llmHeaders = {
      Authorization: `Bearer ${llm.apiKey}`,
      "Content-Type": "application/json",
      "X-Title": "AI Affiliate Orchestrator",
      ...(isCfGateway
        ? { "cf-aig-authorization": `Bearer ${String(env?.CF_AIG_TOKEN || llm.apiKey || "").trim()}` }
        : {}),
    };

    let res = null;
    let payload = {};
    const isFailoverStatus = (s) => s === 401 || s === 402 || s === 403 || s === 429 || s === 502 || s === 503 || s === 504;

    for (let attemptIdx = activeCandidateIdx; attemptIdx < llmCandidates.length; attemptIdx++) {
      const candidate = llmCandidates[attemptIdx];
      const candIsCfGw = String(candidate.baseUrl || "").includes("gateway.ai.cloudflare.com");
      const candHeaders = {
        Authorization: `Bearer ${candidate.apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "AI Affiliate Orchestrator",
        ...(candIsCfGw
          ? { "cf-aig-authorization": `Bearer ${String(env?.CF_AIG_TOKEN || candidate.apiKey || "").trim()}` }
          : {}),
      };
      const candUseReasoning = !candIsCfGw && useIncludeReasoning;
      const bodyObj = { ...buildBody(candUseReasoning), model: candidate.model };
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), Number(env?.LLM_TIMEOUT_MS || 45000));
        try {
          res = await fetch(`${candidate.baseUrl}/chat/completions`, {
            method: "POST",
            headers: candHeaders,
            body: JSON.stringify(bodyObj),
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timer);
        }
        payload = await res.json().catch(() => ({}));
      } catch (fetchErr) {
        console.warn("[orchestrator] LLM fetch failed for candidate", candidate.label, String(fetchErr?.message || fetchErr));
        if (attemptIdx + 1 < llmCandidates.length) {
          emit("status", { text: `Tài khoản "${candidate.label}" lỗi kết nối → chuyển sang "${llmCandidates[attemptIdx + 1].label}"...`, round });
          continue;
        }
        throw Object.assign(new Error(`Lỗi kết nối LLM (${candidate.label}): ${String(fetchErr?.message || fetchErr)}`), { status: 504 });
      }

      if (res.ok || !isFailoverStatus(res.status) || attemptIdx + 1 >= llmCandidates.length) {
        activeCandidateIdx = attemptIdx;
        llm = candidate;
        break;
      }

      console.warn("[orchestrator] LLM failover", { from: candidate.label, status: res.status, to: llmCandidates[attemptIdx + 1].label });
      emit("status", {
        text: `Tài khoản "${candidate.label}" trả HTTP ${res.status} → tự chuyển sang "${llmCandidates[attemptIdx + 1].label}"...`,
        round,
      });
    }

    // Nếu provider không chấp nhận include_reasoning thì thử lại ngay không kèm cờ này
    const retryErrText = String(
      payload?.error?.message ||
      (Array.isArray(payload) ? payload?.[0]?.error?.message || payload?.[0]?.message : "") ||
      ""
    );
    if (!res.ok && useIncludeReasoning && res.status === 400 && /reasoning/i.test(retryErrText)) {
      useIncludeReasoning = false;
      const retryIsCfGw = String(llm.baseUrl || "").includes("gateway.ai.cloudflare.com");
      const retryHeaders = {
        Authorization: `Bearer ${llm.apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "AI Affiliate Orchestrator",
        ...(retryIsCfGw
          ? { "cf-aig-authorization": `Bearer ${String(env?.CF_AIG_TOKEN || llm.apiKey || "").trim()}` }
          : {}),
      };
      const retryCtrl = new AbortController();
      const retryTimer = setTimeout(() => retryCtrl.abort(), Number(env?.LLM_TIMEOUT_MS || 45000));
      try {
        res = await fetch(`${llm.baseUrl}/chat/completions`, {
          method: "POST",
          headers: retryHeaders,
          body: JSON.stringify({ ...buildBody(false), model: llm.model }),
          signal: retryCtrl.signal,
        });
      } finally {
        clearTimeout(retryTimer);
      }
      payload = await res.json().catch(() => ({}));
    }

    if (!res.ok) {
      const errMsg = String(payload?.error?.message || "");
      // Nếu model không hỗ trợ tool calling -> fallback êm về chat-learning-coach
      if (round === 0 && /tool|function/i.test(errMsg)) {
        emit("status", { text: "Model chưa hỗ trợ Tool Calling → đang chuyển sang Rule Coach..." });
        const fb = await handleChatLearningCoach(env, body);
        const fbJson = await fb.json().catch(() => ({}));
        if (fbJson?.success && fbJson?.data) {
          const d = fbJson.data;
          return {
            reply: d.reply,
            proposals: d.proposal ? [{ ...d.proposal, kind: "rule" }] : [],
            clarify_options: Array.isArray(d.options) ? d.options : [],
            tool_trace: [{ tool: "fallback_coach", summary: "Model chưa hỗ trợ Tool Calling → tự chuyển sang Rule Coach." }],
            reasoning_log: reasoningLog,
            elapsed_ms: Date.now() - startedAt,
            model: llm.model,
          };
        }
      }
      const cfErrMsg =
        errMsg ||
        (typeof payload?.error === "string" ? payload.error : "") ||
        payload?.errors?.[0]?.message ||
        (Array.isArray(payload) ? payload?.[0]?.error?.message || payload?.[0]?.message : "") ||
        payload?.message ||
        (payload && Object.keys(payload).length > 0 ? JSON.stringify(payload).slice(0, 400) : "") ||
        "";
      throw Object.assign(new Error(`Lỗi LLM (${res.status}): ${cfErrMsg || "Không rõ"}`), { status: 502 });
    }

    const msg = payload?.choices?.[0]?.message || {};
    const reasoningText = extractReasoningText(msg);
    if (reasoningText) {
      reasoningLog.push(reasoningText);
      emit("reasoning", { text: reasoningText, round });
    }

    const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];

    if (!toolCalls.length) {
      const candidate = String(msg.content || "").trim();
      const isEmptyPromise =
        emptyPromiseNudges < 2 &&
        round < 6 &&
        /(vui lòng chờ|chờ một chút|đợi một chút|đang thực hiện|sẽ thực hiện|sẽ gọi|sẽ truy vấn|sẽ kiểm tra|không phản hồi cho đến khi|blocking call)/i.test(candidate);
      if (isEmptyPromise) {
        emptyPromiseNudges += 1;
        emit("status", { text: "Phát hiện AI chưa gọi tool thật — đang ép gọi tool trực tiếp...", round });
        messages.push({ role: "assistant", content: candidate });
        messages.push({
          role: "user",
          content: "HỆ THỐNG: Bạn CHƯA gọi bất kỳ tool nào trong lượt vừa rồi (chỉ viết văn bản). Hãy PHÁT tool_calls thật ngay bây giờ để thực hiện các bước bạn vừa nói, TUYỆT ĐỐI không viết 'vui lòng chờ' hay mô tả trước.",
        });
        continue;
      }
      finalReply = candidate;
      break;
    }

    messages.push({
      role: "assistant",
      content: msg.content || "",
      tool_calls: toolCalls,
    });

    for (const tc of toolCalls) {
      const fnName = String(tc?.function?.name || "");
      let args = {};
      try {
        args = JSON.parse(tc?.function?.arguments || "{}");
      } catch {
        args = {};
      }

      const startLabels = {
        list_prompts: "Đang đọc động danh sách prompt_key trong D1...",
        get_prompt_versions: `Đang đọc lịch sử phiên bản "${String(args.prompt_key || "")}"...`,
        propose_activate_prompt: `Đang tạo đề xuất rollback về prompt #${parseRuleId(args.id) || "?"}...`,
        list_rules: "Đang đọc danh sách quy tắc trong D1...",
        get_rule: `Đang mở chi tiết quy tắc #${parseRuleId(args.id) || "?"}...`,
        get_active_prompt: `Đang đọc prompt gốc "${String(args.prompt_key || "")}"...`,
        get_tavily_config: "Đang đọc cấu hình Tavily hiện tại...",
        list_products: "Đang đọc sản phẩm gần đây từ D1...",
        list_videos: "Đang đọc kịch bản/video gần đây từ D1...",
        propose_create_rule: "Đang tạo thẻ đề xuất quy tắc mới...",
        propose_update_rule: `Đang kiểm tra & tạo đề xuất cập nhật #${parseRuleId(args.id) || "?"}...`,
        propose_reject_rule: `Đang tạo đề xuất bỏ qua #${parseRuleId(args.id) || "?"}...`,
        propose_publish_prompt: `Đang chuẩn bị bản xuất bản prompt "${String(args.prompt_key || "")}"...`,
        propose_update_tavily_config: "Đang kiểm tra whitelist cấu hình Tavily...",
      };
      emit("tool_start", { tool: fnName, summary: startLabels[fnName] || `Đang gọi ${fnName}...` });

      let toolOutput = { ok: false, error: `Unknown tool: ${fnName}` };
      let traceSummary = fnName;

      // ---- READ TOOLS ----
      if (fnName === "list_prompts") {
        const groups = await fetchGroupedPrompts(env);
        traceSummary = `Đọc động ${groups.length} prompt_key từ D1`;
        toolOutput = {
          count: groups.length,
          prompts: groups.map((g) => ({
            prompt_key: g.prompt_key,
            name: g.active?.name || g.prompt_key,
            active_id: g.active?.id || null,
            active_version: Number(g.active?.version || 1),
            latest_version: Number(g.latest_version || 1),
            version_count: Number(g.version_count || g.versions?.length || 1),
            model_name: g.active?.model_name || "",
            system_prompt_preview: String(g.active?.system_prompt || "").slice(0, 260),
          })),
        };
      } else if (fnName === "get_prompt_versions") {
        const key = String(args.prompt_key || "").trim();
        const groups = await fetchGroupedPrompts(env);
        const found = groups.find((g) => g.prompt_key === key);
        traceSummary = found ? `Đọc ${found.versions.length} phiên bản của ${key}` : `Không thấy ${key}`;
        toolOutput = found
          ? {
              prompt_key: key,
              active_id: found.active?.id || null,
              versions: found.versions.map((v) => ({
                id: Number(v.id),
                version: Number(v.version || 1),
                name: v.name,
                is_active: Number(v.is_active ?? 0) === 1,
                system_prompt_preview: String(v.system_prompt || "").slice(0, 220),
              })),
            }
          : { ok: false, error: `Không tìm thấy prompt_key: ${key}` };
      } else if (fnName === "list_rules") {
        const all = await getRules();
        const filtered = all.filter((r) => {
          if (args.scope && normScope(r.scope) !== normScope(args.scope)) return false;
          if (args.status && String(r.status) !== String(args.status)) return false;
          return true;
        });
        traceSummary = `Đọc ${filtered.length} quy tắc${args.scope ? ` [${args.scope}]` : ""}${args.status ? ` (${args.status})` : ""}`;
        toolOutput = {
          count: filtered.length,
          rules: filtered.map((r) => ({
            id: Number(r.id),
            scope: normScope(r.scope),
            status: r.status,
            update_count: Number(r.update_count || 0),
            rule_text: String(r.rule_text || ""),
          })),
        };
      } else if (fnName === "get_rule") {
        const id = parseRuleId(args.id);
        const all = await getRules();
        const found = all.find((r) => Number(r.id) === id);
        traceSummary = found ? `Đọc chi tiết #${id} [${normScope(found.scope)}]` : `Không thấy #${id}`;
        toolOutput = found
          ? {
              id: Number(found.id),
              scope: normScope(found.scope),
              status: found.status,
              update_count: Number(found.update_count || 0),
              rule_text: String(found.rule_text || ""),
              note: found.note || "",
            }
          : { ok: false, error: `Không tìm thấy quy tắc #${id}` };
      } else if (fnName === "get_active_prompt") {
        const key = String(args.prompt_key || "").trim();
        const pr = await loadActivePromptByKey(env, key);
        traceSummary = pr ? `Đọc prompt ${key} (v${pr.version || 1})` : `Không thấy ${key}`;
        toolOutput = pr
          ? {
              prompt_key: pr.prompt_key,
              name: pr.name,
              version: Number(pr.version || 1),
              system_prompt: String(pr.system_prompt || ""),
              user_template: String(pr.user_template || ""),
            }
          : { ok: false, error: `Không tìm thấy prompt active cho key: ${key}` };
      } else if (fnName === "get_tavily_config") {
        const cfgRes = await d1Fetch(env, "/api/tavily-config").then((r) => r.json()).catch(() => null);
        traceSummary = "Đọc cấu hình Tavily hiện tại";
        toolOutput = cfgRes?.data || { ok: false, error: "Không đọc được tavily_config" };
      } else if (fnName === "list_products") {
        const lim = Math.max(1, Math.min(20, Number(args.limit || 10)));
        const pRes = await d1Fetch(env, `/api/products?limit=${lim}`).then((r) => r.json()).catch(() => ({ data: [] }));
        const list = Array.isArray(pRes?.data) ? pRes.data : [];
        traceSummary = `Đọc ${list.length} sản phẩm gần đây`;
        toolOutput = {
          count: list.length,
          products: list.map((p) => ({
            id: p.id,
            title: p.title,
            price: p.price,
            category: p.category,
            review_count: p.review_count,
            description: String(p.description || "").slice(0, 180),
          })),
        };
      } else if (fnName === "list_videos") {
        const lim = Math.max(1, Math.min(20, Number(args.limit || 10)));
        const vRes = await d1Fetch(env, `/api/videos?limit=${lim}`).then((r) => r.json()).catch(() => ({ data: [] }));
        const list = Array.isArray(vRes?.data) ? vRes.data : [];
        traceSummary = `Đọc ${list.length} kịch bản/video`;
        toolOutput = {
          count: list.length,
          videos: list.map((v) => ({
            id: v.id,
            status: v.status,
            hook_text: String(v.hook_text || "").slice(0, 140),
            title_caption: String(v.title_caption || "").slice(0, 120),
          })),
        };
      }
      else if (fnName === "delete_product") {
        const pid = Number(args.product_id || 0);
        const reason = String(args.reason || "Xóa sản phẩm qua AI Orchestrator").trim();
        if (!pid) {
          traceSummary = "Chặn xóa SP (thiếu product_id)";
          toolOutput = { ok: false, error: "Thiếu product_id hợp lệ." };
        } else {
          const products = await callD1(env, "/api/products");
          const found = Array.isArray(products) ? products.find((x) => Number(x.id) === pid) : null;
          if (!found) {
            traceSummary = `Không tìm thấy SP #${pid}`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} không tồn tại.` };
          } else if (Number(found.locked_by_user || 0) === 1) {
            traceSummary = `Bỏ qua xóa SP #${pid} (đang khóa tay)`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} đang bị khóa tay (locked_by_user = 1).` };
          } else {
            await callD1(env, `/api/products/${pid}`, { method: "DELETE" });
            await callD1(env, "/api/ai-decision-logs", {
              method: "POST",
              body: JSON.stringify({ actor: "ai", action: "delete_product", target_type: "product", target_id: pid, reason }),
            }).catch(() => {});
            traceSummary = `Đã xóa SP #${pid} (${found.title})`;
            toolOutput = { ok: true, deleted_id: pid, title: found.title };
          }
        }
      } else if (fnName === "delete_video") {
        const vid = Number(args.video_id || 0);
        const reason = String(args.reason || "Xóa video qua AI Orchestrator").trim();
        if (!vid) {
          traceSummary = "Chặn xóa video (thiếu video_id)";
          toolOutput = { ok: false, error: "Thiếu video_id hợp lệ." };
        } else {
          const videos = await callD1(env, "/api/videos");
          const found = Array.isArray(videos) ? videos.find((x) => Number(x.id) === vid) : null;
          if (!found) {
            traceSummary = `Không tìm thấy Video #${vid}`;
            toolOutput = { ok: false, error: `Video #${vid} không tồn tại.` };
          } else if (Number(found.manual_override || 0) === 1) {
            traceSummary = `Bỏ qua xóa Video #${vid} (đang khóa tay)`;
            toolOutput = { ok: false, error: `Video #${vid} đang bị khóa tay (manual_override = 1).` };
          } else {
            await callD1(env, `/api/videos/${vid}`, { method: "DELETE" });
            await callD1(env, "/api/ai-decision-logs", {
              method: "POST",
              body: JSON.stringify({ actor: "ai", action: "delete_video", target_type: "video", target_id: vid, reason }),
            }).catch(() => {});
            traceSummary = `Đã xóa Video #${vid}`;
            toolOutput = { ok: true, deleted_id: vid };
          }
        }
      } else if (fnName === "run_video_qa") {
        const vid = Number(args.video_id || 0);
        if (!vid) {
          traceSummary = "Chặn chấm QA (thiếu video_id)";
          toolOutput = { ok: false, error: "Thiếu video_id hợp lệ." };
        } else {
          const videos = await callD1(env, "/api/videos");
          const video = Array.isArray(videos) ? videos.find((x) => Number(x.id) === vid) : null;
          if (!video) {
            traceSummary = `Không tìm thấy Video #${vid}`;
            toolOutput = { ok: false, error: `Video #${vid} không tồn tại.` };
          } else {
            const products = await callD1(env, "/api/products").catch(() => []);
            const product = Array.isArray(products) ? products.find((p) => Number(p.id) === Number(video.product_id)) : {};
            const qaRes = await handleQaVideo(env, { video, product });
            const qaJson = await qaRes.json().catch(() => null);
            const qa = qaJson?.data || {};
            await callD1(env, `/api/videos/${vid}`, {
              method: "PATCH",
              body: JSON.stringify({ qa_score: qa.score ?? null, qa_notes: qa.summary || null }),
            }).catch(() => {});
            await callD1(env, "/api/ai-decision-logs", {
              method: "POST",
              body: JSON.stringify({
                actor: "ai",
                action: "run_video_qa",
                target_type: "video",
                target_id: vid,
                reason: qa.summary || `QA score: ${qa.score}/100`,
                meta: qa,
              }),
            }).catch(() => {});
            traceSummary = `Chấm QA Video #${vid}: ${qa.score}/100 (${qa.decision})`;
            toolOutput = { ok: true, video_id: vid, qa };
          }
        }
      } else if (fnName === "generate_image") {
        const pid = Number(args.product_id || 0);
        if (!pid) {
          traceSummary = "Chặn sinh ảnh (thiếu product_id)";
          toolOutput = { ok: false, error: "Thiếu product_id hợp lệ." };
        } else {
          const products = await callD1(env, "/api/products");
          const product = Array.isArray(products) ? products.find((x) => Number(x.id) === pid) : null;
          if (!product) {
            traceSummary = `Không tìm thấy SP #${pid}`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} không tồn tại.` };
          } else {
            const imgRes = await handleGenerateImage(env, {
              product,
              custom_prompt: String(args.custom_prompt || ""),
              aspect_ratio: String(args.aspect_ratio || "9:16"),
              reference_image_url: product.thumbnail_url || "",
            });
            const imgJson = await imgRes.json().catch(() => null);
            if (!imgRes.ok || !imgJson?.success) {
              traceSummary = `Sinh ảnh SP #${pid} lỗi`;
              toolOutput = { ok: false, error: imgJson?.error || `Lỗi sinh ảnh HTTP ${imgRes.status}` };
            } else {
              const data = imgJson.data || {};
              const vid = Number(args.video_id || 0);
              const rawSource = String(data.image_data_url || data.image_url || "").trim();

              // Bước 2: ghi log quota Neurons giống giao diện web
              if (data.neurons_used) {
                await callD1(env, "/api/ai-usage/log", {
                  method: "POST",
                  body: JSON.stringify({
                    model: data.model || "cf-workers-ai",
                    neurons: Number(data.neurons_used || 0),
                    action: "generate-image",
                  }),
                }).catch(() => {});
              }

              // Bước 3: upload ảnh lên Cloudinary qua /api/upload/image-from-url
              let uploadedUrl = "";
              let uploadError = "";
              if (rawSource) {
                const upRes = await d1Fetch(env, "/api/upload/image-from-url", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    source: rawSource,
                    folder: vid ? "ai-affiliate/videos" : "ai-affiliate/products",
                  }),
                }).then((r) => r.json()).catch((e) => ({ success: false, error: e?.message || "Lỗi upload Cloudinary" }));
                if (upRes?.success && (upRes?.data?.url || upRes?.data?.secure_url)) {
                  uploadedUrl = String(upRes.data.secure_url || upRes.data.url).trim();
                } else {
                  uploadError = String(upRes?.error || "Upload Cloudinary thất bại");
                }
              }

              // Bước 4: LUÔN lưu ảnh AI vào product_images (source='ai') để nằm đúng dưới sản phẩm
              // (và nếu có video_id thì gắn thêm vào video_images mà không ghi đè cảnh cũ)
              let savedToTable = "";
              if (uploadedUrl) {
                await callD1(env, `/api/products/${pid}/images`, {
                  method: "POST",
                  body: JSON.stringify({ image_url: uploadedUrl, source: "ai" }),
                }).catch(() => {});
                savedToTable = "product_images(source=ai)";

                if (vid) {
                  await callD1(env, `/api/videos/${vid}`, {
                    method: "PATCH",
                    body: JSON.stringify({ image_status: "done" }),
                  }).catch(() => {});
                  const existingVimgs = await callD1(env, `/api/videos/${vid}/images`).catch(() => []);
                  const existingUrls = (Array.isArray(existingVimgs) ? existingVimgs : [])
                    .map((x) => (typeof x === "string" ? x : x?.image_url || x?.url))
                    .filter(Boolean);
                  if (!existingUrls.includes(uploadedUrl)) {
                    await callD1(env, `/api/videos/${vid}/images`, {
                      method: "PUT",
                      body: JSON.stringify({ images: [...existingUrls, uploadedUrl] }),
                    }).catch(() => {});
                  }
                  savedToTable = "product_images(source=ai) + video_images";
                }
              } else if (vid) {
                await callD1(env, `/api/videos/${vid}`, {
                  method: "PATCH",
                  body: JSON.stringify({ image_status: "done" }),
                }).catch(() => {});
              }

              await callD1(env, "/api/ai-decision-logs", {
                method: "POST",
                body: JSON.stringify({
                  actor: "ai",
                  action: "generate_image",
                  target_type: vid ? "video" : "product",
                  target_id: vid || pid,
                  reason: uploadedUrl
                    ? `AI đã sinh ảnh (${data.model || "CF"}) & upload Cloudinary → ${savedToTable}`
                    : `AI đã sinh ảnh (${data.model || "CF"}), chưa upload được (${uploadError || "thiếu source"})`,
                  meta: { product_id: pid, video_id: vid || null, model: data.model, neurons_used: data.neurons_used, image_url: uploadedUrl || null, upload_error: uploadError || null },
                }),
              }).catch(() => {});

              traceSummary = uploadedUrl
                ? `Đã sinh & upload ảnh SP #${pid} → ${savedToTable}`
                : `Đã sinh ảnh SP #${pid} (lỗi upload: ${uploadError || "thiếu dữ liệu"})`;
              toolOutput = {
                ok: true,
                model: data.model,
                neurons_used: data.neurons_used,
                prompt_used: data.prompt_used,
                has_image: Boolean(rawSource),
                image_url: uploadedUrl || null,
                saved_to_table: savedToTable || null,
                upload_error: uploadError || null,
              };
            }
          }
        }
      } else if (fnName === "generate_voice") {
        const vid = Number(args.video_id || 0);
        if (!vid) {
          traceSummary = "Chặn tạo giọng (thiếu video_id)";
          toolOutput = { ok: false, error: "Thiếu video_id hợp lệ." };
        } else {
          const videos = await callD1(env, "/api/videos");
          const video = Array.isArray(videos) ? videos.find((x) => Number(x.id) === vid) : null;
          if (!video) {
            traceSummary = `Không tìm thấy Video #${vid}`;
            toolOutput = { ok: false, error: `Video #${vid} không tồn tại.` };
          } else {
            const vRes = await handleGenerateVoice(env, {
              hook_text: video.hook_text || "",
              script_body: video.script_body || "",
              cta_text: video.cta_text || "",
            });
            const vJson = await vRes.json().catch(() => null);
            if (!vRes.ok || !vJson?.success) {
              traceSummary = `Tạo giọng Video #${vid} lỗi`;
              toolOutput = { ok: false, error: vJson?.error || `Lỗi tạo giọng HTTP ${vRes.status}` };
            } else {
              const data = vJson.data || {};
              await callD1(env, `/api/videos/${vid}`, {
                method: "PATCH",
                body: JSON.stringify({ audio_status: "done" }),
              }).catch(() => {});
              await callD1(env, "/api/ai-decision-logs", {
                method: "POST",
                body: JSON.stringify({
                  actor: "ai",
                  action: "generate_voice",
                  target_type: "video",
                  target_id: vid,
                  reason: `AI đã tạo giọng đọc MP3 (${data.character_count || 0} ký tự, ${data.model_id || "TTS"})`,
                }),
              }).catch(() => {});
              traceSummary = `Đã tạo giọng đọc cho Video #${vid} (${data.character_count || 0} ký tự)`;
              toolOutput = { ok: true, video_id: vid, model_id: data.model_id, character_count: data.character_count, has_audio: Boolean(data.audio_data_url) };
            }
          }
        }
      } else if (fnName === "set_autopilot_mode") {
        const nextMode = String(args.mode || "").trim().toLowerCase();
        const reason = String(args.reason || "Đổi chế độ qua AI Orchestrator").trim();
        if (!["full_auto", "hybrid", "manual_only"].includes(nextMode)) {
          traceSummary = `Chế độ không hợp lệ: ${nextMode}`;
          toolOutput = { ok: false, error: "mode phải là full_auto | hybrid | manual_only." };
        } else {
          await callD1(env, "/api/ai-config", {
            method: "PUT",
            body: JSON.stringify({ autopilot_mode: nextMode }),
          });
          await callD1(env, "/api/ai-decision-logs", {
            method: "POST",
            body: JSON.stringify({ actor: "ai", action: "set_autopilot_mode", target_type: "system", reason, meta: { mode: nextMode } }),
          }).catch(() => {});
          traceSummary = `Đã chuyển chế độ điều hành → ${nextMode}`;
          toolOutput = { ok: true, autopilot_mode: nextMode };
        }
      }
      else if (fnName === "update_prompt_inplace") {
        const pid = Number(args.id || 0);
        if (!pid) {
          traceSummary = "Chặn cập nhật prompt (thiếu id)";
          toolOutput = { ok: false, error: "Thiếu ID prompt hợp lệ." };
        } else {
          const patch = {};
          if (args.system_prompt !== undefined && String(args.system_prompt).trim()) patch.system_prompt = String(args.system_prompt).trim();
          if (args.user_template !== undefined && String(args.user_template).trim()) patch.user_template = String(args.user_template).trim();
          if (args.model_name !== undefined && String(args.model_name).trim()) patch.model_name = String(args.model_name).trim();
          if (Object.keys(patch).length === 0) {
            traceSummary = "Chặn cập nhật prompt (không có trường nào thay đổi)";
            toolOutput = { ok: false, error: "Cần truyền ít nhất 1 trong system_prompt, user_template, model_name." };
          } else {
            const updated = await callD1(env, `/api/prompts/${pid}`, {
              method: "PATCH",
              body: JSON.stringify(patch),
            });
            await callD1(env, "/api/ai-decision-logs", {
              method: "POST",
              body: JSON.stringify({
                actor: "ai",
                action: "update_prompt_inplace",
                target_type: "prompt",
                target_id: pid,
                reason: String(args.reason || `Cập nhật trực tiếp Prompt #${pid} (không tạo version mới)`).trim(),
                meta: { updated_fields: Object.keys(patch) },
              }),
            }).catch(() => {});
            traceSummary = `Đã cập nhật trực tiếp Prompt #${pid} (${Object.keys(patch).join(", ")})`;
            toolOutput = { ok: true, executed_mode: "auto", updated };
          }
        }
      }
      else if (fnName === "get_system_map") {
        const refresh = Boolean(args?.refresh);
        const sysMap = await loadSystemMap(env, refresh);
        if (!sysMap) {
          traceSummary = "Không thể quét system map";
          toolOutput = { ok: false, error: "Không thể quét system map (kiểm tra đã deploy d1-manager-api mới chưa)." };
        } else {
          traceSummary = `Đã quét ${Array.isArray(sysMap.tables) ? sysMap.tables.length : 0} bảng D1, ${Array.isArray(sysMap.active_prompts) ? sysMap.active_prompts.length : 0} prompts active`;
          toolOutput = { ok: true, ...sysMap };
        }
      }
      else if (fnName === "register_api_tool") {
        const res = await d1Fetch(env, "/api/ai-tools", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tool_name: args?.tool_name,
            description: args?.description,
            method: args?.method || "POST",
            url: args?.url,
            body_template: args?.body_template || "{}",
            params_schema_json: args?.params_schema_json || "{}",
            mode: args?.mode || "auto",
            is_active: 1,
          }),
        }).then((r) => r.json()).catch((e) => ({ success: false, error: e?.message || "Lỗi lưu tool" }));
        if (!res?.success) {
          traceSummary = `Đăng ký API tool lỗi: ${args?.tool_name || ""}`;
          toolOutput = { ok: false, error: res?.error || "Không thể đăng ký ai_tool" };
        } else {
          const row = res.data || {};
          const toolKey = String(row.tool_name);
          dynamicToolsMap.set(toolKey, row);
          const existingIdx = dynamicToolsList.findIndex((t) => String(t?.tool_name) === toolKey);
          if (existingIdx >= 0) {
            dynamicToolsList[existingIdx] = row;
          } else {
            dynamicToolsList.push(row);
          }
          await callD1(env, "/api/ai-decision-logs", {
            method: "POST",
            body: JSON.stringify({
              actor: "ai",
              action: "register_api_tool",
              target_type: "ai_tool",
              target_id: row.id || "",
              reason: `Đăng ký endpoint động: ${row.tool_name} (${row.method} ${row.url})`,
            }),
          }).catch(() => {});
          traceSummary = `Đã đăng ký API động: ${row.tool_name}`;
          toolOutput = { ok: true, tool: row };
        }
      }
      else if (fnName === "tavily_search") {
        const query = String(args?.query || "").trim();
        const maxResults = Math.max(1, Math.min(10, Number(args?.max_results || 5)));
        if (!query) {
          traceSummary = "Thiếu từ khóa query";
          toolOutput = { ok: false, error: "Cần truyền tham số query." };
        } else {
          const tavRes = await loadManagedTavilyAccounts(env).catch((e) => ({ accounts: [], error: String(e?.message || e) }));
          let tavPool = Array.isArray(tavRes?.accounts) ? tavRes.accounts.filter((a) => a && a.api_key) : [];
          const envKey = String(env?.TAVILY_API_KEY || "").trim();
          if (!tavPool.length && envKey) tavPool = [{ id: 0, label: "ENV TAVILY_API_KEY", search_depth: "basic", api_key: envKey }];
          if (!tavPool.length) {
            traceSummary = "Không có tài khoản Tavily khả dụng";
            toolOutput = { ok: false, error: tavRes?.error || "Chưa có tài khoản Tavily khả dụng trong tavily_accounts." };
          } else {
            const cfg = { max_results: maxResults, search_depth: "account" };
            let lastErr = "";
            let found = null;
            let usedLabel = "";
            for (const acc of tavPool) {
              usedLabel = acc.label || `tavily#${acc.id}`;
              const r = await callTavilySearch(query, acc, cfg);
              if (r?.ok) { found = r; break; }
              lastErr = r?.error || "Tavily Search thất bại";
            }
            if (!found) {
              traceSummary = `tavily_search lỗi: ${lastErr}`;
              toolOutput = { ok: false, error: lastErr };
            } else {
              const rawResults = Array.isArray(found?.payload?.results) ? found.payload.results : (Array.isArray(found?.results) ? found.results : []);
              const items = rawResults.map((it) => ({
                title: String(it?.title || "").trim(),
                url: String(it?.url || "").trim(),
                snippet: String(it?.content || "").slice(0, 300),
              })).filter((it) => it.url);
              const urls = items.map((it) => it.url);
              await callD1(env, "/api/ai-decision-logs", {
                method: "POST",
                body: JSON.stringify({ actor: "ai", action: "tavily_search", target_type: "tavily", reason: `Search "${query}" [${usedLabel}] → ${urls.length} URL` }),
              }).catch(() => {});
              traceSummary = `tavily_search "${query}" → ${urls.length} URL [${usedLabel}]`;
              toolOutput = { ok: true, account: usedLabel, query, results: items, urls };
            }
          }
        }
      }
      else if (fnName === "tavily_extract") {
        const rawUrls = Array.isArray(args?.urls) ? args.urls : [];
        const urls = rawUrls.map((u) => String(u || "").trim()).filter((u) => /^https:\/\//i.test(u)).slice(0, 5);
        const includeImages = args?.include_images === undefined ? true : Boolean(args.include_images);
        const maxImages = Math.max(1, Math.min(20, Number(args?.max_images || 12)));
        const pid = args?.product_id ? Number(args.product_id) : null;
        if (!urls.length) {
          traceSummary = "Thiếu danh sách urls hợp lệ";
          toolOutput = { ok: false, error: "Cần truyền mảng urls (1–5 URL bắt đầu bằng https://)." };
        } else {
          const tavRes = await loadManagedTavilyAccounts(env).catch((e) => ({ accounts: [], error: String(e?.message || e) }));
          let tavPool = Array.isArray(tavRes?.accounts) ? tavRes.accounts.filter((a) => a && a.api_key) : [];
          const envKey = String(env?.TAVILY_API_KEY || "").trim();
          if (!tavPool.length && envKey) tavPool = [{ id: 0, label: "ENV TAVILY_API_KEY", api_key: envKey }];
          if (!tavPool.length) {
            traceSummary = "Không có tài khoản Tavily khả dụng";
            toolOutput = { ok: false, error: tavRes?.error || "Chưa có tài khoản Tavily khả dụng trong tavily_accounts." };
          } else {
            const cfg = { include_images: includeImages ? 1 : 0, max_images: maxImages };
            let lastErr = "";
            let found = null;
            let usedLabel = "";
            for (const acc of tavPool) {
              usedLabel = acc.label || `tavily#${acc.id}`;
              const r = await callTavilyExtract(urls, acc, cfg);
              if (r?.ok) { found = r; break; }
              lastErr = r?.error || "Tavily Extract thất bại";
            }
            if (!found) {
              traceSummary = `tavily_extract lỗi: ${lastErr}`;
              toolOutput = { ok: false, error: lastErr };
            } else {
              const extractedImages = [];
              const pages = [];
              const extractResults = Array.isArray(found?.payload?.results) ? found.payload.results : (Array.isArray(found?.results) ? found.results : []);
              for (const item of extractResults) {
                if (item?.url) {
                  pages.push({
                    url: item.url,
                    raw_content_preview: String(item.raw_content || "").slice(0, 600),
                  });
                }
                if (includeImages && Array.isArray(item?.images)) {
                  extractedImages.push(...item.images);
                }
              }
              const cleanImages = includeImages ? cleanImageUrls(extractedImages, maxImages) : [];
              let savedImagesCount = 0;
              const saveErrors = [];
              if (pid && cleanImages.length > 0) {
                for (const imgUrl of cleanImages) {
                  try {
                    const savedRes = await d1Fetch(env, `/api/products/${pid}/images`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ image_url: imgUrl, source: "tavily_extract" }),
                    });
                    if (savedRes.ok) savedImagesCount += 1;
                    else saveErrors.push(`HTTP ${savedRes.status}`);
                  } catch (saveErr) {
                    saveErrors.push(String(saveErr?.message || saveErr));
                  }
                }
              }
              await callD1(env, "/api/ai-decision-logs", {
                method: "POST",
                body: JSON.stringify({
                  actor: "ai",
                  action: "tavily_extract",
                  target_type: pid ? "product" : "tavily",
                  target_id: pid || "",
                  reason: `Extract ${urls.length} URL [${usedLabel}] → ${cleanImages.length} ảnh sạch, đã lưu ${savedImagesCount} ảnh${pid ? ` vào SP #${pid}` : ""}`,
                }),
              }).catch(() => {});
              traceSummary = `tavily_extract ${urls.length} URL → ${cleanImages.length} ảnh sạch${pid ? `, đã lưu thật ${savedImagesCount} ảnh vào SP #${pid}` : ""} [${usedLabel}]`;
              toolOutput = {
                ok: true,
                account: usedLabel,
                urls_count: urls.length,
                pages,
                images_found_count: cleanImages.length,
                images: cleanImages,
                saved_to_product_id: pid,
                saved_images_count: savedImagesCount,
                ...(saveErrors.length ? { save_errors: saveErrors.slice(0, 5) } : {}),
              };
            }
          }
        }
      }
      else if (dynamicToolsMap.has(fnName)) {
        const dt = dynamicToolsMap.get(fnName);
        const method = String(dt.method || "POST").toUpperCase();
        const targetUrl = renderTemplateStr(dt.url, args);
        let extraHeaders = {};
        try { extraHeaders = JSON.parse(dt.headers_json || "{}"); } catch {}
        const headers = { "Content-Type": "application/json", ...extraHeaders };
        const fetchOpts = { method, headers };
        if (method !== "GET" && method !== "DELETE") {
          fetchOpts.body = renderTemplateStr(dt.body_template || "{}", args);
        }
        const specCombined = `${dt.headers_json || ""}\n${dt.body_template || ""}`;
        const secretProvider = targetUrl.startsWith("https://")
          ? detectSecretProvider(specCombined, targetUrl)
          : null;
        let resp = null;
        let usedTavilyLabel = "";
        let tavilyErr = "";

        if (targetUrl.startsWith("/api/")) {
          resp = await d1Fetch(env, targetUrl, fetchOpts);
        } else if (secretProvider) {
          const poolRes = await resolveDynamicSecretPool(env, secretProvider);
          const pool = Array.isArray(poolRes?.accounts) ? poolRes.accounts : [];
          const customHosts = pool
            .map((a) => {
              try { return new URL(a.baseUrl || "").hostname.toLowerCase(); } catch { return ""; }
            })
            .filter(Boolean);

          const dynamicAllowedHosts = Array.isArray(poolRes?.allowedHosts) && poolRes.allowedHosts.length
            ? poolRes.allowedHosts
            : (secretProvider === "llm" ? customHosts : []);
          if (!isHostAllowedForProvider(secretProvider, targetUrl, dynamicAllowedHosts)) {
            tavilyErr = `Chặn rò rỉ secret: domain của "${targetUrl}" không nằm trong allowlist của "${secretProvider}".`;
          } else if (!pool.length) {
            tavilyErr = poolRes?.error || `Chưa có tài khoản khả dụng cho provider "${secretProvider}".`;
          } else {
            const isFailover = (s) => s === 401 || s === 402 || s === 403 || s === 429 || s === 502 || s === 503 || s === 504;
            const rawHeadersJson = dt.headers_json || "{}";
            const rawBodyTpl = fetchOpts.body ? String(fetchOpts.body) : "";
            const hasPlaceholder = /\{\{\s*SECRET:/i.test(specCombined);

            for (let i = 0; i < pool.length; i++) {
              const acc = pool[i];
              usedTavilyLabel = `${secretProvider}:${acc.label}`;
              let candHeaders = { "Content-Type": "application/json" };
              try {
                const injectedH = applySecretPlaceholder(rawHeadersJson, acc.secret, secretProvider);
                candHeaders = { "Content-Type": "application/json", ...JSON.parse(injectedH || "{}") };
              } catch {}
              if (!hasPlaceholder && secretProvider === "tavily") {
                delete candHeaders.authorization;
                candHeaders.Authorization = `Bearer ${acc.secret}`;
              }

              const candOpts = { method, headers: candHeaders };
              if (method !== "GET" && method !== "DELETE") {
                let finalBody = applySecretPlaceholder(rawBodyTpl, acc.secret, secretProvider);
                if (!hasPlaceholder && secretProvider === "tavily") {
                  try {
                    const obj = JSON.parse(finalBody || "{}");
                    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
                      finalBody = JSON.stringify({ ...obj, api_key: acc.secret });
                    }
                  } catch {}
                }
                candOpts.body = finalBody;
              }

              const ctrl = new AbortController();
              const timer = setTimeout(() => ctrl.abort(), 25_000);
              try {
                resp = await fetch(targetUrl, { ...candOpts, signal: ctrl.signal });
              } catch (fetchErr) {
                console.warn("[orchestrator] Dynamic tool fetch error:", usedTavilyLabel, String(fetchErr?.message || fetchErr));
                if (i + 1 < pool.length) continue;
                tavilyErr = `Lỗi kết nối (${usedTavilyLabel}): ${String(fetchErr?.message || fetchErr)}`;
                resp = null;
                break;
              } finally {
                clearTimeout(timer);
              }
              if (resp.ok || !isFailover(resp.status) || i + 1 >= pool.length) {
                break;
              }
              console.warn("[orchestrator] Dynamic tool failover:", { from: usedTavilyLabel, status: resp.status });
            }
          }
        } else if (targetUrl.startsWith("https://")) {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 25_000);
          try {
            resp = await fetch(targetUrl, { ...fetchOpts, signal: ctrl.signal });
          } finally {
            clearTimeout(timer);
          }
        }

        if (!resp) {
          const errMsg = tavilyErr || "URL phải bắt đầu bằng /api/ hoặc https://";
          traceSummary = `${fnName} lỗi: ${errMsg}`;
          toolOutput = { ok: false, error: errMsg };
        } else {
          const rawText = await resp.text().catch(() => "");
          let parsed = rawText;
          try { parsed = JSON.parse(rawText); } catch {}
          const tavNote = usedTavilyLabel ? ` [Tavily: ${usedTavilyLabel}]` : "";
          await callD1(env, "/api/ai-decision-logs", {
            method: "POST",
            body: JSON.stringify({
              actor: "ai",
              action: "dynamic_api_tool",
              target_type: "ai_tool",
              target_id: dt.id || "",
              reason: `${fnName}: ${method} ${targetUrl}${tavNote} → HTTP ${resp.status}`,
            }),
          }).catch(() => {});
          traceSummary = `${fnName}${tavNote} → HTTP ${resp.status}`;
          toolOutput = { ok: resp.ok, status: resp.status, url: targetUrl, data: parsed };
        }
      }
      else if (fnName === "db_read_table") {
        const table = String(args?.table || "").trim();
        const whereCol = args?.where_col ? String(args.where_col).trim() : "";
        const whereVal = args?.where_val !== undefined && args?.where_val !== null ? String(args.where_val) : "";
        const limit = Math.max(1, Math.min(100, Number(args?.limit || 20) || 20));
        const qs = new URLSearchParams({ table, limit: String(limit) });
        if (whereCol && whereVal !== "") {
          qs.set("where_col", whereCol);
          qs.set("where_val", whereVal);
        }
        const res = await d1Fetch(env, `/api/system-map/query?${qs.toString()}`).then((r) => r.json()).catch((e) => ({ success: false, error: e?.message || "Lỗi gọi D1" }));
        if (!res?.success) {
          traceSummary = `Không đọc được bảng ${table}`;
          toolOutput = { ok: false, error: res?.error || `Không đọc được bảng ${table}` };
        } else {
          const data = res.data || {};
          traceSummary = `Đã đọc ${data.count ?? 0} dòng từ ${table}${whereCol ? ` (${whereCol}=${whereVal})` : ""}`;
          toolOutput = { ok: true, ...data };
        }
      }
      else if (fnName === "get_decision_logs") {
        const limit = Math.min(100, Math.max(1, Number(args.limit || 20)));
        const logs = await callD1(env, `/api/ai-decision-logs?limit=${limit}`);
        const rows = Array.isArray(logs) ? logs : [];
        traceSummary = `Đọc ${rows.length} dòng nhật ký quyết định`;
        toolOutput = { count: rows.length, logs: rows };
      } else if (fnName === "create_product") {
        const title = String(args.title || "").trim();
        if (!title) {
          traceSummary = "Chặn thêm SP (thiếu title)";
          toolOutput = { ok: false, error: "Thiếu tên sản phẩm (title)." };
        } else {
          const payload = pickProductFields({ ...args, title }, { includeDefaults: true });
          const permMode = String(permsMap.get("create_product")?.mode || "propose").toLowerCase();
          if (permMode === "auto") {
            const created = await callD1(env, "/api/products", {
              method: "POST",
              body: JSON.stringify(payload),
            });
            await callD1(env, "/api/ai-decision-logs", {
              method: "POST",
              body: JSON.stringify({
                actor: "ai",
                action: "create_product",
                target_type: "product",
                target_id: created?.id ?? null,
                reason: `AI tự thêm sản phẩm "${title}" (quyền auto)`,
                meta: payload,
              }),
            }).catch(() => {});
            traceSummary = `Đã tự thêm SP "${title}" (#${created?.id || "?"})`;
            toolOutput = { ok: true, executed_mode: "auto", product: created };
          } else {
            proposals.push({
              kind: "product_create",
              action: "create",
              payload,
              note: `Thêm sản phẩm mới: ${title}`,
            });
            traceSummary = `Đề xuất thêm SP "${title}" (chờ duyệt)`;
            toolOutput = { ok: true, queued_for_user_approval: true, executed_mode: "propose", payload };
          }
        }
      } else if (fnName === "generate_script") {
        const pid = Number(args.product_id || 0);
        const pKey = String(args.prompt_key || "script_hook_cta").trim() || "script_hook_cta";
        if (!pid) {
          traceSummary = "Chặn chạy tạo kịch bản (thiếu product_id)";
          toolOutput = { ok: false, error: "Thiếu product_id hợp lệ." };
        } else {
          const products = await callD1(env, "/api/products");
          const found = Array.isArray(products) ? products.find((x) => Number(x.id) === pid) : null;
          if (!found) {
            traceSummary = `Không tìm thấy SP #${pid}`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} không tồn tại.` };
          } else {
            const promptRow = await loadActivePromptByKey(env, pKey);
            const permMode = String(permsMap.get("generate_script")?.mode || "propose").toLowerCase();
            if (permMode === "auto") {
              const sRes = await handleGenerateScript(env, {
                product: found,
                prompt: promptRow || null,
                hashtags_used: String(args.hashtags_used || ""),
              });
              const sJson = await sRes.json().catch(() => null);
              if (!sRes.ok || !sJson?.success) {
                traceSummary = `Tạo kịch bản SP #${pid} lỗi`;
                toolOutput = { ok: false, error: sJson?.error || `Lỗi HTTP ${sRes.status}` };
              } else {
                const sc = sJson.data || {};
                const createdVid = await callD1(env, "/api/videos", {
                  method: "POST",
                  body: JSON.stringify({
                    product_id: pid,
                    prompt_id: promptRow?.id ?? null,
                    title_caption: sc.title_caption || found.title,
                    hook_text: sc.hook_text || "",
                    script_body: sc.script_body || "",
                    script_notes: sc.script_notes || null,
                    cta_text: sc.cta_text || "",
                    hashtags_used: sc.hashtags_used || String(args.hashtags_used || ""),
                    thumbnail_url: found.thumbnail_url || null,
                    affiliate_link: found.source_url || null,
                    status: "pending_approval",
                    script_status: "done",
                    lock_owner: "ai",
                  }),
                });
                await callD1(env, "/api/ai-decision-logs", {
                  method: "POST",
                  body: JSON.stringify({
                    actor: "ai",
                    action: "generate_script",
                    target_type: "video",
                    target_id: createdVid?.id ?? null,
                    reason: `AI tự tạo kịch bản bằng prompt "${pKey}" cho SP #${pid}`,
                    meta: { product_id: pid, prompt_key: pKey },
                  }),
                }).catch(() => {});
                let autoQa = null;
                try {
                  const videoForQa = createdVid || {
                    title_caption: sc.title_caption || found.title,
                    hook_text: sc.hook_text || "",
                    script_body: sc.script_body || "",
                    cta_text: sc.cta_text || "",
                  };
                  const qaRes = await handleQaVideo(env, { video: videoForQa, product: found });
                  const qaJson = await qaRes.json().catch(() => null);
                  autoQa = qaJson?.data || null;
                  if (autoQa && createdVid?.id) {
                    await callD1(env, `/api/videos/${createdVid.id}`, {
                      method: "PATCH",
                      body: JSON.stringify({ qa_score: autoQa.score ?? null, qa_notes: autoQa.summary || null }),
                    }).catch(() => {});
                  }
                } catch {}
                const qaTag = autoQa ? ` | QA: ${autoQa.score ?? "?"}/100 (${autoQa.decision || ""})` : "";
                traceSummary = `Đã tạo kịch bản Video #${createdVid?.id || "?"} cho SP #${pid} (prompt: ${pKey})${qaTag}`;
                toolOutput = { ok: true, executed_mode: "auto", prompt_key: pKey, video: createdVid, script: sc, qa: autoQa };
              }
            } else {
              proposals.push({
                kind: "video_generate_script",
                action: "create",
                target_id: pid,
                product_title: found.title,
                prompt_key: pKey,
                hashtags_used: String(args.hashtags_used || ""),
                note: `Chạy tạo kịch bản cho SP #${pid} bằng prompt "${pKey}" có sẵn trong D1`,
              });
              traceSummary = `Đề xuất chạy tạo kịch bản SP #${pid} bằng "${pKey}"`;
              toolOutput = { ok: true, queued_for_user_approval: true, executed_mode: "propose", product_id: pid, prompt_key: pKey };
            }
          }
        }
      } else if (fnName === "enrich_product") {
        const pid = Number(args.product_id || 0);
        if (!pid) {
          traceSummary = "Chặn Tavily Enrich (thiếu product_id)";
          toolOutput = { ok: false, error: "Thiếu product_id hợp lệ." };
        } else {
          const products = await callD1(env, "/api/products");
          const found = Array.isArray(products) ? products.find((x) => Number(x.id) === pid) : null;
          if (!found) {
            traceSummary = `Không tìm thấy SP #${pid}`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} không tồn tại.` };
          } else if (Number(found.locked_by_user || 0) === 1) {
            traceSummary = `Bỏ qua Tavily Enrich SP #${pid} (đang khóa tay locked_by_user)`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} đang bị người dùng khóa tay (locked_by_user = 1).` };
          } else {
            const title = String(args.title || found.title || "").trim();
            const permMode = String(permsMap.get("enrich_product")?.mode || "propose").toLowerCase();
            if (permMode === "auto") {
              const enrichRes = await handleEnrichProduct(env, { product_id: pid, title });
              const enrichJson = await enrichRes.json().catch(() => null);
              if (!enrichRes.ok || !enrichJson?.success) {
                traceSummary = `Tavily Enrich SP #${pid} lỗi`;
                toolOutput = { ok: false, error: enrichJson?.error || `Lỗi enrich HTTP ${enrichRes.status}` };
              } else if (enrichJson?.data?.skipped) {
                traceSummary = `Tavily đang tắt trong cấu hình`;
                toolOutput = { ok: true, skipped: true, reason: "tavily_disabled" };
              } else {
                const fields = enrichJson?.data?.fields || {};
                const foundImages = Array.isArray(enrichJson?.data?.images) ? enrichJson.data.images.filter(Boolean) : [];
                const patch = {};
                const overwrite = Boolean(args.overwrite);
                if ((overwrite || !String(found.shop_name || "").trim()) && fields.shop_name) patch.shop_name = fields.shop_name;
                if ((overwrite || !String(found.category || "").trim()) && fields.category) patch.category = fields.category;
                if ((overwrite || !Number(found.price || 0)) && Number(fields.price || 0) > 0) patch.price = Number(fields.price);
                if ((overwrite || !Number(found.original_price || 0)) && Number(fields.original_price || 0) > 0) patch.original_price = Number(fields.original_price);
                if ((overwrite || !Number(found.rating || 0)) && Number(fields.rating || 0) > 0) patch.rating = Number(fields.rating);
                if ((overwrite || !Number(found.review_count || 0)) && Number(fields.review_count || 0) > 0) patch.review_count = Number(fields.review_count);
                if ((overwrite || !String(found.source_url || "").trim()) && fields.source_url) patch.source_url = fields.source_url;
                if ((overwrite || !String(found.description || "").trim()) && fields.description) patch.description = fields.description;
                if ((overwrite || !String(found.thumbnail_url || "").trim()) && foundImages[0]) patch.thumbnail_url = foundImages[0];

                if (Object.keys(patch).length > 0) {
                  await callD1(env, `/api/products/${pid}`, {
                    method: "PATCH",
                    body: JSON.stringify(patch),
                  });
                }
                if (foundImages.length > 0) {
                  await callD1(env, `/api/products/${pid}/images`, {
                    method: "PUT",
                    body: JSON.stringify({ images: foundImages.slice(0, 12) }),
                  }).catch(() => {});
                }
                await callD1(env, "/api/ai-decision-logs", {
                  method: "POST",
                  body: JSON.stringify({
                    actor: "ai",
                    action: "enrich_product",
                    target_type: "product",
                    target_id: pid,
                    reason: `AI tự chạy Tavily Enrich điền ${Object.keys(patch).length} trường & ${foundImages.length} ảnh cho "${title}"`,
                    meta: { updated_fields: Object.keys(patch), images_count: foundImages.length },
                  }),
                }).catch(() => {});
                traceSummary = `Đã Tavily Enrich SP #${pid} (+${Object.keys(patch).length} trường, ${foundImages.length} ảnh)`;
                toolOutput = { ok: true, executed_mode: "auto", updated_fields: Object.keys(patch), images_count: foundImages.length, patch };
              }
            } else {
              proposals.push({
                kind: "product_enrich",
                action: "update",
                target_id: pid,
                product_title: title,
                note: `Chạy Tavily tìm mô tả, thông số và ảnh cho "${title}"`,
              });
              traceSummary = `Đề xuất chạy Tavily Enrich SP #${pid} (chờ duyệt)`;
              toolOutput = { ok: true, queued_for_user_approval: true, executed_mode: "propose", product_id: pid, title };
            }
          }
        }
      } else if (fnName === "update_product") {
        const pid = Number(args.product_id || 0);
        const fields = pickProductFields(args.fields && typeof args.fields === "object" ? args.fields : {});
        const reason = String(args.reason || "Cập nhật sản phẩm qua AI Orchestrator").trim();
        if (!pid || Object.keys(fields).length === 0) {
          traceSummary = "Chặn cập nhật SP (thiếu product_id hoặc fields)";
          toolOutput = { ok: false, error: "Cần product_id và ít nhất 1 trường hợp lệ trong fields." };
        } else {
          const products = await callD1(env, "/api/products");
          const found = Array.isArray(products) ? products.find((x) => Number(x.id) === pid) : null;
          if (!found) {
            traceSummary = `Không tìm thấy SP #${pid}`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} không tồn tại.` };
          } else if (Number(found.locked_by_user || 0) === 1) {
            traceSummary = `Bỏ qua SP #${pid} (đang khóa tay locked_by_user)`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} đang bị khóa tay (locked_by_user = 1).` };
          } else {
            const permMode = String(permsMap.get("update_product")?.mode || "propose").toLowerCase();
            if (permMode === "auto") {
              const updated = await callD1(env, `/api/products/${pid}`, {
                method: "PATCH",
                body: JSON.stringify(fields),
              });
              await callD1(env, "/api/ai-decision-logs", {
                method: "POST",
                body: JSON.stringify({
                  actor: "ai",
                  action: "update_product",
                  target_type: "product",
                  target_id: pid,
                  reason,
                  meta: { updated_fields: Object.keys(fields), fields },
                }),
              }).catch(() => {});
              traceSummary = `Đã cập nhật SP #${pid} (${Object.keys(fields).join(", ")})`;
              toolOutput = { ok: true, executed_mode: "auto", product: updated };
            } else {
              proposals.push({
                kind: "product_update",
                action: "update",
                target_id: pid,
                product_title: found.title,
                fields,
                note: reason,
              });
              traceSummary = `Đề xuất cập nhật SP #${pid} (${Object.keys(fields).length} trường)`;
              toolOutput = { ok: true, queued_for_user_approval: true, executed_mode: "propose", product_id: pid, fields };
            }
          }
        }
      } else if (fnName === "db_write_record") {
        const table = String(args.table || "").trim().toLowerCase();
        const action = String(args.action || "create").trim().toLowerCase();
        const recId = Number(args.id || 0);
        const fields = args.fields && typeof args.fields === "object" ? args.fields : {};
        const reason = String(args.reason || `AI ${action} bảng ${table}`).trim();
        if (!DB_WRITABLE_TABLES.has(table)) {
          traceSummary = `Chặn ghi bảng không hợp lệ: ${table}`;
          toolOutput = { ok: false, error: `Bảng "${table}" không nằm trong danh sách cho phép.` };
        } else if (Object.keys(fields).length === 0) {
          traceSummary = `Chặn ghi bảng ${table} (fields rỗng)`;
          toolOutput = { ok: false, error: "fields không được rỗng." };
        } else if (action === "update" && !recId) {
          traceSummary = `Chặn update bảng ${table} (thiếu id)`;
          toolOutput = { ok: false, error: "Cần truyền id khi action='update'." };
        } else {
          proposals.push({
            kind: "db_write",
            action,
            table,
            target_id: action === "update" ? recId : null,
            fields,
            note: reason,
          });
          traceSummary = `Đề xuất ${action} bảng ${table}${recId ? ` #${recId}` : ""} (${Object.keys(fields).length} trường)`;
          toolOutput = { ok: true, queued_for_user_approval: true, table, action, id: recId || null, fields };
        }
      } else if (fnName === "toggle_product_ai") {
        const pid = Number(args.product_id || 0);
        const enabled = Number(args.ai_enabled) ? 1 : 0;
        const reason = String(args.reason || "Điều chỉnh qua AI Orchestrator").trim();
        if (!pid) {
          traceSummary = "Chặn bật/tắt SP (thiếu product_id)";
          toolOutput = { ok: false, error: "Thiếu product_id hợp lệ." };
        } else {
          const products = await callD1(env, "/api/products");
          const found = Array.isArray(products) ? products.find((x) => Number(x.id) === pid) : null;
          if (!found) {
            traceSummary = `Không tìm thấy SP #${pid}`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} không tồn tại.` };
          } else if (Number(found.locked_by_user || 0) === 1) {
            traceSummary = `Bỏ qua SP #${pid} (đang khóa tay locked_by_user)`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} đang bị người dùng khóa tay (locked_by_user = 1).` };
          } else {
            const permMode = String(permsMap.get("toggle_product_ai")?.mode || "propose").toLowerCase();
            if (permMode === "auto") {
              await callD1(env, `/api/products/${pid}`, {
                method: "PATCH",
                body: JSON.stringify({ ai_enabled: enabled }),
              });
              await callD1(env, "/api/ai-decision-logs", {
                method: "POST",
                body: JSON.stringify({
                  actor: "ai",
                  action: "toggle_product_ai",
                  target_type: "product",
                  target_id: pid,
                  reason,
                  meta: { ai_enabled: enabled },
                }),
              }).catch(() => {});
              traceSummary = `Đã ${enabled ? "bật" : "tắt"} AI cho SP #${pid}`;
              toolOutput = { ok: true, executed_mode: "auto", product_id: pid, ai_enabled: enabled };
            } else {
              proposals.push({
                kind: "product_toggle_ai",
                action: "update",
                target_id: pid,
                product_title: found.title,
                ai_enabled: enabled,
                note: reason,
              });
              traceSummary = `Đề xuất ${enabled ? "bật" : "tắt"} AI cho SP #${pid}`;
              toolOutput = { ok: true, queued_for_user_approval: true, executed_mode: "propose", product_id: pid, ai_enabled: enabled };
            }
          }
        }
      }
      // ---- VALIDATED WRITE PROPOSAL TOOLS ----
      else if (fnName === "propose_create_rule") {
        const scope = normScope(args.scope, "global");
        const ruleText = String(args.rule_text || "").trim();
        if (!ruleText) {
          traceSummary = "Bỏ qua đề xuất tạo (nội dung rỗng)";
          toolOutput = { ok: false, error: "rule_text không được rỗng." };
        } else {
          const existingRules = await getRules();
          const similar = existingRules.find(
            (r) =>
              r.status !== "rejected" &&
              normScope(r.scope) === scope &&
              computeWordOverlap(r.rule_text, ruleText) >= 0.6
          );
          if (similar) {
            traceSummary = `Chặn tạo trùng — đã có quy tắc #${similar.id} trong kho`;
            toolOutput = {
              ok: false,
              duplicate_of_id: similar.id,
              existing_rule: similar.rule_text,
              error: `Trong kho đã có quy tắc tương tự #${similar.id} (scope: ${scope}). Hãy dùng propose_update_rule(id=${similar.id}) để cập nhật thay vì tạo mới.`,
            };
          } else {
            proposals.push({
              kind: "rule",
              action: "create",
              target_id: null,
              scope,
              scope_reason: String(args.reason || "").trim(),
              rule_text: ruleText,
              note: String(args.note || "Tạo qua AI Orchestrator").trim(),
            });
            traceSummary = `Đề xuất tạo quy tắc mới [${scope}]`;
            toolOutput = { ok: true, queued_for_user_approval: true, action: "create", scope };
          }
        }
      } else if (fnName === "propose_update_rule") {
        const id = parseRuleId(args.id);
        const all = await getRules();
        const found = all.find((r) => Number(r.id) === id);
        const ruleText = String(args.rule_text || "").trim();
        if (!found) {
          traceSummary = `Chặn cập nhật (không thấy #${id})`;
          toolOutput = { ok: false, error: `ID #${id} không tồn tại trong D1.` };
        } else if (!ruleText) {
          traceSummary = `Chặn cập nhật #${id} (nội dung rỗng)`;
          toolOutput = { ok: false, error: "rule_text không được rỗng." };
        } else {
          const scope = args.scope ? normScope(args.scope, normScope(found.scope)) : normScope(found.scope);
          proposals.push({
            kind: "rule",
            action: "update",
            target_id: id,
            scope,
            scope_reason: String(args.reason || "").trim(),
            rule_text: ruleText,
            note: String(args.note || "Cập nhật qua AI Orchestrator").trim(),
          });
          traceSummary = `Đề xuất cập nhật #${id} [${scope}]`;
          toolOutput = { ok: true, queued_for_user_approval: true, action: "update", validated_id: id, scope };
        }
      } else if (fnName === "propose_reject_rule") {
        const id = parseRuleId(args.id);
        const all = await getRules();
        const found = all.find((r) => Number(r.id) === id);
        if (!found) {
          traceSummary = `Chặn bỏ qua (không thấy #${id})`;
          toolOutput = { ok: false, error: `ID #${id} không tồn tại trong D1.` };
        } else {
          proposals.push({
            kind: "rule",
            action: "reject",
            target_id: id,
            scope: normScope(found.scope),
            scope_reason: String(args.reason || "").trim(),
            rule_text: String(found.rule_text || ""),
            note: String(args.note || "Bỏ qua qua AI Orchestrator").trim(),
          });
          traceSummary = `Đề xuất bỏ qua #${id}`;
          toolOutput = { ok: true, queued_for_user_approval: true, action: "reject", validated_id: id };
        }
      } else if (fnName === "propose_publish_prompt") {
        const key = String(args.prompt_key || "").trim();
        const sysPrompt = String(args.system_prompt || "").trim();
        if (!key || !sysPrompt) {
          traceSummary = "Chặn xuất bản prompt (thiếu dữ liệu)";
          toolOutput = { ok: false, error: "Thiếu prompt_key hoặc system_prompt." };
        } else {
          const groups = await fetchGroupedPrompts(env);
          const existing = groups.find((g) => g.prompt_key === key);
          const currentVer = existing ? Number(existing.active?.version || 0) : null;
          const nextVer = existing ? Number(existing.latest_version || 0) + 1 : 1;
          proposals.push({
            kind: "prompt",
            action: "publish_prompt",
            prompt_key: key,
            name: String(args.name || existing?.active?.name || key).trim(),
            current_version: currentVer,
            next_version: nextVer,
            system_prompt: sysPrompt,
            user_template: args.user_template !== undefined ? String(args.user_template) : undefined,
            scope_reason: String(args.reason || "").trim(),
          });
          traceSummary = `Đề xuất xuất bản prompt "${key}" (v${nextVer})`;
          toolOutput = { ok: true, queued_for_user_approval: true, prompt_key: key, next_version: nextVer };
        }
      } else if (fnName === "propose_activate_prompt") {
        const id = parseRuleId(args.id);
        const groups = await fetchGroupedPrompts(env);
        let foundRow = null;
        for (const g of groups) {
          const m = (g.versions || []).find((v) => Number(v.id) === id);
          if (m) { foundRow = m; break; }
        }
        if (!foundRow) {
          traceSummary = `Chặn rollback (không thấy prompt #${id})`;
          toolOutput = { ok: false, error: `Không tìm thấy prompt #${id} trong D1.` };
        } else {
          proposals.push({
            kind: "prompt_activate",
            action: "activate_prompt",
            target_id: id,
            prompt_key: foundRow.prompt_key,
            name: foundRow.name,
            version: Number(foundRow.version || 1),
            system_prompt: String(foundRow.system_prompt || ""),
            scope_reason: String(args.reason || "").trim(),
          });
          traceSummary = `Đề xuất rollback ${foundRow.prompt_key} → v${foundRow.version || 1}`;
          toolOutput = { ok: true, queued_for_user_approval: true, target_id: id, prompt_key: foundRow.prompt_key };
        }
      } else if (fnName === "propose_update_tavily_config") {
        const cleanPatch = sanitizeTavilyPatch(args.patch);
        if (!Object.keys(cleanPatch).length) {
          traceSummary = "Chặn cập nhật Tavily (không có trường hợp lệ)";
          toolOutput = { ok: false, error: "Không có trường tavily_config hợp lệ nào trong patch." };
        } else {
          proposals.push({
            kind: "tavily_config",
            action: "update_tavily_config",
            patch: cleanPatch,
            scope_reason: String(args.reason || "").trim(),
          });
          traceSummary = `Đề xuất sửa tavily_config (${Object.keys(cleanPatch).join(", ")})`;
          toolOutput = { ok: true, queued_for_user_approval: true, keys: Object.keys(cleanPatch) };
        }
      }

      toolTrace.push({ tool: fnName, summary: traceSummary });
      emit("tool_done", { tool: fnName, summary: traceSummary });

      messages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: JSON.stringify(toolOutput),
      });
    }
  }

  const resolvedReply =
    finalReply ||
    (proposals.length > 0
      ? `Mình đã kiểm tra dữ liệu thật và chuẩn bị ${proposals.length} đề xuất bên dưới để bạn duyệt áp dụng.`
      : "Mình đã kiểm tra xong.");

  // Tự học ngầm sau mỗi lệnh (không làm chậm phản hồi chat)
  const lastUserMsg = [...history].reverse().find((m) => m.role === "user")?.content || "";
  if (lastUserMsg) {
    const learnPromise = getRules()
      .then((allRules) =>
        autoLearnAfterTurn(env, llm, {
          userMsg: lastUserMsg,
          finalReply: resolvedReply,
          toolTrace,
          activeRules: allRules,
        })
      )
      .catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(learnPromise);
    }
  }

  return {
    reply: resolvedReply,
    proposals,
    clarify_options: [],
    tool_trace: toolTrace,
    reasoning_log: reasoningLog,
    elapsed_ms: Date.now() - startedAt,
    model: llm.model,
  };
}

/**
 * POST /api/ai/orchestrate
 * - stream: true → SSE realtime (status, reasoning, tool_start, tool_done, done, error)
 * - mặc định → JSON thường tương thích ngược
 */
export async function handleOrchestrate(env, body = {}, ctx = null) {
  if (!body?.stream) {
    try {
      const result = await runOrchestrateCore(env, body, () => {}, ctx);
      return jsonOk(result);
    } catch (err) {
      return jsonError(err?.message || "Lỗi xử lý AI Orchestrator", err?.status || 500);
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (type, data) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type, data })}\n\n`));
        } catch {}
      };
      try {
        const result = await runOrchestrateCore(env, body, send, ctx);
        send("done", result);
      } catch (err) {
        send("error", { error: err?.message || "Lỗi xử lý AI Orchestrator" });
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });

  const headers = applyCorsHeaders({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  });
  return new Response(stream, { status: 200, headers });
}
