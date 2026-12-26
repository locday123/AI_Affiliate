import {
  DEFAULT_D1_API_BASE_URL,
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_MODEL,
} from "../config.js";
import { jsonError, jsonOk } from "../lib/response.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadManagedLlmAccounts } from "../lib/llmAccounts.js";

function d1Fetch(env, path, options = {}) {
  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  if (env?.D1_API?.fetch) {
    return env.D1_API.fetch(`https://d1-api.internal${path}`, options);
  }
  return fetch(`${baseUrl}${path}`, options);
}

function extractJsonObject(rawText) {
  const txt = String(rawText || "").trim();
  if (!txt) return null;
  try {
    return JSON.parse(txt);
  } catch {}
  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {}
  }
  const start = txt.indexOf("{");
  const end = txt.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(txt.slice(start, end + 1));
    } catch {}
  }
  return null;
}

function normText(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wordOverlap(a, b) {
  const sa = new Set(normText(a).split(" ").filter((w) => w.length > 2));
  const sb = new Set(normText(b).split(" ").filter((w) => w.length > 2));
  if (!sa.size || !sb.size) return 0;
  let common = 0;
  for (const w of sa) {
    if (sb.has(w)) common++;
  }
  return common / Math.min(sa.size, sb.size);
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
      model: String(acc.default_model || aiConfig?.default_model || DEFAULT_OPENROUTER_MODEL).trim(),
    };
  }
  const fallbackKey = String(aiConfig?.openrouter_api_key || env?.OPENROUTER_API_KEY || "").trim();
  if (fallbackKey) {
    return {
      apiKey: fallbackKey,
      baseUrl: String(aiConfig?.base_url || DEFAULT_OPENROUTER_BASE_URL).trim().replace(/\/+$/, ""),
      model: String(aiConfig?.default_model || DEFAULT_OPENROUTER_MODEL).trim(),
    };
  }
  return null;
}

/**
 * POST /api/ai/reflect-learnings
 * - Đọc toàn bộ quy tắc hiện có (kèm #id, status, scope)
 * - LLM quyết định: "update" (gộp vào rule cũ), "skip" (trùng lặp), hoặc "create" (thật sự mới)
 * - Có lớp lọc trùng cơ học phòng trường hợp LLM quên
 */
