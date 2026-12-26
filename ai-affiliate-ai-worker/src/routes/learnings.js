import {
  DEFAULT_D1_API_BASE_URL,
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_MODEL,
} from "../config.js";
import { jsonError, jsonOk } from "../lib/response.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadManagedLlmAccounts } from "../lib/llmAccounts.js";
import { loadActiveLearnings, loadActivePromptByKey } from "../lib/aiLearnings.js";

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

function parseRuleId(raw) {
  if (raw == null) return 0;
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : 0;
  const m = String(raw).match(/\d+/);
  return m ? Number(m[0]) : 0;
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
    `2. NẾU ý mới bổ sung, mở rộng hoặc làm rõ hơn cho một quy tắc đã có → BẮT BUỘC trả về "action": "update", "target_id": <id>.`,
    `   QUY TẮC CỘNG DỒN (QUAN TRỌNG): KHÔNG ĐƯỢC ép thành 1 câu, KHÔNG ĐƯỢC xóa/cắt bớt bất kỳ ý, con số, điều kiện hay định dạng nào đã có trong quy tắc cũ. Chỉ THÊM gạch đầu dòng mới hoặc sửa đúng dòng bị mâu thuẫn.`,
    `3. CHỈ trả về "action": "create" khi quy tắc đó HOÀN TOÀN MỚI, không thể gộp vào bất kỳ quy tắc nào đã có.`,
    `4. Định dạng "rule_text" theo kiểu khối Prompt nhiều dòng (Living Prompt, tối đa ~8-12 ý gọn):`,
    `   ### Tiêu đề ngắn của nhóm`,
    `   - BẮT BUỘC: ...`,
    `   - ƯU TIÊN: ...`,
    `   - TRÁNH: ...`,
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
    `      "rule_text": "Khối prompt nhiều dòng dùng \\n (giữ nguyên mọi ý cũ nếu update)",`,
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
      max_tokens: 2000,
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
    const targetId = parseRuleId(r?.target_id);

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
function normScope(s) {
  const v = String(s || "global").trim().toLowerCase();
  if (v === "script" || v === "enrich" || v === "global") return v;
  return "global";
}

function scopesCanConflict(scopeA, scopeB) {
  const a = normScope(scopeA);
  const b = normScope(scopeB);
  // enrich (thu thập dữ liệu Tavily) và script (viết kịch bản) chạy ở 2 bước tách biệt, không bao giờ nạp cùng lúc
  return a === b || a === "global" || b === "global";
}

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

  // Nhóm theo scope để LLM hiểu rõ từng bước pipeline
  const grouped = {
    global: rules.filter((r) => normScope(r.scope) === "global"),
    enrich: rules.filter((r) => normScope(r.scope) === "enrich"),
    script: rules.filter((r) => normScope(r.scope) === "script"),
  };

  // Kiểm tra xem có ít nhất 1 cặp cùng phạm vi (hoặc với global) để so sánh không
  const hasComparablePair =
    grouped.global.length >= 2 ||
    grouped.enrich.length >= 2 ||
    grouped.script.length >= 2 ||
    (grouped.global.length >= 1 && (grouped.enrich.length >= 1 || grouped.script.length >= 1));

  if (!hasComparablePair) {
    return jsonOk({
      conflicts: [],
      scanned_count: rules.length,
      summary: "Không phát hiện mâu thuẫn (các quy tắc hiện nằm ở 2 bước tách biệt: Tavily Enrich và Kịch bản AI).",
      model: llm.model,
    });
  }

  const formatGroup = (items) =>
    items.length
      ? items.map((r) => `#${r.id} [${normScope(r.scope)} | ${r.status}] ${r.rule_text}`).join("\n")
      : "(Trống)";

  const rulesById = new Map(rules.map((r) => [Number(r.id), r]));

  const prompt = [
    `Kiểm tra ${rules.length} quy tắc AI Affiliate dưới đây (đã tách theo 3 phạm vi chạy riêng biệt) và tìm các cặp quy tắc MÂU THUẪN TRỰC TIẾP với nhau.`,
    ``,
    `QUY TẮC KIỂM TOÁN BẮT BUỘC:`,
    `1. Chỉ so sánh các cặp CÓ THỂ CHẠY CÙNG LÚC: (enrich ↔ enrich), (script ↔ script), (global ↔ global), (global ↔ enrich), (global ↔ script).`,
    `2. TUYỆT ĐỐI KHÔNG báo mâu thuẫn giữa [enrich] và [script]. Đây là 2 bước nối tiếp bổ trợ cho nhau:`,
    `   - [enrich] là bước Tavily thu thập & lưu thông số chi tiết sản phẩm vào database.`,
    `   - [script] là bước chọn lọc thông tin từ database để viết kịch bản video ngắn.`,
    `   → Thu thập đầy đủ dữ liệu ở bước enrich KHÔNG đá nhau với việc viết kịch bản ngắn gọn ở bước script.`,
    `3. Chỉ báo mâu thuẫn khi 2 quy tắc ĐƯA RA CHỈ THỊ TRÁI NGƯỢC NHAU trên CÙNG 1 đầu ra (ví dụ: cùng ở [script], 1 rule bắt dưới 100 từ còn 1 rule bắt tối thiểu 300 từ; hoặc 1 rule bắt giữ nguyên giá gốc còn 1 rule bắt ẩn giá).`,
    `4. Nếu không có mâu thuẫn thật sự, trả về "conflicts": [].`,
    ``,
    `[PHẠM VI: global — áp dụng chung cho mọi bước]`,
    formatGroup(grouped.global),
    ``,
    `[PHẠM VI: enrich — CHỈ chạy khi Tavily thu thập/bóc tách thông tin sản phẩm]`,
    formatGroup(grouped.enrich),
    ``,
    `[PHẠM VI: script — CHỈ chạy khi AI viết kịch bản/hook video]`,
    formatGroup(grouped.script),
    ``,
    `Chỉ trả về duy nhất 1 JSON object:`,
    `{`,
    `  "summary": "1 câu tóm tắt kết quả quét",`,
    `  "conflicts": [`,
    `    {`,
    `      "rule_ids": [1, 2],`,
    `      "severity": "high | medium",`,
    `      "reason": "Giải thích ngắn gọn vì sao 2 chỉ thị này trực tiếp trái ngược nhau trên cùng 1 bước",`,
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
          content:
            "Bạn là chuyên gia kiểm toán quy tắc AI. Hiểu rõ kiến trúc pipeline: [enrich] (thu thập dữ liệu) và [script] (viết kịch bản) là 2 bước tách biệt không xung đột. Chỉ báo mâu thuẫn thực sự và trả về JSON hợp lệ.",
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

  const seenPairs = new Set();
  const conflicts = [];
  let filteredCrossScopeCount = 0;

  for (const c of rawConflicts) {
    const ids = (Array.isArray(c?.rule_ids) ? c.rule_ids : [])
      .map((x) => Number(x))
      .filter((id) => rulesById.has(id));
    if (ids.length < 2 || ids[0] === ids[1]) continue;

    const a = rulesById.get(ids[0]);
    const b = rulesById.get(ids[1]);
    const pairKey = [a.id, b.id].sort((x, y) => x - y).join("-");
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);

    // Chốt chặn cứng: loại bỏ mọi cặp khác phạm vi không chạy chung (enrich ↔ script)
    if (!scopesCanConflict(a.scope, b.scope)) {
      filteredCrossScopeCount++;
      continue;
    }

    const sa = normScope(a.scope);
    const sb = normScope(b.scope);
    const defaultMergedScope = sa === sb ? sa : sa === "global" ? sb : sa;

    conflicts.push({
      rule_ids: [a.id, b.id],
      rules: [
        { id: a.id, scope: sa, status: a.status, rule_text: a.rule_text },
        { id: b.id, scope: sb, status: b.status, rule_text: b.rule_text },
      ],
      severity: String(c?.severity || "medium").toLowerCase() === "high" ? "high" : "medium",
      reason: String(c?.reason || "").trim(),
      suggestion: ["merge", "keep_first", "keep_second"].includes(c?.suggestion) ? c.suggestion : "merge",
      merged_scope: ["global", "script", "enrich"].includes(c?.merged_scope)
        ? c.merged_scope
        : defaultMergedScope,
      merged_text: String(c?.merged_text || "").trim(),
    });
  }

  let summary = String(parsed?.summary || "").trim();
  if (conflicts.length === 0) {
    summary =
      filteredCrossScopeCount > 0
        ? "Không phát hiện mâu thuẫn giữa các quy tắc cùng phạm vi (đã tự bỏ qua cảnh báo nhầm khác bước enrich ↔ script)."
        : "Không phát hiện mâu thuẫn giữa các quy tắc hiện tại.";
  } else if (filteredCrossScopeCount > 0) {
    summary = `Phát hiện ${conflicts.length} cặp quy tắc có mâu thuẫn cùng phạm vi.`;
  } else if (!summary) {
    summary = `Phát hiện ${conflicts.length} cặp quy tắc có mâu thuẫn cần xử lý.`;
  }

  return jsonOk({
    conflicts,
    scanned_count: rules.length,
    filtered_cross_scope_count: filteredCrossScopeCount,
    summary,
    model: llm.model,
  });
}


