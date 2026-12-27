import {
  DEFAULT_D1_API_BASE_URL,
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_MODEL,
} from "../config.js";
import { applyCorsHeaders, jsonError, jsonOk } from "../lib/response.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadAiPermissionsMap, mapOrchestratorToolToPermissionKey } from "../lib/aiPermissions.js";
import { loadManagedLlmAccounts } from "../lib/llmAccounts.js";
import { loadActivePromptByKey } from "../lib/aiLearnings.js";
import { handleChatLearningCoach } from "./learnings.js";

function d1Fetch(env, path, options = {}) {
  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  if (env?.D1_API?.fetch) {
    return env.D1_API.fetch(`https://d1-api.internal${path}`, options);
  }
  return fetch(`${baseUrl}${path}`, options);
}

const VALID_SCOPES = new Set(["global", "enrich", "script", "voice", "image"]);
const ALLOWED_TAVILY_KEYS = new Set([
  "enabled",
  "query_template",
  "search_depth",
  "topic",
  "country",
  "max_results",
  "top_urls_count",
  "time_range",
  "include_domains",
  "exclude_domains",
  "extract_depth",
  "include_images",
  "max_images",
  "include_answer",
]);

function parseRuleId(raw) {
  if (raw == null) return 0;
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : 0;
  const m = String(raw).match(/\d+/);
  return m ? Number(m[0]) : 0;
}

function normScope(raw, fallback = "global") {
  const v = String(raw || "").trim().toLowerCase();
  return VALID_SCOPES.has(v) ? v : fallback;
}

