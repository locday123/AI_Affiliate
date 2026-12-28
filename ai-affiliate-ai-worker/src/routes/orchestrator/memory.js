import { fetchChatCompletion } from "../../lib/llmClient.js";
import { CONF_RANK, callD1, computeWordOverlap, d1Fetch } from "./helpers.js";

let _systemMapCache = null;
let _systemMapCacheAt = 0;

export async function loadSystemMap(env, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && _systemMapCache && now - _systemMapCacheAt < 60000) {
    return _systemMapCache;
  }
  const res = await d1Fetch(env, "/api/system-map").then((r) => r.json()).catch(() => null);
  const data = res?.data || null;
  if (data) {
    _systemMapCache = data;
    _systemMapCacheAt = now;
  }
  return data;
}

export function formatSystemMapForPrompt(map) {
  if (!map || !Array.isArray(map.tables)) return "";
  const lines = [];
  const tblLines = map.tables.map(
    (t) => `  - ${t.name} (${t.rows} dòng): ${(t.columns || []).slice(0, 18).join(", ")}`
  );
  lines.push("BẢNG D1 (quét trực tiếp từ database):\n" + tblLines.join("\n"));

  if (Array.isArray(map.active_prompts) && map.active_prompts.length > 0) {
    lines.push(
      "PROMPTS ACTIVE: " +
        map.active_prompts.map((p) => `${p.prompt_key}(v${p.version || 1})`).join(", ")
    );
  }
  if (map.ai_config) {
    lines.push(
      `CHẾ ĐỘ HIỆN TẠI: autopilot=${map.ai_config.autopilot_mode || "hybrid"}, default_model=${map.ai_config.default_model || "(trống)"}`
    );
  }
  if (Array.isArray(map.ui_map?.tabs) && map.ui_map.tabs.length > 0) {
    lines.push(
      "CẤU TRÚC WEB/UI: " +
        map.ui_map.tabs.map((t) => t.name).join(", ") +
        (Array.isArray(map.ui_map.settings_panels)
          ? " | Cài đặt: " + map.ui_map.settings_panels.map((p) => p.name).join(", ")
          : "")
    );
  }
  return "BẢN ĐỒ HỆ THỐNG SỐNG (tự động cập nhật, không cần nhớ cứng):\n" + lines.join("\n");
}

export function detectRelevantScopes(userMsg = "") {
  const q = String(userMsg || "").toLowerCase();
  const scopes = new Set(["global", "orchestrator"]);
  if (/(kịch bản|script|hook|cta|caption|video|qa|viết lại|nội dung)/.test(q)) scopes.add("script");
  if (/(ảnh|image|hình|thumbnail|visual|banner)/.test(q)) scopes.add("image");
  if (/(giọng|voice|audio|tts|đọc|mp3|elevenlabs)/.test(q)) scopes.add("voice");
  if (/(enrich|cào|tìm hiểu|sản phẩm|thông tin|tavily|shopee|tiktok)/.test(q)) scopes.add("enrich");
  return scopes;
}

export function scoreRuleRelevance(rule, relevantScopes, queryTokens) {
  const scope = String(rule?.scope || "global").toLowerCase();
  const text = String(rule?.rule_text || "").toLowerCase();
  let score = 0;
  if (scope === "global" || scope === "orchestrator") score += 4;
  else if (relevantScopes.has(scope)) score += 6;
  score += (CONF_RANK[String(rule?.confidence || "medium")] || 1) * 1.5;
  score += Math.min(3, Number(rule?.update_count || 0) * 0.5);
  if (queryTokens.length > 0) {
    let hits = 0;
    for (const tok of queryTokens) {
      if (text.includes(tok)) hits += 1;
    }
    score += Math.min(6, hits * 2);
  }
  return score;
}