/**
 * POST /api/ai/compile-learnings-prompt
 * Biên dịch toàn bộ ai_learnings đang active của 1 scope (script | enrich) + global
 * hợp nhất vào system_prompt gốc trong bảng prompts (lưu thành version mới khi save=true).
 */
export async function handleCompileLearningsPrompt(env, body = {}) {
  const scope = normScope(body?.scope || "script") === "enrich" ? "enrich" : "script";
  const defaultKey = scope === "enrich" ? "product_enrich" : "script_hook_cta";
  const targetKey = String(body?.prompt_key || defaultKey).trim() || defaultKey;
  const save = Boolean(body?.save);
  const directCompiled = String(body?.compiled_system_prompt || "").trim();

  const [basePrompt, activeRules] = await Promise.all([
    loadActivePromptByKey(env, targetKey),
    loadActiveLearnings(env, { scope }),
  ]);

  // Chế độ lưu trực tiếp bản preview người dùng vừa chỉnh sửa (không tốn thêm LLM call)
  if (save && directCompiled) {
    const promptName =
      String(body?.name || "").trim() ||
      (basePrompt?.name
        ? `${basePrompt.name} (AI Compiled)`
        : scope === "enrich"
        ? "Bóc tách thông tin sản phẩm (AI Compiled)"
        : "Kịch bản AI (AI Compiled)");

    const savePayload = {
      prompt_key: targetKey,
      name: promptName,
      model_name: String(body?.model_name || basePrompt?.model_name || DEFAULT_OPENROUTER_MODEL).trim(),
      version: Number(basePrompt?.version || 0) + 1,
      system_prompt: directCompiled,
      user_template: String(body?.user_template ?? basePrompt?.user_template ?? ""),
      is_active: 1,
    };

    const saveRes = await d1Fetch(env, "/api/prompts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(savePayload),
    })
      .then((r) => r.json())
      .catch(() => null);

    if (!saveRes?.success) {
      return jsonError(saveRes?.error || "Không thể lưu phiên bản prompt mới vào D1.", 500);
    }

    return jsonOk({
      saved: true,
      prompt: saveRes.data || savePayload,
      scope,
      prompt_key: targetKey,
      base_version: Number(basePrompt?.version || 0),
      compiled_rules_count: activeRules.length,
    });
  }

  if (!activeRules.length) {
    return jsonError(
      `Chưa có quy tắc nào đang áp dụng (active) cho phạm vi "${scope}" (hoặc "global") để biên dịch.`,
      400
    );
  }

  const llm = await resolveLlm(env);
  if (!llm) {
    return jsonError("Chưa có tài khoản LLM khả dụng trong Cấu hình AI.", 400);
  }

  const rulesBlock = activeRules
    .map((r, i) => `### Quy tắc #${r.id} [${normScope(r.scope)}]\n${String(r.rule_text || "").trim()}`)
    .join("\n\n");

  const baseSystem = String(basePrompt?.system_prompt || "").trim();

  const compilePrompt = [
    `Hãy BIÊN DỊCH (compile) System Prompt gốc và toàn bộ các khối Quy tắc tự học (active) dưới đây thành MỘT System Prompt hoàn chỉnh, rõ ràng, có cấu trúc Markdown chuyên nghiệp.`,
    ``,
    `YÊU CẦU BẮT BUỘC:`,
    `1. GIỮ NGUYÊN 100% mục tiêu, định dạng đầu ra (JSON keys nếu có), ràng buộc kỹ thuật và mọi quy tắc quan trọng trong System Prompt gốc.`,
    `2. TÍCH HỢP ĐẦY ĐỦ 100% ý, con số, điều kiện, định dạng và mục BẮT BUỘC / ƯU TIÊN / TRÁNH từ các Quy tắc tự học — KHÔNG ĐƯỢC cắt bỏ hay làm mờ chi tiết.`,
    `3. Gộp các ý trùng lặp một cách mạch lạc dưới các đề mục rõ ràng (Vai trò, Cấu trúc & Định dạng, Ràng buộc bắt buộc, Ưu tiên, Tránh).`,
    `4. Không bịa thêm quy tắc mới ngoài dữ liệu được cung cấp.`,
    ``,
    `SYSTEM PROMPT GỐC (${targetKey} v${Number(basePrompt?.version || 0)}):`,
    baseSystem || "(Chưa có prompt gốc — hãy tổng hợp trực tiếp từ các quy tắc tự học bên dưới)",
    ``,
    `CÁC QUY TẮC TỰ HỌC ĐANG ÁP DỤNG (${activeRules.length}):`,
    rulesBlock,
    ``,
    `Chỉ trả về duy nhất 1 JSON object:`,
    `{`,
    `  "compiled_system_prompt": "Toàn bộ nội dung System Prompt hoàn chỉnh dạng Markdown (dùng \\n để xuống dòng)",`,
    `  "summary": "1 câu ngắn tóm tắt đã gộp những gì"`,
    `}`,
  ].join("\n");

  const res = await fetch(`${llm.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${llm.apiKey}`,
      "Content-Type": "application/json",
      "X-Title": "AI Affiliate Compile Learnings Prompt",
    },
    body: JSON.stringify({
      model: llm.model,
      messages: [
        {
          role: "system",
          content:
            "Bạn là kỹ sư Prompt chuyên nghiệp. Nhiệm vụ là biên dịch System Prompt gốc và các quy tắc tự học thành 1 System Prompt hoàn chỉnh, giữ nguyên mọi chi tiết. Chỉ trả về JSON hợp lệ.",
        },
        { role: "user", content: compilePrompt },
      ],
      max_tokens: 2400,
      response_format: { type: "json_object" },
    }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    return jsonError(`Lỗi LLM (${res.status}): ${payload?.error?.message || "Không rõ"}`, 502);
  }

  const rawText = String(payload?.choices?.[0]?.message?.content || "").trim();
  const parsed = extractJsonObject(rawText) || {};
  const compiled = String(parsed?.compiled_system_prompt || "").trim();
  if (!compiled) {
    return jsonError("LLM không trả về nội dung prompt đã biên dịch.", 502);
  }

  return jsonOk({
    saved: false,
    scope,
    prompt_key: targetKey,
    base_name: basePrompt?.name || "",
    base_version: Number(basePrompt?.version || 0),
    base_model_name: basePrompt?.model_name || llm.model,
    base_user_template: basePrompt?.user_template || "",
    compiled_rules_count: activeRules.length,
    compiled_rule_ids: activeRules.map((r) => r.id),
    compiled_system_prompt: compiled,
    summary: String(parsed?.summary || "").trim(),
    model: llm.model,
  });
}


