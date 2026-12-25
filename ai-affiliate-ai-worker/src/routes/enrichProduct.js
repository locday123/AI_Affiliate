import {
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_MODEL,
} from "../config.js";
import { jsonError, jsonOk } from "../lib/response.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadManagedLlmAccounts } from "../lib/llmAccounts.js";
import { loadManagedTavilyAccounts } from "../lib/tavilyAccounts.js";

const TAVILY_SEARCH_URL = "https://api.tavily.com/search";
const TAVILY_EXTRACT_URL = "https://api.tavily.com/extract";

const BAD_IMAGE_PATTERNS = [
  /\.svg(\?|$)/i,
  /\.ico(\?|$)/i,
  /favicon/i,
  /sprite/i,
  /logo/i,
  /badge/i,
  /icon[-_]/i,
  /\/icons?\//i,
  /pixel/i,
  /tracking/i,
  /spacer/i,
  /blank\./i,
  /placeholder/i,
  /loading/i,
  /avatar/i,
  /1x1/i,
  /^data:/i,
];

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

function cleanImageUrls(rawUrls, limit = 12) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(rawUrls) ? rawUrls : []) {
    const url = String(raw || "").trim();
    if (!url || !/^https?:\/\//i.test(url)) continue;
    if (BAD_IMAGE_PATTERNS.some((re) => re.test(url))) continue;
    const key = url.split("#")[0];
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(url);
    if (out.length >= limit) break;
  }
  return out;
}

function toSafeInt(val) {
  if (typeof val === "number" && Number.isFinite(val)) return Math.max(0, Math.round(val));
  const digits = String(val || "").replace(/[^\d]/g, "");
  if (!digits) return 0;
  const n = Number(digits);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
}

