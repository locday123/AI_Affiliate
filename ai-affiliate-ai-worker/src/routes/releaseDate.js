import {
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_MODEL,
} from "../config.js";
import { jsonOk, jsonError } from "../lib/response.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadManagedLlmAccounts } from "../lib/llmAccounts.js";

const TAVILY_SEARCH_URL = "https://api.tavily.com/search";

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

function buildPromptText(productInput, snippetsText) {
  return [
    `Dựa vào kết quả tìm kiếm web mới nhất từ Tavily dưới đây, hãy xác định chính xác ngày ra mắt/mở bán chính thức của sản phẩm công nghệ: "${productInput}".`,
    `Ưu tiên ngày mở bán chính hãng tại Việt Nam (nếu có) và ngày công bố quốc tế.`,
    `Nếu kết quả chưa đủ thông tin chắc chắn, ghi "Chưa rõ" và đặt confidence = "low".`,
    ``,
    `--- KẾT QUẢ TÌM KIẾM TAVILY ---`,
    snippetsText || "(Không có kết quả tìm kiếm)",
    `--- HẾT ---`,
    ``,
    `Chỉ trả về duy nhất 1 JSON object hợp lệ (không thêm văn bản ngoài JSON) với đúng 5 trường:`,
    `{`,
    `  "product": "Tên dòng sản phẩm chuẩn (bỏ dung lượng/màu/trạng thái cũ)",`,
    `  "release_date": "DD/MM/YYYY hoặc MM/YYYY hoặc Chưa rõ",`,
    `  "announced_date": "Ngày công bố nếu khác ngày mở bán, hoặc chuỗi rỗng",`,
    `  "note": "Ghi chú ngắn gọn 1 câu bằng tiếng Việt (thị trường VN / quốc tế / nguồn)",`,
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
    provider: "tavily+openrouter",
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
    };
  }

  return null;
}

async function searchTavily(productInput, tavilyApiKey) {
  const query = `${productInput} ngày ra mắt mở bán chính hãng Việt Nam release date`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(TAVILY_SEARCH_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${tavilyApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query,
        search_depth: "basic",
        max_results: 5,
        include_answer: false,
        topic: "general",
      }),
    });

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = payload?.detail?.error || payload?.error || `HTTP ${res.status}`;
      return { ok: false, status: res.status, error: `Lỗi Tavily Search (${res.status}): ${msg}` };
    }

    const rawResults = Array.isArray(payload?.results) ? payload.results : [];
    const sources = [];
    const seen = new Set();
    const snippetLines = [];

    for (let i = 0; i < rawResults.length; i++) {
      const item = rawResults[i] || {};
      const url = String(item.url || "").trim();
      const title = String(item.title || url || `Nguồn ${i + 1}`).trim();
      const content = String(item.content || "").replace(/\s+/g, " ").trim().slice(0, 600);

      if (url && /^https?:\/\//i.test(url) && !seen.has(url) && sources.length < 4) {
        seen.add(url);
        sources.push({ title, url });
      }
      if (content || title) {
        snippetLines.push(`[${i + 1}] ${title}\nURL: ${url}\nNội dung: ${content}`);
      }
    }

    return {
      ok: true,
      sources,
      snippetsText: snippetLines.join("\n\n"),
      grounded: rawResults.length > 0,
    };
  } catch (err) {
    const msg = err?.name === "AbortError"
      ? "Tavily Search quá 15s chưa phản hồi (timeout)."
      : `Lỗi kết nối Tavily Search: ${String(err?.message || err).slice(0, 180)}`;
    return { ok: false, status: 502, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Endpoint riêng cho CPS — dùng Tavily Search (basic = 1 credit) để lấy dữ liệu web mới nhất,
 * sau đó gọi OpenRouter THUẦN (KHÔNG plugins id:web, KHÔNG :online) để bóc tách JSON 5 trường.
 * KHÔNG đụng tới /api/ai/generate-script của AI Affiliate Studio.
 */
export async function handleLookupReleaseDate(env, body = {}) {
  const productInput = String(body?.product || body?.title || body?.query || "").trim();
  if (!productInput) {
    return jsonError("Thiếu tên sản phẩm (product).", 400);
  }

  const tavilyApiKey = String(env?.TAVILY_API_KEY || "").trim();
  if (!tavilyApiKey) {
    return jsonError("Chưa cấu hình secret TAVILY_API_KEY trên Worker (npx wrangler secret put TAVILY_API_KEY).", 400);
  }

  const acc = await resolveOpenRouterAccount(env);
  if (!acc) {
    return jsonError("Chưa có OPENROUTER_API_KEY trong ai_config / llm_accounts.", 400);
  }

  // Bước 1: Tìm kiếm web mới nhất bằng Tavily (1 credit basic, không tốn phí OpenRouter web)
  const tavily = await searchTavily(productInput, tavilyApiKey);
  if (!tavily.ok) {
    return jsonError(tavily.error, tavily.status >= 400 ? tavily.status : 502);
  }

  // Bước 2: Dùng OpenRouter thuần (không bật plugins web) để trích xuất JSON
  const headers = {
    Authorization: `Bearer ${acc.apiKey}`,
    "Content-Type": "application/json",
    "X-Title": env?.OPENROUTER_APP_NAME || "CPS Release Date Lookup",
  };
  if (env?.OPENROUTER_SITE_URL) {
    headers["HTTP-Referer"] = String(env.OPENROUTER_SITE_URL).trim();
  }

  const requestBody = {
    model: acc.model,
    messages: [
      {
        role: "system",
        content: "Bạn là trợ lý tra cứu ngày ra mắt sản phẩm công nghệ. Chỉ trả về đúng 1 JSON object hợp lệ dựa trên dữ liệu tìm kiếm được cung cấp.",
      },
      { role: "user", content: buildPromptText(productInput, tavily.snippetsText) },
    ],
    max_tokens: 700,
    response_format: { type: "json_object" },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(`${acc.baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers,
      body: JSON.stringify(requestBody),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = payload?.error?.message || `HTTP ${res.status}`;
      return jsonError(`Lỗi OpenRouter (${res.status}): ${msg}`, res.status >= 400 ? res.status : 502);
    }

    const msgObj = payload?.choices?.[0]?.message || {};
    const rawText = String(msgObj?.content || "").trim();
    const parsed = extractJsonObject(rawText);

    return jsonOk(normalizeResult(parsed || { note: rawText.slice(0, 180) }, productInput, {
      sources: tavily.sources,
      grounded: tavily.grounded,
      model: acc.model,
    }));
  } catch (err) {
    const msg = err?.name === "AbortError"
      ? "OpenRouter quá 20s chưa phản hồi (timeout)."
      : `Lỗi kết nối OpenRouter: ${String(err?.message || err).slice(0, 180)}`;
    return jsonError(msg, 502);
  } finally {
    clearTimeout(timer);
  }
}