const APP_MAP = [
  {
    scope: "enrich",
    label: "Tavily Enrich",
    prompt_key: "product_enrich",
    file: "ai-affiliate-ai-worker/src/routes/enrichProduct.js",
    purpose: "Tìm kiếm Tavily Search, trích xuất nội dung web (Tavily Extract), lấy ảnh raw và bóc tách JSON thông tin sản phẩm (price, original_price, shop_name, category, rating, review_count, description, source_url).",
    keywords: "tavily, search, extract, url, nguồn, bóc tách, thông số, giá gốc, review_count, mô tả sản phẩm, ảnh raw, trang bán hàng, bài báo",
  },
  {
    scope: "script",
    label: "Kịch bản AI",
    prompt_key: "script_hook_cta",
    file: "ai-affiliate-ai-worker/src/routes/script.js",
    purpose: "Viết kịch bản video ngắn TikTok/Shopee Video gồm title_caption, hook_text, script_body, cta_text, hashtags_used và ghi chú cảnh quay.",
    keywords: "hook, body, cta, kịch bản, caption, hashtag, lời thoại, cảnh quay, số từ, độ dài video, 30s, 60s, bán hàng, chuyển đổi",
  },
  {
    scope: "voice",
    label: "Giọng nói / TTS",
    prompt_key: "(chưa có prompt riêng — ghi nhớ để áp dụng khi tạo thoại)",
    file: "ai-affiliate-ai-worker/src/routes/voice.js",
    purpose: "Chuyển văn bản thành giọng đọc ElevenLabs (cách phát âm, ngắt nghỉ, tốc độ đọc, đọc từ viết tắt/giá tiền).",
    keywords: "tts, elevenlabs, giọng đọc, phát âm, ngắt nghỉ, tốc độ đọc, âm thanh, voice",
  },
  {
    scope: "image",
    label: "AI Image",
    prompt_key: "(chưa có prompt riêng — ghi nhớ để áp dụng khi tạo ảnh)",
    file: "ai-affiliate-ai-worker/src/routes/image.js",
    purpose: "Tạo ảnh bìa / ảnh cảnh quay AI (Flux / Cloudflare Workers AI): bố cục, ánh sáng, phong cách, tỉ lệ ảnh.",
    keywords: "ảnh bìa, flux, tạo ảnh, bố cục ảnh, ánh sáng, tỉ lệ ảnh, prompt ảnh",
  },
  {
    scope: "global",
    label: "Chung (Global)",
    prompt_key: "Áp dụng chung",
    file: "Tất cả module có nạp ai_learnings",
    purpose: "Quy tắc dùng chung cho từ 2 module trở lên (ví dụ: giọng văn thương hiệu, định dạng tiền VNĐ). KHÔNG dùng nếu quy tắc chỉ thuộc 1 module cụ thể.",
    keywords: "chung, toàn hệ thống, tất cả module, thương hiệu",
  },
];

