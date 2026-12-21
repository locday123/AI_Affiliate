import {
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_MODEL,
} from "../config.js";
import { jsonOk, jsonError } from "../lib/response.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadManagedLlmAccounts } from "../lib/llmAccounts.js";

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

function buildPromptText(productInput) {
  return [
    `Tra cứu chính xác ngày ra mắt/mở bán chính thức của sản phẩm công nghệ: "${productInput}".`,
    `Ưu tiên ngày mở bán chính hãng tại Việt Nam (nếu có) và ngày công bố quốc tế.`,
    `Chỉ trả về duy nhất 1 JSON object hợp lệ (không thêm văn bản ngoài JSON) với đúng 5 trường:`,
    `{`,
    `  "product": "Tên dòng sản phẩm chuẩn (bỏ dung lượng/màu/trạng thái cũ)",`,
    `  "release_date": "DD/MM/YYYY hoặc MM/YYYY hoặc Chưa rõ",`,
    `  "announced_date": "Ngày công bố nếu khác ngày mở bán, hoặc chuỗi rỗng",`,
    `  "note": "Ghi chú ngắn gọn 1 câu bằng tiếng Việt (thị trường VN / quốc tế / ước tính)",`,
    `  "confidence": "high | medium | low"`,
    `}`,
  ].join("\n");
}

function normalizeResult(parsed, productInput, extra = {}) {
  const safe = parsed && typeof parsed === "object" ? parsed : {};
  const confRaw = String(safe.confidence || "").trim().toLowerCase();
  const confidence = confRaw === "high" || confRaw === "low" ? confRaw : "medium";
  return {
    product: String(safe.product || productInput).trim(),
    release_date: String(safe.release_date || "Chưa rõ").trim(),
    announced_date: String(safe.announced_date || "").trim(),
    note: String(safe.note || "").trim(),
    confidence,
    grounded: Boolean(extra.grounded),
    sources: Array.isArray(extra.sources) ? extra.sources : [],
    provider: extra.provider || "",
    model: extra.model || "",
  };
}

async function resolveOpenRouterAccount(env) {
  const [aiConfig, { accounts: llmPool }] = await Promise.all([
    loadAiConfig(env),
    loadManagedLlmAccounts(env),
  ]);

  const orAcc = llmPool.find((a) => String(a.provider || "openrouter").toLowerCase() === "openrouter");
  if (orAcc && orAcc.api_key) {
    return {
      apiKey: orAcc.api_key,
      baseUrl: String(orAcc.base_url || DEFAULT_OPENROUTER_BASE_URL).trim().replace(/\/+$/, ""),
      model: String(orAcc.default_model || aiConfig?.default_model || DEFAULT_OPENROUTER_MODEL).trim(),
      label: orAcc.label || "OpenRouter (LLM)",
    };
  }

  const fallbackKey = String(aiConfig?.openrouter_api_key || env?.OPENROUTER_API_KEY || "").trim();
  if (fallbackKey) {
    const baseUrl = String(aiConfig?.base_url || "").includes("openrouter.ai")
      ? String(aiConfig.base_url).trim().replace(/\/+$/, "")
      : DEFAULT_OPENROUTER_BASE_URL;
    return {
      apiKey: fallbackKey,
      baseUrl,
      model: String(aiConfig?.default_model || env?.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL).trim(),
      label: "OpenRouter (ai_config)",
    };
  }

  return null;
}

async function callOpenRouterReleaseDate(env, acc, promptText, withWebPlugin) {
  const headers = {
    Authorization: `Bearer ${acc.apiKey}`,
    "Content-Type": "application/json",
    "X-Title": env?.OPENROUTER_APP_NAME || "CPS Release Date Lookup",
  };
  if (env?.OPENROUTER_SITE_URL) {
    headers["HTTP-Referer"] = String(env.OPENROUTER_SITE_URL).trim();
  }

  const body = {
    model: acc.model,
    messages: [
      {
        role: "system",
        content: "Bạn là trợ lý tra cứu ngày ra mắt sản phẩm công nghệ. Chỉ trả về đúng 1 JSON object hợp lệ.",
      },
      { role: "user", content: promptText },
    ],
    max_tokens: 700,
    response_format: { type: "json_object" },
  };

  if (withWebPlugin) {
    body.plugins = [{ id: "web", engine: "parallel", mode: "basic", max_results: 5 }];
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(`${acc.baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers,
      body: JSON.stringify(body),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = payload?.error?.message || `HTTP ${res.status}`;
      return { ok: false, status: res.status, detail: `OpenRouter${withWebPlugin ? "+web" : ""} (${res.status}): ${msg}` };
    }

    const msgObj = payload?.choices?.[0]?.message || {};
    const rawText = String(msgObj?.content || "").trim();
    const parsed = extractJsonObject(rawText);

    const sources = [];
    const seen = new Set();
    const annotations = Array.isArray(msgObj?.annotations) ? msgObj.annotations : [];
    for (const ann of annotations) {
      const url = String(ann?.url_citation?.url || ann?.url || "").trim();
      const title = String(ann?.url_citation?.title || ann?.title || "").trim();
      if (!url || !/^https?:\/\//i.test(url) || seen.has(url)) continue;
      seen.add(url);
      sources.push({ title: title || url, url });
      if (sources.length >= 4) break;
    }

    return {
      ok: true,
      data: {
        parsed: parsed || { note: rawText.slice(0, 180) },
        sources,
        grounded: withWebPlugin || sources.length > 0,
        provider: withWebPlugin ? "openrouter-web" : "openrouter",
        model: acc.model,
      },
    };
  } catch (err) {
    return {
      ok: false,
      detail: err?.name === "AbortError" ? "OpenRouter timeout" : `OpenRouter error: ${String(err?.message || err).slice(0, 140)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Endpoint riêng cho CPS (KHÔNG đụng tới /api/ai/generate-script của AI Affiliate Studio):
 * 1) Gọi OpenRouter (key sẵn trong llm_accounts / ai_config) kèm riêng plugin web.
 * 2) Nếu OpenRouter plugin web lỗi (vd: 402 thiếu credit search) -> thử lại OpenRouter thường không plugin.
 */
export async function handleLookupReleaseDate(env, body = {}) {
  const productInput = String(body?.product || body?.title || body?.query || "").trim();
  if (!productInput) {
    return jsonError("Thiếu tên sản phẩm (product).", 400);
  }

  const promptText = buildPromptText(productInput);
  const errors = [];

  const orAcc = await resolveOpenRouterAccount(env);
  if (!orAcc) {
    return jsonError("Chưa có OPENROUTER_API_KEY trong ai_config / llm_accounts.", 400);
  }

  const useWeb = body?.web !== false;
  if (useWeb) {
    const orWebRes = await callOpenRouterReleaseDate(env, orAcc, promptText, true);
    if (orWebRes.ok) {
      return jsonOk(normalizeResult(orWebRes.data.parsed, productInput, orWebRes.data));
    }
    errors.push(orWebRes.detail);
  }

  const orPlainRes = await callOpenRouterReleaseDate(env, orAcc, promptText, false);
  if (orPlainRes.ok) {
    return jsonOk(normalizeResult(orPlainRes.data.parsed, productInput, orPlainRes.data));
  }
  errors.push(orPlainRes.detail);

  return jsonError(errors.join(" | ") || "Không tra cứu được ngày ra mắt.", 502);
}