export async function buildMemoryBlock(env, getRulesFn, userMsg = "") {
  const [rules, logsRes, sysMap] = await Promise.all([
    getRulesFn().catch(() => []),
    d1Fetch(env, "/api/ai-decision-logs?limit=10").then((r) => r.json()).catch(() => ({ data: [] })),
    loadSystemMap(env, false).catch(() => null),
  ]);

  const relevantScopes = detectRelevantScopes(userMsg);
  const queryTokens = String(userMsg || "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3)
    .slice(0, 12);

  const activeRules = (Array.isArray(rules) ? rules : [])
    .filter((r) => String(r?.status || "") === "active" && String(r?.rule_text || "").trim())
    .sort((a, b) => {
      const sb = scoreRuleRelevance(b, relevantScopes, queryTokens);
      const sa = scoreRuleRelevance(a, relevantScopes, queryTokens);
      if (sb !== sa) return sb - sa;
      return Number(b?.id || 0) - Number(a?.id || 0);
    })
    .slice(0, 24);

  const recentLogs = Array.isArray(logsRes?.data) ? logsRes.data.slice(0, 10) : [];

  const parts = [];
  const sysText = formatSystemMapForPrompt(sysMap);
  if (sysText) parts.push(sysText);
  if (activeRules.length > 0) {
    const lines = activeRules.map(
      (r) => `- [#${r.id} | ${r.scope || "global"} | ${r.confidence || "medium"}] ${String(r.rule_text).trim()}`
    );
    parts.push("BỘ NHỚ TỰ HỌC (các quy tắc/sở thích ưu tiên theo tác vụ — bắt buộc áp dụng):\n" + lines.join("\n"));
  }
  if (recentLogs.length > 0) {
    const logLines = recentLogs.map((l) => {
      const target = l.target_type ? ` (${l.target_type}${l.target_id ? ` #${l.target_id}` : ""})` : "";
      const body = String(l.reason || l.summary || l.detail || "").trim().slice(0, 160);
      return `- [${l.actor || "system"} | ${l.action || ""}${target}] ${body || "(không có mô tả)"}`;
    });
    parts.push("HOẠT ĐỘNG GẦN ĐÂY (ai_decision_logs — tránh lặp lại lỗi cũ):\n" + logLines.join("\n"));
  }
  try {
    const fewShots = await loadFewShotExamples(env, { limit: 2 });
    const fsBlock = formatFewShotBlock(fewShots).trim();
    if (fsBlock) parts.push(fsBlock);
  } catch (err) {
    console.warn("[memory] loadFewShotExamples failed:", String(err?.message || err));
  }
  return parts.length > 0 ? "\n\n" + parts.join("\n\n") : "";
}

export async function autoLearnAfterTurn(env, llm, { userMsg, finalReply, toolTrace, activeRules }) {
  try {
    const cleanUser = String(userMsg || "").trim();
    if (cleanUser.length < 8) return;
    if (!llm?.apiKey || !llm?.baseUrl || !llm?.model) return;

    const traceList = Array.isArray(toolTrace) ? toolTrace : [];
    const toolSummary = traceList
      .slice(-10)
      .map((t) => {
        const base = `${t?.name || "tool"}:${t?.ok === false ? "ERR(" + String(t?.error || t?.summary || "").slice(0, 100) + ")" : "ok"}`;
        const extra = t?.summary && t?.ok !== false ? ` [${String(t.summary).slice(0, 100)}]` : "";
        return base + extra;
      })
      .join(", ");

    const qaFeedback = traceList
      .filter((t) => /qa/i.test(String(t?.name || "")) || /qa/i.test(String(t?.summary || "")))
      .map((t) => String(t?.summary || "").slice(0, 180))
      .filter(Boolean)
      .join(" | ");

    const existingList = (Array.isArray(activeRules) ? activeRules : [])
      .filter((r) => String(r?.status || "") === "active")
      .slice(0, 40)
      .map((r) => `#${r.id} [${r.scope}]: ${String(r.rule_text || "").slice(0, 110)}`)
      .join("\n");

    const reflectPrompt = `Bạn là bộ lọc trí nhớ tự học cho AI Orchestrator. Hãy xem lượt hội thoại vừa xong và CHỈ rút ra quy tắc/sở thích/bài học THẬT SỰ MỚI, tái sử dụng được cho các lệnh sau (tối đa 2 mục).
KHÔNG lưu: lời chào, câu hỏi thông thường, dữ liệu tạm thời của 1 lần tra cứu, hoặc điều đã có ý nghĩa tương tự trong danh sách bên dưới.
Ưu tiên rút bài học khi: (1) người dùng sửa lại hoặc nêu rõ sở thích, (2) tool báo lỗi lặp lại cần tránh, (3) QA chấm điểm thấp / phát hiện cụm từ cấm.
Chỉ trả về đúng 1 JSON object hợp lệ dạng:
{"learnings":[{"scope":"orchestrator|global|script|enrich|image|voice","rule_text":"Câu quy tắc ngắn gọn, cụ thể, tiếng Việt","confidence":"low|medium|high","reason":"Vì sao đáng nhớ"}]}
Nếu không có bài học mới, trả về {"learnings":[]}.

CÁC QUY TẮC ĐÃ CÓ:
${existingList || "(chưa có)"}

LƯỢT VỪA XONG:
- Người dùng: ${cleanUser.slice(0, 1200)}
- Tool đã chạy: ${toolSummary || "(không có)"}
${qaFeedback ? `- Phản hồi QA: ${qaFeedback}\n` : ""}- AI trả lời: ${String(finalReply || "").slice(0, 1000)}`;

    const llmRes = await fetchChatCompletion({
      baseUrl: llm.baseUrl,
      apiKey: llm.apiKey,
      env,
      timeoutMs: Number(env?.LLM_TIMEOUT_MS || 45000),
      maxRetries: 1,
      body: {
        model: llm.model,
        messages: [{ role: "user", content: reflectPrompt }],
        temperature: 0.1,
        max_tokens: 700,
      },
    });
    if (!llmRes.ok) return;
    const data = llmRes.data || {};
    const raw = String(data?.choices?.[0]?.message?.content || "").trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return;
    const parsed = JSON.parse(jsonMatch[0]);
    const items = Array.isArray(parsed?.learnings) ? parsed.learnings.slice(0, 2) : [];
    if (!items.length) return;

    const allowedScopes = new Set(["global", "orchestrator", "script", "enrich", "image", "voice"]);
    const allowedConf = new Set(["low", "medium", "high"]);
    const pool = Array.isArray(activeRules) ? activeRules.filter((r) => String(r?.status || "") === "active") : [];

    for (const item of items) {
      const ruleText = String(item?.rule_text || "").trim();
      if (ruleText.length < 10) continue;
      const scope = allowedScopes.has(String(item?.scope || "").toLowerCase())
        ? String(item.scope).toLowerCase()
        : "orchestrator";
      const confidence = allowedConf.has(String(item?.confidence || "").toLowerCase())
        ? String(item.confidence).toLowerCase()
        : "medium";
      const reason = String(item?.reason || "Tự học từ lệnh Orchestrator").trim();

      const dup = pool.find((r) => computeWordOverlap(r.rule_text || "", ruleText) >= 0.55);
      if (dup) {
        const nextConf = dup.confidence === "low" ? "medium" : "high";
        await d1Fetch(env, `/api/ai-learnings/${dup.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            confidence: nextConf,
            note: `Củng cố tự động: ${reason}`,
            bump_update_count: true,
          }),
        }).catch(() => {});
        await d1Fetch(env, "/api/ai-decision-logs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            actor: "ai_auto_learn",
            action: "merge_learning",
            entity_type: "ai_learning",
            entity_id: String(dup.id),
            status: "ok",
            summary: `Củng cố bài học #${dup.id} → ${nextConf}: ${String(dup.rule_text || "").slice(0, 100)}`,
          }),
        }).catch(() => {});
      } else {
        const created = await d1Fetch(env, "/api/ai-learnings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scope,
            rule_text: ruleText,
            source: "auto",
            status: "active",
            confidence,
            note: reason,
          }),
        }).then((r) => r.json()).catch(() => null);
        const newId = created?.data?.id;
        pool.push({ id: newId || 0, scope, rule_text: ruleText, status: "active", confidence });
        await d1Fetch(env, "/api/ai-decision-logs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            actor: "ai_auto_learn",
            action: "create_learning",
            entity_type: "ai_learning",
            entity_id: newId ? String(newId) : "",
            status: "ok",
            summary: `Tự học mới [${scope}]: ${ruleText.slice(0, 120)}`,
          }),
        }).catch(() => {});
      }
    }
  } catch {
    // Im lặng để không ảnh hưởng trải nghiệm chat chính
  }
}