function normCoachScope(s) {
  const v = String(s || "global").trim().toLowerCase();
  if (["enrich", "script", "voice", "image", "global"].includes(v)) return v;
  return "global";
}

/**
 * POST /api/ai/chat-learning-coach
 * Chat trợ lý quy tắc đa lượt:
 * - Nạp APP_MAP + toàn bộ ai_learnings hiện có + prompt gốc (product_enrich, script_hook_cta)
 * - Trả về 1 trong 3 mode:
 *   - "clarify": mơ hồ → hỏi lại 1 câu ngắn kèm nút chọn module
 *   - "proposal": đủ rõ → đề xuất thẻ xác nhận create/update/reject (Living Prompt nhiều dòng)
 *   - "answer": trả lời câu hỏi tra cứu bình thường
 */
export async function handleChatLearningCoach(env, body = {}) {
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
    return jsonError("Vui lòng nhập nội dung tin nhắn.", 400);
  }

  const [allLearningsRes, enrichPrompt, scriptPrompt] = await Promise.all([
    d1Fetch(env, "/api/ai-learnings").then((r) => r.json()).catch(() => ({ data: [] })),
    loadActivePromptByKey(env, "product_enrich"),
    loadActivePromptByKey(env, "script_hook_cta"),
  ]);

  const rules = (Array.isArray(allLearningsRes?.data) ? allLearningsRes.data : []).filter(
    (r) => r && r.status !== "rejected"
  );

  const appMapText = APP_MAP.map(
    (m) =>
      `- [${m.scope}] ${m.label} | prompt_key: ${m.prompt_key} | file: ${m.file}\n  Nhiệm vụ: ${m.purpose}\n  Từ khóa nhận diện: ${m.keywords}`
  ).join("\n");

  const rulesText = rules.length
    ? rules
        .map(
          (r) =>
            `#${r.id} [${normCoachScope(r.scope)} | ${r.status} | cập nhật ${Number(r.update_count || 0)} lần]:\n${String(r.rule_text || "").trim()}`
        )
        .join("\n\n")
    : "(Chưa có quy tắc nào trong D1)";

  const promptsSummary = [
    enrichPrompt
      ? `- product_enrich (v${enrichPrompt.version || 1}): ${String(enrichPrompt.system_prompt || "").slice(0, 260).replace(/\n/g, " ")}`
      : "- product_enrich: (chưa tìm thấy)",
    scriptPrompt
      ? `- script_hook_cta (v${scriptPrompt.version || 1}): ${String(scriptPrompt.system_prompt || "").slice(0, 260).replace(/\n/g, " ")}`
      : "- script_hook_cta: (chưa tìm thấy)",
  ].join("\n");

  const systemPrompt = [
    `Bạn là Trợ lý Quản lý Quy tắc (Rule Coach) cho hệ thống AI Affiliate Studio.`,
    `Phong cách: trả lời tiếng Việt ngắn gọn, tự nhiên, chính xác như một kỹ sư hiểu rõ từng file trong hệ thống.`,
    ``,
    `BẢN ĐỒ MODULE THẬT CỦA APP (APP_MAP):`,
    appMapText,
    ``,
    `PROMPT GỐC ĐANG ACTIVE:`,
    promptsSummary,
    ``,
    `TOÀN BỘ QUY TẮC HIỆN CÓ TRONG D1 (${rules.length}):`,
    rulesText.slice(0, 9000),
    ``,
    `QUY TẮC XỬ LÝ BẮT BUỘC:`,
    `1. Nếu người dùng chỉ hỏi tra cứu/giải thích (VD: "đang có quy tắc nào cho Tavily?", "khác nhau giữa #14 và #24 là gì?") → trả về "mode": "answer".`,
    `2. Nếu yêu cầu tạo/sửa quy tắc MƠ HỒ về module (VD: "ngắn gọn hơn đi", "đừng lan man", "thêm thông số đi" mà không rõ đang nói Tavily hay Kịch bản hay TTS) → trả về "mode": "clarify", hỏi lại ĐÚNG 1 câu ngắn và cung cấp 2-4 "options" để bấm chọn nhanh.`,
    `3. Nếu đã RÕ module (từ ngữ nghĩa, từ khóa, #id được nhắc, hoặc câu trả lời làm rõ ở lượt trước) → trả về "mode": "proposal":`,
    `   - Ưu tiên "action": "update" với "target_id" là #id cũ phù hợp nhất thay vì tạo mới trùng lặp.`,
    `   - Khi "update", TUYỆT ĐỐI KHÔNG xóa/cắt bớt ý cũ, con số hay điều kiện đã có. Chỉ thêm gạch đầu dòng mới hoặc sửa đúng ý người dùng yêu cầu.`,
    `   - Định dạng "rule_text" theo kiểu Living Prompt nhiều dòng:`,
    `     ### Tiêu đề ngắn`,
    `     - BẮT BUỘC: ...`,
    `     - ƯU TIÊN: ...`,
    `     - TRÁNH: ...`,
    `   - CẤM gán "global" khi quy tắc rõ ràng chỉ phục vụ 1 module cụ thể.`,
    `4. Chỉ trả về DUY NHẤT 1 JSON object hợp lệ theo cấu trúc:`,
    `{`,
    `  "mode": "answer | clarify | proposal",`,
    `  "reply": "Câu trả lời tiếng Việt ngắn gọn, rõ ràng",`,
    `  "options": [`,
    `    { "label": "Kịch bản AI", "scope": "script", "message": "Áp dụng cho Kịch bản AI (script)" }`,
    `  ],`,
    `  "proposal": {`,
    `    "action": "create | update | reject",`,
    `    "target_id": null (số nguyên thuần, VD: 32 — KHÔNG thêm dấu #),`,
    `    "scope": "enrich | script | voice | image | global",`,
    `    "scope_reason": "Lý do chọn module này (1 câu ngắn)",`,
    `    "rule_text": "Khối Living Prompt nhiều dòng dùng \\n",`,
    `    "note": "Ghi chú ngắn gọn cho lịch sử cập nhật"`,
    `  }`,
    `}`,
    `(Nếu mode không phải "clarify" thì để "options": []; nếu mode không phải "proposal" thì để "proposal": null.)`,
  ].join("\n");

  const res = await fetch(`${llm.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${llm.apiKey}`,
      "Content-Type": "application/json",
      "X-Title": "AI Affiliate Rule Coach Chat",
    },
    body: JSON.stringify({
      model: llm.model,
      messages: [{ role: "system", content: systemPrompt }, ...history],
      max_tokens: 1800,
      response_format: { type: "json_object" },
    }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    return jsonError(`Lỗi LLM (${res.status}): ${payload?.error?.message || "Không rõ"}`, 502);
  }

  const rawText = String(payload?.choices?.[0]?.message?.content || "").trim();
  const parsed = extractJsonObject(rawText);
  if (!parsed) {
    return jsonOk({
      mode: "answer",
      reply: rawText || "Xin lỗi, tôi chưa hiểu rõ ý bạn. Bạn mô tả cụ thể hơn nhé.",
      options: [],
      proposal: null,
      model: llm.model,
    });
  }

  const mode = ["clarify", "proposal", "answer"].includes(parsed.mode) ? parsed.mode : "answer";
  const options =
    mode === "clarify" && Array.isArray(parsed.options)
      ? parsed.options
          .slice(0, 4)
          .map((o) => ({
            label: String(o?.label || "").trim(),
            scope: normCoachScope(o?.scope),
            message: String(o?.message || o?.label || "").trim(),
          }))
          .filter((o) => o.label)
      : [];

  const validRuleIds = new Set(rules.map((r) => Number(r.id)));
  const extractFallbackId = (text) => {
    const m = String(text || "").match(/#\s*(\d+)/);
    const id = m ? Number(m[1]) : 0;
    return id > 0 && validRuleIds.has(id) ? id : 0;
  };

  let proposal = null;
  if (mode === "proposal" && parsed.proposal && typeof parsed.proposal === "object") {
    const pr = parsed.proposal;
    const action = ["create", "update", "reject"].includes(pr.action) ? pr.action : "create";
    let targetId = parseRuleId(pr.target_id);
    if (action !== "create" && (!targetId || !validRuleIds.has(targetId))) {
      const lastUserText = [...history].reverse().find((m) => m.role === "user")?.content || "";
      targetId = extractFallbackId(parsed.reply) || extractFallbackId(lastUserText) || 0;
    }
    proposal = {
      action,
      target_id: action === "create" ? null : targetId || null,
      scope: normCoachScope(pr.scope),
      scope_reason: String(pr.scope_reason || "").trim(),
      rule_text: String(pr.rule_text || "").trim(),
      note: String(pr.note || "").trim(),
    };
  }

  return jsonOk({
    mode: mode === "proposal" && !proposal ? "answer" : mode,
    reply: String(parsed.reply || "").trim() || "Mình đã kiểm tra xong.",
    options,
    proposal,
    model: llm.model,
  });
}
