import { fetchChatCompletion } from "../lib/llmClient.js";
import {
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_MODEL,
} from "../config.js";
import { jsonError, jsonOk } from "../lib/response.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadManagedLlmAccounts } from "../lib/llmAccounts.js";
import { loadManagedTavilyAccounts, loadTavilyConfig } from "../lib/tavilyAccounts.js";
import { formatLearningsBlock, loadActiveLearnings, loadActivePromptByKey } from "../lib/aiLearnings.js";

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

function parseDomainsArray(raw) {
  return String(raw || "")
    .split(/[\n,;]+/)
    .map((s) => s.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase())
    .filter(Boolean);
}

export function cleanImageUrls(rawUrls, limit = 12) {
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

export async function callTavilySearch(query, acc, cfg) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const depth =
      cfg.search_depth && cfg.search_depth !== "account"
        ? cfg.search_depth
        : acc.search_depth === "advanced"
        ? "advanced"
        : "basic";

    const payloadBody = {
      query,
      search_depth: depth,
      topic: cfg.topic || "general",
      max_results: Math.max(1, Math.min(20, Number(cfg.max_results || 5))),
      include_answer: Number(cfg.include_answer) === 1,
      include_images: false, // Chỉ lấy ảnh từ đúng Top URL ở bước Extract
    };
    if (cfg.time_range) payloadBody.time_range = cfg.time_range;
    const country = String(cfg.country || "").trim().toLowerCase();
    if (country && (payloadBody.topic === "general")) payloadBody.country = country;

    const includeDomains = parseDomainsArray(cfg.include_domains);
    const excludeDomains = parseDomainsArray(cfg.exclude_domains);
    if (includeDomains.length > 0) payloadBody.include_domains = includeDomains;
    if (excludeDomains.length > 0) payloadBody.exclude_domains = excludeDomains;

    const res = await fetch(TAVILY_SEARCH_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${acc.api_key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payloadBody),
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

export async function callTavilyExtract(urls, acc, cfg) {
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
        extract_depth: cfg.extract_depth === "advanced" ? "advanced" : "basic",
        include_images: Number(cfg.include_images) === 1,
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

function buildSearchQuery(title, template) {
  const tpl = String(template || "{title}").trim();
  if (tpl.includes("{title}")) return tpl.replace(/\{title\}/g, title).trim();
  return `${tpl} ${title}`.trim();
}

function buildEnrichPrompt(title, query, contextText, topUrls, answerText = "") {
  return [
    `Tôi vừa thêm sản phẩm mới: "${title}".`,
    `Từ kết quả tìm kiếm Tavily với từ khóa "${query}" và nội dung trích xuất (Tavily Extract) từ ${topUrls.length} website đầu tiên dưới đây, hãy tổng hợp thông tin chính xác bằng tiếng Việt để tự động điền vào bảng sản phẩm.`,
    ``,
    `Các URL đã trích xuất:`,
    topUrls.map((u, i) => `${i + 1}. ${u}`).join("\n"),
    ...(answerText ? [``, `Tóm tắt Tavily Answer: ${answerText}`] : []),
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
    `  "source_url": "URL phù hợp nhất trong các URL trên",`,
    `  "description": "Mô tả chi tiết & thông số chính sản phẩm"`,
    `}`,
  ].join("\n");
}

export async function handleEnrichProduct(env, body = {}) {
  const title = String(body?.title || body?.product || "").trim();
  if (!title) {
    return jsonError("Thiếu tên sản phẩm (title).", 400);
  }

  const cfg = await loadTavilyConfig(env);
  if (Number(cfg.enabled) === 0 && body?.force !== true) {
    return jsonOk({
      skipped: true,
      reason: "Tự động tìm kiếm Tavily đang tắt trong Cấu hình AI → Tavily (Đa TK).",
      fields: {},
      images: [],
      sources: [],
    });
  }

  const { accounts: tavilyPool, error: poolErr } = await getTavilyAccountPool(env);
  if (!tavilyPool.length) {
    return jsonError(poolErr, 400);
  }

  const searchQuery = buildSearchQuery(title, cfg.query_template);
  // Luồng enrich chuẩn: Search lấy ít nhất 5 ứng viên -> chọn 3–5 URL top -> Extract 3–5 URL đó mới lấy ảnh
  const topUrlLimit = Math.max(3, Math.min(5, Number(cfg.top_urls_count || 5)));
  const maxImages = Math.max(1, Math.min(20, Number(cfg.max_images || 12)));
  const wantImages = body?.include_images === false ? false : true;
  const searchCfg = { ...cfg, max_results: Math.max(5, Math.min(20, Number(cfg.max_results || 5))), include_images: 0 };

  // Bước 1: Tavily Search (failover đa tài khoản theo priority)
  let searchRes = null;
  let usedAcc = null;
  const searchErrors = [];

  for (const acc of tavilyPool) {
    const r = await callTavilySearch(searchQuery, acc, searchCfg);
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

  const rawResults = (Array.isArray(searchRes?.results) ? [...searchRes.results] : [])
    .sort((a, b) => Number(b?.score || 0) - Number(a?.score || 0));
  const topSources = [];
  const seenUrls = new Set();
  const searchSnippets = [];

  for (const item of rawResults) {
    const url = String(item?.url || "").trim();
    if (!url || !/^https?:\/\//i.test(url) || seenUrls.has(url)) continue;
    seenUrls.add(url);
    const sTitle = String(item?.title || url).trim();
    const sScore = Number.isFinite(Number(item?.score)) ? Number(Number(item.score).toFixed(4)) : 0;
    const sContent = String(item?.content || "").replace(/\s+/g, " ").trim().slice(0, 800);
    if (topSources.length < topUrlLimit) {
      topSources.push({ title: sTitle, url, score: sScore });
    }
    searchSnippets.push(`Nguồn: ${sTitle} (score: ${sScore})\nURL: ${url}\nTóm tắt: ${sContent}`);
  }

  const topUrls = topSources.map((s) => s.url);
  const answerText = Number(cfg.include_answer) === 1 ? String(searchRes?.answer || "").trim() : "";

  // Bước 2: Tavily Extract các URL đầu tiên
  let extractPayload = null;
  let extractOk = false;
  const extractImages = [];
  const extractChunks = [];

  if (topUrls.length > 0) {
    const orderedPool = [usedAcc, ...tavilyPool.filter((a) => a.id !== usedAcc.id)];
    for (const acc of orderedPool) {
      const ex = await callTavilyExtract(topUrls, acc, { ...cfg, include_images: wantImages ? 1 : 0 });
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
        if (wantImages && Array.isArray(item?.images)) {
          extractImages.push(...item.images);
        }
      }
    }
  }

  const combinedImages = wantImages ? cleanImageUrls(extractImages, maxImages) : [];
  const contextText = (extractChunks.length > 0 ? extractChunks : searchSnippets)
    .join("\n\n")
    .slice(0, 12000);

  // Bước 3: LLM parse JSON vào các cột bảng products
  const llmAcc = await resolveOpenRouterAccount(env);
  let parsed = {};
  let llmModel = "";

  if (llmAcc && (contextText || answerText)) {
    llmModel = llmAcc.model;
    const headers = {
      Authorization: `Bearer ${llmAcc.apiKey}`,
      "Content-Type": "application/json",
      "X-Title": env?.OPENROUTER_APP_NAME || "AI Affiliate Product Enrich",
    };
    if (env?.OPENROUTER_SITE_URL) {
      headers["HTTP-Referer"] = String(env.OPENROUTER_SITE_URL).trim();
    }
    if (String(llmAcc.baseUrl || "").includes("gateway.ai.cloudflare.com")) {
      headers["cf-aig-authorization"] = `Bearer ${String(env?.CF_AIG_TOKEN || llmAcc.apiKey || "").trim()}`;
    }

    const [dynamicPrompt, activeRules] = await Promise.all([
      loadActivePromptByKey(env, "product_enrich"),
      loadActiveLearnings(env, { scope: "enrich", productId: body?.product_id }),
    ]);
    const rulesBlock = formatLearningsBlock(activeRules);
    const defaultSys =
      "Bạn là trợ lý trích xuất dữ liệu sản phẩm thương mại điện tử tại Việt Nam. Chỉ trả về đúng 1 JSON object hợp lệ dựa trên dữ liệu đã trích xuất.";
    const finalSys = [String(dynamicPrompt?.system_prompt || defaultSys).trim(), rulesBlock]
      .filter(Boolean)
      .join("\n\n");
    let finalUser = buildEnrichPrompt(title, searchQuery, contextText, topUrls, answerText);
    if (dynamicPrompt?.user_template && String(dynamicPrompt.user_template).trim()) {
      finalUser = String(dynamicPrompt.user_template)
        .replace(/\{\{title\}\}/g, title)
        .replace(/\{\{query\}\}/g, searchQuery)
        .replace(/\{\{top_urls\}\}/g, topUrls.map((u, i) => `${i + 1}. ${u}`).join("\n"))
        .replace(/\{\{tavily_answer\}\}/g, answerText ? `Tóm tắt Tavily Answer: ${answerText}` : "")
        .replace(/\{\{context\}\}/g, contextText || "(Không có nội dung chi tiết)");
    }

    const llmRes = await fetchChatCompletion({
      baseUrl: llmAcc.baseUrl,
      apiKey: llmAcc.apiKey,
      env,
      timeoutMs: 25000,
      maxRetries: 1,
      body: {
        model: String(dynamicPrompt?.model_name || llmAcc.model).trim() || llmAcc.model,
        messages: [
          { role: "system", content: finalSys },
          { role: "user", content: finalUser },
        ],
        max_tokens: 900,
        response_format: { type: "json_object" },
      },
    });
    if (llmRes.ok) {
      const rawText = String(llmRes.data?.choices?.[0]?.message?.content || "").trim();
      parsed = extractJsonObject(rawText) || {};
    } else {
      console.warn("[enrichProduct] LLM call failed:", llmRes.detail || llmRes.status);
      parsed = {};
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
    buyer_pain_points: Array.isArray(parsed?.buyer_pain_points)
      ? parsed.buyer_pain_points.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 5)
      : [],
    key_objections: Array.isArray(parsed?.key_objections)
      ? parsed.key_objections.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 5)
      : [],
    best_angle: String(parsed?.best_angle || "").trim(),
  };

  return jsonOk({
    skipped: false,
    query: searchQuery,
    config_used: {
      search_depth: cfg.search_depth,
      topic: cfg.topic,
      country: String(cfg.country || "").trim().toLowerCase(),
      max_results: cfg.max_results,
      top_urls_count: topUrlLimit,
      extract_depth: cfg.extract_depth,
      include_images: wantImages,
      max_images: maxImages,
    },
    fields,
    images: combinedImages,
    sources: topSources,
    extract_ok: extractOk,
    tavily_account: { id: usedAcc.id, label: usedAcc.label },
    model: llmModel,
  });
}