export async function handleReflectLearnings(env, body = {}) {
  const llm = await resolveLlm(env);
  if (!llm) {
    return jsonError("Chưa có tài khoản LLM khả dụng trong Cấu hình AI.", 400);
  }

  const [productsRes, videosRes, allLearningsRes] = await Promise.all([
    d1Fetch(env, "/api/products?limit=15").then((r) => r.json()).catch(() => ({ data: [] })),
    d1Fetch(env, "/api/videos?limit=20").then((r) => r.json()).catch(() => ({ data: [] })),
    d1Fetch(env, "/api/ai-learnings").then((r) => r.json()).catch(() => ({ data: [] })),
  ]);

  const products = Array.isArray(productsRes?.data) ? productsRes.data : [];
  const videos = Array.isArray(videosRes?.data) ? videosRes.data : [];
  const existingRules = (Array.isArray(allLearningsRes?.data) ? allLearningsRes.data : []).filter(
    (r) => r && r.status !== "rejected"
  );
  const existingById = new Map(existingRules.map((r) => [Number(r.id), r]));
  const customNote = String(body?.context || "").trim();

  const summaryLines = [
    customNote ? `Ghi chú người dùng:\n${customNote}` : "",
    products.length
      ? `Sản phẩm gần đây (${products.length}):\n` +
        products
          .slice(0, 10)
          .map(
            (p) =>
              `- #${p.id} ${p.title} | giá: ${p.price || 0} | mô tả: ${String(p.description || "").slice(0, 120)}`
          )
          .join("\n")
      : "",
    videos.length
      ? `Kịch bản gần đây (${videos.length}):\n` +
        videos
          .slice(0, 12)
          .map((v) => `- [${v.status}] ${String(v.hook_text || v.title_caption || "").slice(0, 120)}`)
          .join("\n")
      : "",
    existingRules.length
      ? `QUY TẮC ĐÃ CÓ TRONG D1 (${existingRules.length}):\n` +
        existingRules
          .map((r) => `- #${r.id} [${r.scope} | ${r.status}] ${r.rule_text}`)
          .join("\n")
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  if (!summaryLines.trim()) {
    return jsonError("Chưa có đủ dữ liệu sản phẩm/kịch bản để AI rút kinh nghiệm.", 400);
  }

  const prompt = [
    `Phân tích dữ liệu thực tế từ hệ thống AI Affiliate dưới đây và đề xuất tối đa 3 thao tác để bộ nhớ quy tắc LUÔN GỌN GÀNG, KHÔNG TRÙNG LẶP.`,
    ``,
    `Quy tắc bắt buộc:`,
    `1. NẾU ý mới đã trùng với một quy tắc đã có → trả về "action": "skip", "target_id": <id>.`,
    `2. NẾU ý mới bổ sung, mở rộng hoặc làm rõ hơn cho một quy tắc đã có → BẮT BUỘC trả về "action": "update", "target_id": <id>, viết lại "rule_text" gộp gọn cả ý cũ lẫn ý mới thành 1 câu súc tích.`,
    `3. CHỈ trả về "action": "create" khi quy tắc đó HOÀN TOÀN MỚI, không thể gộp vào bất kỳ quy tắc nào đã có.`,
    `- "scope": "enrich" (bóc tách thông tin Tavily), "script" (viết kịch bản/hook), hoặc "global" (chung).`,
    ``,
    summaryLines.slice(0, 11000),
    ``,
    `Chỉ trả về duy nhất 1 JSON object:`,
    `{`,
    `  "rules": [`,
    `    {`,
    `      "action": "create | update | skip",`,
    `      "target_id": null,`,
    `      "scope": "script | enrich | global",`,
    `      "rule_text": "1 câu ngắn gọn, cụ thể (đã gộp gọn nếu update)",`,
    `      "confidence": "high | medium | low",`,
    `      "note": "Lý do rút ra / gộp (ngắn gọn)"`,
    `    }`,
    `  ]`,
    `}`,
  ].join("\n");

  const res = await fetch(`${llm.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${llm.apiKey}`,
      "Content-Type": "application/json",
      "X-Title": "AI Affiliate Self-Learning (Dedup)",
    },
    body: JSON.stringify({
      model: llm.model,
      messages: [
        {
          role: "system",
          content:
            "Bạn là chuyên gia tối ưu bộ nhớ quy tắc AI Affiliate. Ưu tiên gộp (update) vào quy tắc có sẵn thay vì tạo trùng. Chỉ trả về JSON hợp lệ.",
        },
        { role: "user", content: prompt },
      ],
      max_tokens: 900,
      response_format: { type: "json_object" },
    }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    return jsonError(`Lỗi LLM (${res.status}): ${payload?.error?.message || "Không rõ"}`, 502);
  }

  const rawText = String(payload?.choices?.[0]?.message?.content || "").trim();
  const parsed = extractJsonObject(rawText) || {};
  const rules = Array.isArray(parsed?.rules) ? parsed.rules.slice(0, 5) : [];

  const created = [];
  const updated = [];
  let skippedCount = 0;

  for (const r of rules) {
    const action = String(r?.action || "create").trim().toLowerCase();
    const ruleText = String(r?.rule_text || "").trim();
    const targetId = Number(r?.target_id || 0);

    if (action === "skip") {
      skippedCount++;
      continue;
    }
    if (!ruleText) continue;

    // 1) Cập nhật/gộp vào quy tắc có sẵn
    if (action === "update" && targetId > 0 && existingById.has(targetId)) {
      const oldRule = existingById.get(targetId);
      if (normText(oldRule.rule_text) === normText(ruleText)) {
        skippedCount++;
        continue;
      }
      const patchRes = await d1Fetch(env, `/api/ai-learnings/${targetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: r?.scope || oldRule.scope,
          rule_text: ruleText,
          confidence: r?.confidence || oldRule.confidence,
          note: String(r?.note || oldRule.note || "").trim(),
        }),
      })
        .then((x) => x.json())
        .catch(() => null);

      if (patchRes?.success && patchRes?.data) {
        existingById.set(targetId, patchRes.data);
        updated.push(patchRes.data);
      }
      continue;
    }

    // 2) Chốt chặn chống trùng cơ học trước khi tạo mới (overlap >= 0.8)
    const duplicateMatch = existingRules.find(
      (old) =>
        normText(old.rule_text) === normText(ruleText) ||
        (old.scope === (r?.scope || "global") && wordOverlap(old.rule_text, ruleText) >= 0.8)
    );
    if (duplicateMatch) {
      skippedCount++;
      continue;
    }

    // 3) Tạo mới thật sự
    const saveRes = await d1Fetch(env, "/api/ai-learnings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: r?.scope || "global",
        rule_text: ruleText,
        source: "auto",
        status: "pending",
        confidence: r?.confidence || "medium",
        note: String(r?.note || "").trim(),
      }),
    })
      .then((x) => x.json())
      .catch(() => null);

    if (saveRes?.success && saveRes?.data) {
      existingRules.push(saveRes.data);
      existingById.set(Number(saveRes.data.id), saveRes.data);
      created.push(saveRes.data);
    }
  }

  return jsonOk({
    created_count: created.length,
    updated_count: updated.length,
    skipped_count: skippedCount,
    items: created,
    updated_items: updated,
    model: llm.model,
  });
}


/**
 * POST /api/ai/check-learning-conflicts
 * Quét toàn bộ quy tắc active/pending để tìm các cặp mâu thuẫn trực tiếp
 * và đề xuất cách gộp (merge) hoặc giữ 1 trong 2.
 */
export async function handleCheckLearningConflicts(env) {
  const llm = await resolveLlm(env);
  if (!llm) {
    return jsonError("Chưa có tài khoản LLM khả dụng trong Cấu hình AI.", 400);
  }

  const allRes = await d1Fetch(env, "/api/ai-learnings")
    .then((r) => r.json())
    .catch(() => ({ data: [] }));
  const rules = (Array.isArray(allRes?.data) ? allRes.data : []).filter(
    (r) => r && r.status !== "rejected"
  );

  if (rules.length < 2) {
    return jsonOk({
      conflicts: [],
      scanned_count: rules.length,
      summary: "Cần ít nhất 2 quy tắc (đang áp dụng / chờ duyệt) để quét mâu thuẫn.",
      model: llm.model,
    });
  }

  const rulesById = new Map(rules.map((r) => [Number(r.id), r]));
  const listText = rules
    .map((r) => `#${r.id} [${r.scope} | ${r.status}] ${r.rule_text}`)
    .join("\n");

  const prompt = [
    `Kiểm tra danh sách ${rules.length} quy tắc AI Affiliate dưới đây và tìm các cặp quy tắc MÂU THUẪN TRỰC TIẾP với nhau (ví dụ: 1 rule yêu cầu viết thật ngắn, 1 rule yêu cầu liệt kê rất chi tiết; hoặc chỉ thị trái ngược nhau cùng phạm vi).`,
    `- Không báo mâu thuẫn nếu 2 rule chỉ thuộc lĩnh vực khác nhau và không xung đột.`,
    `- Chỉ trả về những cặp thật sự đá nhau hoặc trùng lặp gây rối cần gộp.`,
    ``,
    `DANH SÁCH QUY TẮC:`,
    listText,
    ``,
    `Chỉ trả về duy nhất 1 JSON object:`,
    `{`,
    `  "summary": "1 câu tóm tắt kết quả quét",`,
    `  "conflicts": [`,
    `    {`,
    `      "rule_ids": [1, 2],`,
    `      "severity": "high | medium",`,
    `      "reason": "Giải thích ngắn gọn vì sao mâu thuẫn",`,
    `      "suggestion": "merge | keep_first | keep_second",`,
    `      "merged_scope": "global | script | enrich",`,
    `      "merged_text": "Câu quy tắc gộp hài hòa nếu chọn merge"`,
    `    }`,
    `  ]`,
    `}`,
  ].join("\n");

  const res = await fetch(`${llm.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${llm.apiKey}`,
      "Content-Type": "application/json",
      "X-Title": "AI Affiliate Rule Conflict Check",
    },
    body: JSON.stringify({
      model: llm.model,
      messages: [
        {
          role: "system",
          content: "Bạn là chuyên gia kiểm toán quy tắc AI. Chỉ phát hiện mâu thuẫn thật sự và trả về JSON hợp lệ.",
        },
        { role: "user", content: prompt },
      ],
      max_tokens: 1000,
      response_format: { type: "json_object" },
    }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    return jsonError(`Lỗi LLM (${res.status}): ${payload?.error?.message || "Không rõ"}`, 502);
  }

  const rawText = String(payload?.choices?.[0]?.message?.content || "").trim();
  const parsed = extractJsonObject(rawText) || {};
  const rawConflicts = Array.isArray(parsed?.conflicts) ? parsed.conflicts : [];

  const conflicts = [];
  for (const c of rawConflicts) {
    const ids = (Array.isArray(c?.rule_ids) ? c.rule_ids : [])
      .map((x) => Number(x))
      .filter((id) => rulesById.has(id));
    if (ids.length < 2 || ids[0] === ids[1]) continue;
    const a = rulesById.get(ids[0]);
    const b = rulesById.get(ids[1]);
    conflicts.push({
      rule_ids: [a.id, b.id],
      rules: [
        { id: a.id, scope: a.scope, status: a.status, rule_text: a.rule_text },
        { id: b.id, scope: b.scope, status: b.status, rule_text: b.rule_text },
      ],
      severity: String(c?.severity || "medium").toLowerCase() === "high" ? "high" : "medium",
      reason: String(c?.reason || "").trim(),
      suggestion: ["merge", "keep_first", "keep_second"].includes(c?.suggestion) ? c.suggestion : "merge",
      merged_scope: ["global", "script", "enrich"].includes(c?.merged_scope) ? c.merged_scope : a.scope,
      merged_text: String(c?.merged_text || "").trim(),
    });
  }

  return jsonOk({
    conflicts,
    scanned_count: rules.length,
    summary:
      String(parsed?.summary || "").trim() ||
      (conflicts.length > 0
        ? `Phát hiện ${conflicts.length} cặp quy tắc có mâu thuẫn cần xử lý.`
        : "Không phát hiện mâu thuẫn giữa các quy tắc hiện tại."),
    model: llm.model,
  });
}