function toSafeFloat(val, max = 5) {
  const n = Number(String(val ?? "").replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Number(Math.min(max, n).toFixed(1));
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

  const anyAcc = llmPool.find((a) => a && a.api_key && a.base_url);
  if (anyAcc) {
    return {
      apiKey: anyAcc.api_key,
      baseUrl: String(anyAcc.base_url).trim().replace(/\/+$/, ""),
      model: String(anyAcc.default_model || aiConfig?.default_model || DEFAULT_OPENROUTER_MODEL).trim(),
    };
  }

  const fallbackKey = String(aiConfig?.openrouter_api_key || env?.OPENROUTER_API_KEY || "").trim();
  if (fallbackKey) {
    const baseUrl = String(aiConfig?.base_url || DEFAULT_OPENROUTER_BASE_URL).trim().replace(/\/+$/, "");
    return {
      apiKey: fallbackKey,
      baseUrl,
      model: String(aiConfig?.default_model || env?.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL).trim(),
    };
  }

  return null;
}

async function getTavilyAccountPool(env) {
  const { accounts, error } = await loadManagedTavilyAccounts(env);
  if (accounts.length > 0) return { accounts, error: null };

  const fallbackKey = String(env?.TAVILY_API_KEY || "").trim();
  if (fallbackKey) {
    return {
      accounts: [{ id: 0, label: "ENV TAVILY_API_KEY", search_depth: "basic", api_key: fallbackKey }],
      error: null,
    };
  }

  return {
    accounts: [],
    error: error || "Chưa có tài khoản Tavily nào đang bật trong Cấu hình AI → Tavily (Đa TK).",
  };
}

async function callTavilySearch(query, acc) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(TAVILY_SEARCH_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${acc.api_key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query,
        search_depth: acc.search_depth === "advanced" ? "advanced" : "basic",
        max_results: 5,
        include_answer: false,
        include_images: true,
        topic: "general",
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = payload?.detail?.error || payload?.error || `HTTP ${res.status}`;
      return { ok: false, status: res.status, error: String(msg) };
    }
    return { ok: true, payload };
  } catch (err) {
    const msg =
      err?.name === "AbortError"
        ? "Tavily Search timeout (15s)"
        : String(err?.message || err).slice(0, 160);
    return { ok: false, status: 502, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

async function callTavilyExtract(urls, acc) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(TAVILY_EXTRACT_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${acc.api_key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        urls,
        extract_depth: "basic",
        include_images: true,
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = payload?.detail?.error || payload?.error || `HTTP ${res.status}`;
      return { ok: false, status: res.status, error: String(msg) };
    }
    return { ok: true, payload };
  } catch (err) {
    const msg =
      err?.name === "AbortError"
        ? "Tavily Extract timeout (20s)"
        : String(err?.message || err).slice(0, 160);
    return { ok: false, status: 502, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

function buildEnrichPrompt(title, query, contextText, topUrls) {
  return [
    `Tôi vừa thêm sản phẩm mới: "${title}".`,
    `Từ kết quả tìm kiếm Tavily với từ khóa "${query}" và nội dung trích xuất (Tavily Extract) từ 3 website đầu tiên dưới đây, hãy tổng hợp thông tin chính xác bằng tiếng Việt để tự động điền vào bảng sản phẩm.`,
    ``,
    `Các URL đã trích xuất:`,
    topUrls.map((u, i) => `${i + 1}. ${u}`).join("\n"),
    ``,
    `--- DỮ LIỆU TỪ TAVILY ---`,
    contextText || "(Không có nội dung chi tiết)",
    `--- HẾT ---`,
    ``,
    `Yêu cầu:`,
    `- Chỉ trả về duy nhất 1 JSON object hợp lệ (không thêm văn bản ngoài JSON).`,
    `- Không bịa số liệu nếu không có trong dữ liệu: nếu không thấy thì để chuỗi rỗng "" hoặc 0.`,
    `- "price" và "original_price" là số nguyên VNĐ (ví dụ 28990000).`,
    `- "description" viết gọn gàng, thực tế, dễ đọc (khoảng 3-6 dòng): nêu tóm tắt điểm nổi bật, thông số chính, mức giá tham khảo tại VN và lưu ý nếu có.`,
    ``,
    `Cấu trúc JSON:`,
    `{`,
    `  "shop_name": "Tên cửa hàng/hãng/website chính (ví dụ: CellphoneS, TGDĐ, Shopee...)",`,
    `  "category": "Danh mục sản phẩm ngắn gọn (ví dụ: Điện thoại, Gia dụng, Làm đẹp...)",`,
    `  "price": 0,`,
    `  "original_price": 0,`,
    `  "rating": 0,`,
    `  "review_count": 0,`,
    `  "source_url": "URL phù hợp nhất trong 3 URL trên",`,
    `  "description": "Mô tả chi tiết & thông số chính sản phẩm"`,
    `}`,
  ].join("\n");
}

/**
 * Luồng tự động khi thêm sản phẩm mới:
 * 1) Tavily Search: "Mua [Tên sản phẩm] tại Việt Nam" -> lấy 3 URL đầu tiên
 * 2) Tavily Extract: đọc nội dung & ảnh của 3 URL đó
 * 3) LLM (từ pool llm_accounts / ai_config): bóc tách JSON vào đúng các cột bảng products
 */
export async function handleEnrichProduct(env, body = {}) {
  const title = String(body?.title || body?.product || "").trim();
  if (!title) {
    return jsonError("Thiếu tên sản phẩm (title).", 400);
  }

  const { accounts: tavilyPool, error: poolErr } = await getTavilyAccountPool(env);
  if (!tavilyPool.length) {
    return jsonError(poolErr, 400);
  }

  const searchQuery = `Mua ${title} tại Việt Nam`;

  // Bước 1: Tavily Search (có failover đa tài khoản theo priority)
  let searchRes = null;
  let usedAcc = null;
  const searchErrors = [];

  for (const acc of tavilyPool) {
    const r = await callTavilySearch(searchQuery, acc);
    if (r.ok) {
      searchRes = r.payload;
      usedAcc = acc;
      break;
    }
    searchErrors.push(`${acc.label}: ${r.error}`);
  }

  if (!searchRes || !usedAcc) {
    return jsonError(
      `Tất cả tài khoản Tavily Search đều lỗi: ${searchErrors.join(" | ").slice(0, 260)}`,
      502
    );
  }

  const rawResults = Array.isArray(searchRes?.results) ? searchRes.results : [];
  const topSources = [];
  const seenUrls = new Set();
  const searchSnippets = [];

  for (const item of rawResults) {
    const url = String(item?.url || "").trim();
    if (!url || !/^https?:\/\//i.test(url) || seenUrls.has(url)) continue;
    seenUrls.add(url);
    const sTitle = String(item?.title || url).trim();
    const sContent = String(item?.content || "").replace(/\s+/g, " ").trim().slice(0, 800);
    if (topSources.length < 3) {
      topSources.push({ title: sTitle, url });
    }
    searchSnippets.push(`Nguồn: ${sTitle}\nURL: ${url}\nTóm tắt: ${sContent}`);
  }

  const topUrls = topSources.map((s) => s.url);
  const searchImages = Array.isArray(searchRes?.images) ? searchRes.images : [];

  // Bước 2: Tavily Extract 3 URL đầu tiên (dùng lại TK vừa thành công, lỗi thì thử TK khác)
  let extractPayload = null;
  let extractOk = false;
  const extractImages = [];
  const extractChunks = [];

  if (topUrls.length > 0) {
    const orderedPool = [usedAcc, ...tavilyPool.filter((a) => a.id !== usedAcc.id)];
    for (const acc of orderedPool) {
      const ex = await callTavilyExtract(topUrls, acc);
      if (ex.ok) {
        extractPayload = ex.payload;
        extractOk = true;
        break;
      }
    }

    if (extractOk && Array.isArray(extractPayload?.results)) {
      for (const item of extractPayload.results) {
        const u = String(item?.url || "").trim();
        const raw = String(item?.raw_content || "").replace(/\s+/g, " ").trim().slice(0, 3800);
        if (raw) {
          extractChunks.push(`[URL: ${u}]\n${raw}`);
        }
        if (Array.isArray(item?.images)) {
          extractImages.push(...item.images);
        }
      }
    }
  }

  const combinedImages = cleanImageUrls([...extractImages, ...searchImages], 12);
  const contextText = (extractChunks.length > 0 ? extractChunks : searchSnippets)
    .join("\n\n")
    .slice(0, 12000);

  // Bước 3: Dùng LLM sẵn có để parse JSON vào các cột bảng products
  const llmAcc = await resolveOpenRouterAccount(env);
  let parsed = {};
  let llmModel = "";

  if (llmAcc && contextText) {
    llmModel = llmAcc.model;
    const headers = {
      Authorization: `Bearer ${llmAcc.apiKey}`,
      "Content-Type": "application/json",
      "X-Title": env?.OPENROUTER_APP_NAME || "AI Affiliate Product Enrich",
    };
    if (env?.OPENROUTER_SITE_URL) {
      headers["HTTP-Referer"] = String(env.OPENROUTER_SITE_URL).trim();
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const res = await fetch(`${llmAcc.baseUrl}/chat/completions`, {
        method: "POST",
        signal: controller.signal,
        headers,
        body: JSON.stringify({
          model: llmAcc.model,
          messages: [
            {
              role: "system",
              content:
                "Bạn là trợ lý trích xuất dữ liệu sản phẩm thương mại điện tử tại Việt Nam. Chỉ trả về đúng 1 JSON object hợp lệ dựa trên dữ liệu đã trích xuất.",
            },
            {
              role: "user",
              content: buildEnrichPrompt(title, searchQuery, contextText, topUrls),
            },
          ],
          max_tokens: 900,
          response_format: { type: "json_object" },
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (res.ok) {
        const rawText = String(payload?.choices?.[0]?.message?.content || "").trim();
        parsed = extractJsonObject(rawText) || {};
      }
    } catch {
      // Nếu LLM lỗi vẫn trả về ảnh và URL nguồn cho người dùng
      parsed = {};
    } finally {
      clearTimeout(timer);
    }
  }

  const fields = {
    shop_name: String(parsed?.shop_name || "").trim(),
    category: String(parsed?.category || "").trim(),
    price: toSafeInt(parsed?.price),
    original_price: toSafeInt(parsed?.original_price),
    rating: toSafeFloat(parsed?.rating, 5),
    review_count: toSafeInt(parsed?.review_count),
    source_url: String(parsed?.source_url || topUrls[0] || "").trim(),
    description: String(parsed?.description || "").trim(),
  };

  return jsonOk({
    query: searchQuery,
    fields,
    images: combinedImages,
    sources: topSources,
    extract_ok: extractOk,
    tavily_account: { id: usedAcc.id, label: usedAcc.label },
    model: llmModel,
  });
}
