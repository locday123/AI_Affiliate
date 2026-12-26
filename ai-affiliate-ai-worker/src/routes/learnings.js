import {
  DEFAULT_D1_API_BASE_URL,
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_MODEL,
} from "../config.js";
import { jsonError, jsonOk } from "../lib/response.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadManagedLlmAccounts } from "../lib/llmAccounts.js";
import { loadActiveLearnings } from "../lib/aiLearnings.js";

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
 * Đọc các sản phẩm/kịch bản gần đây (hoặc dữ liệu body.context) + các rule đang active,
 * rút ra 1-3 quy tắc thực tế mới và tự lưu vào bảng ai_learnings (status = 'pending' chờ duyệt).
 */
export async function handleReflectLearnings(env, body = {}) {
  const llm = await resolveLlm(env);
  if (!llm) {
    return jsonError("Chưa có tài khoản LLM khả dụng trong Cấu hình AI.", 400);
  }

  const [productsRes, videosRes, existingActive] = await Promise.all([
    d1Fetch(env, "/api/products?limit=15").then((r) => r.json()).catch(() => ({ data: [] })),
    d1Fetch(env, "/api/videos?limit=20").then((r) => r.json()).catch(() => ({ data: [] })),
    loadActiveLearnings(env, { scope: "global" }),
  ]);

  const products = Array.isArray(productsRes?.data) ? productsRes.data : [];
  const videos = Array.isArray(videosRes?.data) ? videosRes.data : [];
  const customNote = String(body?.context || "").trim();

  const summaryLines = [
    customNote ? `Ghi chú người dùng:\n${customNote}` : "",
    products.length
      ? `Sản phẩm gần đây (${products.length}):\n` +
        products.slice(0, 10).map((p) => `- #${p.id} ${p.title} | giá: ${p.price || 0} | mô tả: ${String(p.description || "").slice(0, 120)}`).join("\n")
      : "",
    videos.length
      ? `Kịch bản gần đây (${videos.length}):\n` +
        videos.slice(0, 12).map((v) => `- [${v.status}] ${String(v.hook_text || v.title_caption || "").slice(0, 120)}`).join("\n")
      : "",
    existingActive.length
      ? `Quy tắc ĐÃ CÓ (không lặp lại):\n` + existingActive.map((r) => `- ${r.rule_text}`).join("\n")
      : "",
  ].filter(Boolean).join("\n\n");

  if (!summaryLines.trim()) {
    return jsonError("Chưa có đủ dữ liệu sản phẩm/kịch bản để AI rút kinh nghiệm.", 400);
  }

  const prompt = [
    `Phân tích dữ liệu thực tế từ hệ thống AI Affiliate dưới đây và đề xuất 1 đến 3 QUY TẮC NGẮN GỌN, CỤ THỂ, HÀNH ĐỘNG ĐƯỢC để AI làm tốt hơn ở các lần sau (không cần sửa code).`,
    `- "scope": chọn "enrich" (khi bóc tách thông tin sản phẩm từ Tavily), "script" (khi viết kịch bản/hook), hoặc "global" (áp dụng chung).`,
    `- Không lặp lại các quy tắc đã có.`,
    ``,
    summaryLines.slice(0, 10000),
    ``,
    `Chỉ trả về duy nhất 1 JSON object:`,
    `{`,
    `  "rules": [`,
    `    { "scope": "script | enrich | global", "rule_text": "1 câu ngắn gọn, cụ thể", "confidence": "high | medium | low", "note": "Lý do rút ra (ngắn)" }`,
    `  ]`,
    `}`,
  ].join("\n");

  const res = await fetch(`${llm.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${llm.apiKey}`,
      "Content-Type": "application/json",
      "X-Title": "AI Affiliate Self-Learning",
    },
    body: JSON.stringify({
      model: llm.model,
      messages: [
        { role: "system", content: "Bạn là chuyên gia tối ưu hệ thống AI Affiliate. Chỉ trả về JSON hợp lệ." },
        { role: "user", content: prompt },
      ],
      max_tokens: 700,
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
  for (const r of rules) {
    const ruleText = String(r?.rule_text || "").trim();
    if (!ruleText) continue;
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
    }).then((x) => x.json()).catch(() => null);
    if (saveRes?.success && saveRes?.data) created.push(saveRes.data);
  }

  return jsonOk({ created_count: created.length, items: created, model: llm.model });
}
