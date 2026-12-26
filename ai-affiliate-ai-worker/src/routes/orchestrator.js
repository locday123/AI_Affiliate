import {
  DEFAULT_D1_API_BASE_URL,
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_MODEL,
} from "../config.js";
import { jsonError, jsonOk } from "../lib/response.js";
import { loadAiConfig } from "../lib/aiConfig.js";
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
      description: "Đề xuất biên dịch/xuất bản 1 phiên bản mới của System Prompt trong bảng prompts (VD: product_enrich, script_hook_cta). Chờ người dùng bấm Áp dụng.",
      parameters: {
        type: "object",
        properties: {
          prompt_key: { type: "string" },
          name: { type: "string" },
          system_prompt: { type: "string", description: "Toàn bộ System Prompt Markdown hoàn chỉnh." },
          reason: { type: "string" },
        },
        required: ["prompt_key", "system_prompt"],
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

const SYSTEM_PROMPT = `Bạn là **AI Orchestrator (Điều phối viên Trung tâm)** của hệ thống **AI Affiliate Studio**.
Bạn có bộ Tool gọi trực tiếp dữ liệu thật từ Cloudflare D1 (đọc ngay lập tức, mọi thao tác ghi đều tạo Thẻ đề xuất để người dùng bấm Áp dụng).

BẢN ĐỒ MODULE HỆ THỐNG:
- [enrich] Tavily Enrich — prompt_key: "product_enrich" — file: enrichProduct.js (tìm kiếm Tavily, lấy ảnh raw, bóc tách price/review_count/description).
- [script] Kịch bản AI — prompt_key: "script_hook_cta" — file: script.js (viết Hook/Body/CTA/Caption/Hashtag).
- [voice] Giọng nói / TTS — file: voice.js (ElevenLabs, phát âm, tốc độ đọc, ngắt nghỉ).
- [image] AI Image — file: image.js (Flux / Cloudflare Workers AI, bố cục, ánh sáng, ảnh bìa).
- [global] Chung — chỉ dùng khi áp dụng từ 2 module trở lên.

NGUYÊN TẮC BẮT BUỘC:
1. LUÔN gọi tool đọc dữ liệu thật (list_rules, get_rule, get_active_prompt, get_tavily_config, list_products, list_videos) TRƯỚC KHI phân tích, sửa, gộp, quét mâu thuẫn hoặc biên dịch prompt.
2. Khi được yêu cầu sửa/cập nhật 1 quy tắc cũ (#id): gọi get_rule(id) trước, sau đó gọi propose_update_rule với ID số nguyên thuần và GIỮ NGUYÊN toàn bộ ý/con số/điều kiện cũ (cộng dồn dạng Living Prompt: ### Tiêu đề, - BẮT BUỘC:, - ƯU TIÊN:, - TRÁNH:).
3. Nếu yêu cầu MƠ HỒ không rõ đang nói module nào (VD: "ngắn gọn hơn đi", "chỉnh lại cho hay"): KHÔNG gọi tool ghi — hãy hỏi lại đúng 1 câu ngắn để người dùng chọn module.
4. Khi quét mâu thuẫn: TUYỆT ĐỐI KHÔNG báo mâu thuẫn chéo giữa [enrich] và [script] (2 bước tách biệt bổ trợ nhau).
5. Trả lời bằng tiếng Việt ngắn gọn, rõ ràng, thực tế.`;

async function fetchAllRules(env) {
  const res = await d1Fetch(env, "/api/ai-learnings").then((r) => r.json()).catch(() => ({ data: [] }));
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * POST /api/ai/orchestrate
 * AI Orchestrator hợp nhất dùng Tool Calling (max 4 vòng lặp đọc + tạo danh sách đề xuất đã validate).
 * Tự động fallback về handleChatLearningCoach nếu model không hỗ trợ tool calling.
 */
export async function handleOrchestrate(env, body = {}) {
  const llm = await resolveLlm(env);
  if (!llm) {
    return jsonError("Chưa có tài khoản LLM khả dụng trong Cấu hình AI.", 400);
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
    return jsonError("Vui lòng nhập nội dung yêu cầu.", 400);
  }

  const messages = [{ role: "system", content: SYSTEM_PROMPT }, ...history];
  const toolTrace = [];
  const proposals = [];
  let cachedRules = null;

  const getRules = async () => {
    if (!cachedRules) cachedRules = await fetchAllRules(env);
    return cachedRules;
  };

  let finalReply = "";

  for (let round = 0; round < 4; round++) {
    const res = await fetch(`${llm.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${llm.apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "AI Affiliate Orchestrator",
      },
      body: JSON.stringify({
        model: llm.model,
        messages,
        tools: ORCHESTRATOR_TOOLS,
        tool_choice: "auto",
        max_tokens: 2200,
      }),
    });

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = String(payload?.error?.message || "");
      // Nếu model không hỗ trợ tool calling -> fallback êm về chat-learning-coach
      if (round === 0 && /tool|function/i.test(errMsg)) {
        const fb = await handleChatLearningCoach(env, body);
        const fbJson = await fb.json().catch(() => ({}));
        if (fbJson?.success && fbJson?.data) {
          const d = fbJson.data;
          return jsonOk({
            reply: d.reply,
            proposals: d.proposal ? [{ ...d.proposal, kind: "rule" }] : [],
            clarify_options: Array.isArray(d.options) ? d.options : [],
            tool_trace: [{ tool: "fallback_coach", summary: "Model chưa hỗ trợ Tool Calling → tự chuyển sang Rule Coach." }],
            model: llm.model,
          });
        }
      }
      return jsonError(`Lỗi LLM (${res.status}): ${errMsg || "Không rõ"}`, 502);
    }

    const msg = payload?.choices?.[0]?.message || {};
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

      let toolOutput = { ok: false, error: `Unknown tool: ${fnName}` };

      // ---- READ TOOLS ----
      if (fnName === "list_rules") {
        const all = await getRules();
        const filtered = all.filter((r) => {
          if (args.scope && normScope(r.scope) !== normScope(args.scope)) return false;
          if (args.status && String(r.status) !== String(args.status)) return false;
          return true;
        });
        toolTrace.push({
          tool: "list_rules",
          summary: `Đọc ${filtered.length} quy tắc${args.scope ? ` [${args.scope}]` : ""}${args.status ? ` (${args.status})` : ""}`,
        });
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
        toolTrace.push({ tool: "get_rule", summary: found ? `Đọc chi tiết #${id} [${normScope(found.scope)}]` : `Không thấy #${id}` });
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
        toolTrace.push({ tool: "get_active_prompt", summary: pr ? `Đọc prompt ${key} (v${pr.version || 1})` : `Không thấy ${key}` });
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
        toolTrace.push({ tool: "get_tavily_config", summary: "Đọc cấu hình Tavily hiện tại" });
        toolOutput = cfgRes?.data || { ok: false, error: "Không đọc được tavily_config" };
      } else if (fnName === "list_products") {
        const lim = Math.max(1, Math.min(20, Number(args.limit || 10)));
        const pRes = await d1Fetch(env, `/api/products?limit=${lim}`).then((r) => r.json()).catch(() => ({ data: [] }));
        const list = Array.isArray(pRes?.data) ? pRes.data : [];
        toolTrace.push({ tool: "list_products", summary: `Đọc ${list.length} sản phẩm gần đây` });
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
        toolTrace.push({ tool: "list_videos", summary: `Đọc ${list.length} kịch bản/video` });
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
          toolTrace.push({ tool: "propose_create_rule", summary: `Đề xuất tạo quy tắc mới [${scope}]` });
          toolOutput = { ok: true, queued_for_user_approval: true, action: "create", scope };
        }
      } else if (fnName === "propose_update_rule") {
        const id = parseRuleId(args.id);
        const all = await getRules();
        const found = all.find((r) => Number(r.id) === id);
        const ruleText = String(args.rule_text || "").trim();
        if (!found) {
          toolOutput = { ok: false, error: `ID #${id} không tồn tại trong D1.` };
        } else if (!ruleText) {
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
          toolTrace.push({ tool: "propose_update_rule", summary: `Đề xuất cập nhật #${id} [${scope}]` });
          toolOutput = { ok: true, queued_for_user_approval: true, action: "update", validated_id: id, scope };
        }
      } else if (fnName === "propose_reject_rule") {
        const id = parseRuleId(args.id);
        const all = await getRules();
        const found = all.find((r) => Number(r.id) === id);
        if (!found) {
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
          toolTrace.push({ tool: "propose_reject_rule", summary: `Đề xuất bỏ qua #${id}` });
          toolOutput = { ok: true, queued_for_user_approval: true, action: "reject", validated_id: id };
        }
      } else if (fnName === "propose_publish_prompt") {
        const key = String(args.prompt_key || "").trim();
        const sysPrompt = String(args.system_prompt || "").trim();
        if (!key || !sysPrompt) {
          toolOutput = { ok: false, error: "Thiếu prompt_key hoặc system_prompt." };
        } else {
          proposals.push({
            kind: "prompt",
            action: "publish_prompt",
            prompt_key: key,
            name: String(args.name || "").trim(),
            system_prompt: sysPrompt,
            scope_reason: String(args.reason || "").trim(),
          });
          toolTrace.push({ tool: "propose_publish_prompt", summary: `Đề xuất xuất bản prompt "${key}"` });
          toolOutput = { ok: true, queued_for_user_approval: true, prompt_key: key };
        }
      } else if (fnName === "propose_update_tavily_config") {
        const cleanPatch = sanitizeTavilyPatch(args.patch);
        if (!Object.keys(cleanPatch).length) {
          toolOutput = { ok: false, error: "Không có trường tavily_config hợp lệ nào trong patch." };
        } else {
          proposals.push({
            kind: "tavily_config",
            action: "update_tavily_config",
            patch: cleanPatch,
            scope_reason: String(args.reason || "").trim(),
          });
          toolTrace.push({
            tool: "propose_update_tavily_config",
            summary: `Đề xuất sửa tavily_config (${Object.keys(cleanPatch).join(", ")})`,
          });
          toolOutput = { ok: true, queued_for_user_approval: true, keys: Object.keys(cleanPatch) };
        }
      }

      messages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: JSON.stringify(toolOutput),
      });
    }
  }

  return jsonOk({
    reply:
      finalReply ||
      (proposals.length > 0
        ? `Mình đã kiểm tra dữ liệu thật và chuẩn bị ${proposals.length} đề xuất bên dưới để bạn duyệt áp dụng.`
        : "Mình đã kiểm tra xong."),
    proposals,
    clarify_options: [],
    tool_trace: toolTrace,
    model: llm.model,
  });
}