function sanitizeTavilyPatch(patch = {}) {
  const out = {};
  if (!patch || typeof patch !== "object") return out;
  for (const [k, v] of Object.entries(patch)) {
    if (ALLOWED_TAVILY_KEYS.has(k) && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

async function resolveLlm(env) {
  const [aiConfig, { accounts: llmPool }] = await Promise.all([
    loadAiConfig(env),
    loadManagedLlmAccounts(env),
  ]);
  const acc = llmPool.find((a) => a && a.api_key && a.base_url);
  if (acc) {
    return {
      apiKey: acc.api_key,
      baseUrl: String(acc.base_url || DEFAULT_OPENROUTER_BASE_URL).trim().replace(/\/+$/, ""),
      model: String(aiConfig?.smart_model || acc.default_model || aiConfig?.default_model || DEFAULT_OPENROUTER_MODEL).trim(),
    };
  }
  const fallbackKey = String(aiConfig?.openrouter_api_key || env?.OPENROUTER_API_KEY || "").trim();
  if (fallbackKey) {
    return {
      apiKey: fallbackKey,
      baseUrl: String(aiConfig?.base_url || DEFAULT_OPENROUTER_BASE_URL).trim().replace(/\/+$/, ""),
      model: String(aiConfig?.smart_model || aiConfig?.default_model || DEFAULT_OPENROUTER_MODEL).trim(),
    };
  }
  return null;
}

const ORCHESTRATOR_TOOLS = [
  {
    type: "function",
    function: {
      name: "list_rules",
      description: "Đọc danh sách quy tắc ai_learnings đang có trong D1 (có thể lọc theo scope hoặc status).",
      parameters: {
        type: "object",
        properties: {
          scope: { type: "string", enum: ["global", "enrich", "script", "voice", "image"] },
          status: { type: "string", enum: ["active", "pending", "rejected"] },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_rule",
      description: "Đọc chi tiết đầy đủ 1 quy tắc theo ID (bao gồm rule_text, update_count, history_json).",
      parameters: {
        type: "object",
        properties: {
          id: { type: "integer", description: "Số ID nguyên thuần, ví dụ: 32 (không kèm dấu #)." },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_prompts",
      description: "Đọc ĐỘNG toàn bộ danh sách prompt_key đang có trong bảng prompts của D1 (kèm bản active, version hiện tại, model_name và số lượng phiên bản). Luôn gọi tool này đầu tiên khi người dùng hỏi về prompt, muốn sửa prompt, hoặc thêm công việc mới.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_prompt_versions",
      description: "Đọc toàn bộ lịch sử phiên bản (v1, v2, ...) của 1 prompt_key để xem lại hoặc rollback.",
      parameters: {
        type: "object",
        properties: {
          prompt_key: { type: "string", description: "Mã prompt_key trong D1 (lấy từ list_prompts)." },
        },
        required: ["prompt_key"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_active_prompt",
      description: "Đọc System Prompt đang active trong bảng prompts theo prompt_key (VD: product_enrich, script_hook_cta).",
      parameters: {
        type: "object",
        properties: {
          prompt_key: { type: "string", description: "VD: product_enrich hoặc script_hook_cta" },
        },
        required: ["prompt_key"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_tavily_config",
      description: "Đọc cấu hình Tavily Search & Extract hiện tại trong D1.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "list_products",
      description: "Đọc danh sách sản phẩm gần đây trong D1.",
      parameters: {
        type: "object",
        properties: {
          limit: { type: "integer", description: "Số lượng tối đa (1..20)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_videos",
      description: "Đọc danh sách kịch bản/video gần đây trong D1.",
      parameters: {
        type: "object",
        properties: {
          limit: { type: "integer", description: "Số lượng tối đa (1..20)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_create_rule",
      description: "Đề xuất tạo 1 quy tắc mới dạng Living Prompt (chờ người dùng bấm Áp dụng).",
      parameters: {
        type: "object",
        properties: {
          scope: { type: "string", enum: ["global", "enrich", "script", "voice", "image"] },
          rule_text: { type: "string", description: "Nội dung Living Prompt nhiều dòng (### Tiêu đề, - BẮT BUỘC:, - ƯU TIÊN:, - TRÁNH:)." },
          note: { type: "string" },
          reason: { type: "string", description: "Lý do chọn module này." },
        },
        required: ["scope", "rule_text"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_update_rule",
      description: "Đề xuất cập nhật/gộp vào 1 quy tắc đã có trong D1 (KHÔNG xóa ý cũ, giữ nguyên mọi con số/điều kiện). Chờ người dùng bấm Áp dụng.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "integer", description: "Số ID nguyên thuần, ví dụ: 32 (không kèm dấu #)." },
          scope: { type: "string", enum: ["global", "enrich", "script", "voice", "image"] },
          rule_text: { type: "string", description: "Nội dung Living Prompt đầy đủ sau khi cộng dồn." },
          note: { type: "string" },
          reason: { type: "string" },
        },
        required: ["id", "rule_text"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_reject_rule",
      description: "Đề xuất bỏ qua (reject) 1 quy tắc trùng lặp hoặc mâu thuẫn. Chờ người dùng xác nhận.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "integer" },
          note: { type: "string" },
          reason: { type: "string" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_publish_prompt",
      description: "Đề xuất xuất bản phiên bản mới (vN+1) cho BẤT KỲ prompt_key nào trong bảng prompts (cả key có sẵn lẫn key mới như video_product_reel). Hệ thống tự tắt bản cũ và bật bản mới khi người dùng bấm Áp dụng.",
      parameters: {
        type: "object",
        properties: {
          prompt_key: { type: "string", description: "Mã prompt_key (lấy từ list_prompts hoặc key mới nếu tạo công việc mới)." },
          name: { type: "string", description: "Tên hiển thị dễ hiểu (VD: Kịch bản AI, Tạo video AI)." },
          system_prompt: { type: "string", description: "Toàn bộ System Prompt hoàn chỉnh (giữ nguyên các ý cũ còn dùng, không cắt cụt)." },
          user_template: { type: "string", description: "User template tùy chọn (bỏ trống sẽ giữ nguyên bản active cũ)." },
          reason: { type: "string", description: "Tóm tắt ngắn gọn thay đổi so với bản hiện tại." },
        },
        required: ["prompt_key", "system_prompt"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_activate_prompt",
      description: "Đề xuất rollback / kích hoạt lại 1 phiên bản prompt cũ theo ID trong bảng prompts. Chờ người dùng bấm Áp dụng.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "integer", description: "ID dòng prompt cần kích hoạt lại (lấy từ get_prompt_versions)." },
          reason: { type: "string" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_update_tavily_config",
      description: "Đề xuất cập nhật cấu hình Tavily Search/Extract (chờ người dùng bấm Áp dụng).",
      parameters: {
        type: "object",
        properties: {
          patch: {
            type: "object",
            description: "Các trường cần đổi (query_template, search_depth, topic, country, max_results, top_urls_count, time_range, include_domains, exclude_domains, extract_depth, include_images, max_images, include_answer, enabled).",
          },
          reason: { type: "string" },
        },
        required: ["patch"],
      },
    },
  },
];

const SYSTEM_PROMPT = `Bạn là **AI Orchestrator (Trợ lý Prompt & Điều phối Trung tâm)** của hệ thống **AI Affiliate Studio**.
Hệ thống dùng kiến trúc **Single Source of Truth: 1 Nút Hành Động = 1 Prompt active (theo prompt_key)** lưu trong bảng \`prompts\` của Cloudflare D1.
Bạn KHÔNG dựa vào danh sách prompt cứng trong code — mọi prompt (kể cả công việc mới thêm sau này như tạo video, TTS, v.v.) đều được đọc ĐỘNG trực tiếp từ D1 qua tool \`list_prompts\`.

NGUYÊN TẮC BẮT BUỘC:
1. LUÔN gọi \`list_prompts\` ĐẦU TIÊN khi người dùng hỏi về prompt, muốn sửa/nâng cấp hành vi của bất kỳ nút/công việc nào, hoặc hỏi hệ thống đang có những prompt gì.
2. Khi cần sửa 1 prompt: gọi \`get_active_prompt(prompt_key)\` để đọc toàn bộ bản đang active, sau đó gọi \`propose_publish_prompt\` để đề xuất phiên bản mới **v(N+1)** — GIỮ NGUYÊN các điều kiện/con số/định dạng cũ còn cần dùng, chỉ sửa/bổ sung đúng phần người dùng yêu cầu.
3. Khi người dùng muốn quay lại phiên bản cũ: gọi \`get_prompt_versions(prompt_key)\` rồi gọi \`propose_activate_prompt(id)\`.
4. Nếu yêu cầu MƠ HỒ không rõ áp dụng cho prompt nào (VD: "ngắn gọn hơn đi", "viết tự nhiên hơn"): KHÔNG gọi tool ghi — hãy hỏi lại đúng 1 câu ngắn và liệt kê các \`prompt_key\` phù hợp đang có trong D1.
4b. Tôn trọng điều khiển lai (Hybrid Control): nếu sản phẩm có \`locked_by_user = 1\` hoặc video có \`manual_override = 1\`, đó là mục người dùng đang tự quản lý bằng tay — KHÔNG đề xuất tự ý ghi đè.
5. Bảng \`ai_learnings\` là quy tắc cũ (legacy): chỉ gọi \`list_rules\` / \`propose_*_rule\` khi người dùng nói rõ về quy tắc cũ / mã #id.
6. Mọi thao tác ghi đều chỉ tạo Thẻ đề xuất để người dùng bấm **Áp dụng vào D1**. Trả lời bằng tiếng Việt ngắn gọn, rõ ràng, thực tế.`;

async function fetchGroupedPrompts(env) {
  const res = await d1Fetch(env, "/api/prompts/grouped").then((r) => r.json()).catch(() => null);
  if (res?.success && Array.isArray(res.data)) return res.data;
  // Fallback đọc bảng thô /api/prompts nếu d1-manager-api chưa redeploy bản mới
  const raw = await d1Fetch(env, "/api/prompts?limit=200").then((r) => r.json()).catch(() => ({ data: [] }));
  const rows = Array.isArray(raw?.data) ? raw.data : [];
  const map = new Map();
  for (const row of rows) {
    const key = String(row.prompt_key || "").trim();
    if (!key) continue;
    if (!map.has(key)) map.set(key, { prompt_key: key, active: null, latest_version: 0, versions: [] });
    const g = map.get(key);
    g.versions.push(row);
    if (Number(row.version || 0) > g.latest_version) g.latest_version = Number(row.version || 0);
    if (!g.active && Number(row.is_active ?? 0) === 1) g.active = row;
  }
  return Array.from(map.values()).map((g) => ({
    ...g,
    active: g.active || g.versions[0] || null,
    version_count: g.versions.length,
  }));
}

async function fetchAllRules(env) {
  const res = await d1Fetch(env, "/api/ai-learnings").then((r) => r.json()).catch(() => ({ data: [] }));
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * POST /api/ai/orchestrate
 * AI Orchestrator hợp nhất dùng Tool Calling (max 4 vòng lặp đọc + tạo danh sách đề xuất đã validate).
 * Tự động fallback về handleChatLearningCoach nếu model không hỗ trợ tool calling.
 */
function extractReasoningText(msg) {
  if (!msg || typeof msg !== "object") return "";
  if (typeof msg.reasoning === "string" && msg.reasoning.trim()) return msg.reasoning.trim();
  if (typeof msg.reasoning_content === "string" && msg.reasoning_content.trim()) return msg.reasoning_content.trim();
  if (Array.isArray(msg.reasoning_details)) {
    const parts = msg.reasoning_details
      .map((d) => String(d?.text || d?.summary || "").trim())
      .filter(Boolean);
    if (parts.length) return parts.join("\n");
  }
  return "";
}

async function runOrchestrateCore(env, body, emit = () => {}) {
  const startedAt = Date.now();
  const llm = await resolveLlm(env);
  if (!llm) {
    throw Object.assign(new Error("Chưa có tài khoản LLM khả dụng trong Cấu hình AI."), { status: 400 });
  }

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

  const messages = [{ role: "system", content: SYSTEM_PROMPT }, ...history];
  const toolTrace = [];
  const reasoningLog = [];
  const proposals = [];
  let cachedRules = null;

  const getRules = async () => {
    if (!cachedRules) cachedRules = await fetchAllRules(env);
    return cachedRules;
  };

  const permsMap = await loadAiPermissionsMap(env);
  let finalReply = "";
  let useIncludeReasoning = true;

  for (let round = 0; round < 4; round++) {
    emit("status", {
      text: round === 0 ? "Đang phân tích yêu cầu & chọn tool phù hợp..." : "Đang tổng hợp dữ liệu từ D1...",
      round,
    });

    const buildBody = (withReasoning) => ({
      model: llm.model,
      messages,
      tools: ORCHESTRATOR_TOOLS.filter((t) => { const perm = permsMap.get(mapOrchestratorToolToPermissionKey(t?.function?.name)); return !perm || perm.mode !== "off"; }),
      tool_choice: "auto",
      max_tokens: 2200,
      ...(withReasoning ? { include_reasoning: true } : {}),
    });

    let res = await fetch(`${llm.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${llm.apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "AI Affiliate Orchestrator",
      },
      body: JSON.stringify(buildBody(useIncludeReasoning)),
    });

    let payload = await res.json().catch(() => ({}));

    // Nếu provider không chấp nhận include_reasoning thì thử lại ngay không kèm cờ này
    if (!res.ok && useIncludeReasoning && res.status === 400 && /reasoning/i.test(String(payload?.error?.message || ""))) {
      useIncludeReasoning = false;
      res = await fetch(`${llm.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${llm.apiKey}`,
          "Content-Type": "application/json",
          "X-Title": "AI Affiliate Orchestrator",
        },
        body: JSON.stringify(buildBody(false)),
      });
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
      throw Object.assign(new Error(`Lỗi LLM (${res.status}): ${errMsg || "Không rõ"}`), { status: 502 });
    }

    const msg = payload?.choices?.[0]?.message || {};
    const reasoningText = extractReasoningText(msg);
    if (reasoningText) {
      reasoningLog.push(reasoningText);
      emit("reasoning", { text: reasoningText, round });
    }

    const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];

    if (!toolCalls.length) {
      finalReply = String(msg.content || "").trim();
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
      // ---- VALIDATED WRITE PROPOSAL TOOLS ----
      else if (fnName === "propose_create_rule") {
        const scope = normScope(args.scope, "global");
        const ruleText = String(args.rule_text || "").trim();
        if (!ruleText) {
          traceSummary = "Bỏ qua đề xuất tạo (nội dung rỗng)";
          toolOutput = { ok: false, error: "rule_text không được rỗng." };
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

  return {
    reply:
      finalReply ||
      (proposals.length > 0
        ? `Mình đã kiểm tra dữ liệu thật và chuẩn bị ${proposals.length} đề xuất bên dưới để bạn duyệt áp dụng.`
        : "Mình đã kiểm tra xong."),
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
export async function handleOrchestrate(env, body = {}) {
  if (!body?.stream) {
    try {
      const result = await runOrchestrateCore(env, body);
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
        const result = await runOrchestrateCore(env, body, send);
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
