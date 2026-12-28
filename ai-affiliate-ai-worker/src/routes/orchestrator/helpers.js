import {
  DEFAULT_D1_API_BASE_URL,
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_MODEL,
} from "../../config.js";
import { loadAiConfig } from "../../lib/aiConfig.js";
import { loadManagedLlmAccounts } from "../../lib/llmAccounts.js";

export function d1Fetch(env, path, options = {}) {
  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  if (env?.D1_API?.fetch) {
    return env.D1_API.fetch(`https://d1-api.internal${path}`, options);
  }
  return fetch(`${baseUrl}${path}`, options);
}

export async function callD1(env, path, options = {}) {
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {}),
  };
  const res = await d1Fetch(env, path, { ...options, headers });
  const json = await res.json().catch(() => null);
  if (!res.ok || (json && json.success === false)) {
    throw new Error(json?.error || `D1 API lỗi HTTP ${res.status} (${path})`);
  }
  return json?.data ?? json;
}

export function detectExistingPromptAlias(rawKey = "", existingKeys = []) {
  const k = String(rawKey || "").toLowerCase();
  const has = (x) => existingKeys.includes(x);
  if (has(k)) return null;
  if (/(script|kich_ban|hook|cta|caption)/.test(k) && has("script_hook_cta")) return "script_hook_cta";
  if (/(image|photo|anh|studio|thumbnail)/.test(k) && has("image_product_studio")) return "image_product_studio";
  if (/(enrich|tavily|extract|product_info|mo_ta)/.test(k) && has("product_enrich")) return "product_enrich";
  return null;
}

export function computeWordOverlap(a = "", b = "") {
  const tok = (s) =>
    new Set(
      String(s || "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 2)
    );
  const sa = tok(a);
  const sb = tok(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const w of sa) if (sb.has(w)) inter++;
  return inter / Math.min(sa.size, sb.size);
}

const VALID_SCOPES = new Set(["global", "enrich", "script", "voice", "image"]);

const PRODUCT_COLUMNS = [
  "source", "external_id", "shop_id", "shop_name", "shop_is_mall",
  "title", "category", "source_url", "thumbnail_url",
  "price", "original_price", "stock", "commission_rate", "has_free_sample",
  "sales_count", "sales_7d", "sales_30d", "rating", "review_count",
  "creator_video_count", "hot_score", "ai_enabled", "locked_by_user",
  "description", "status", "last_crawled_at",
];

const DB_WRITABLE_TABLES = new Set([
  "products", "product_snapshots", "hashtags", "prompts", "videos", "publish_logs",
]);

export function pickProductFields(raw = {}, { includeDefaults = false } = {}) {
  const out = {};
  for (const col of PRODUCT_COLUMNS) {
    if (raw[col] !== undefined && raw[col] !== null) {
      out[col] = raw[col];
    }
  }
  if (includeDefaults) {
    if (out.source === undefined) out.source = "manual";
    if (out.status === undefined) out.status = "new";
    if (out.ai_enabled === undefined) out.ai_enabled = 1;
  }
  return out;
}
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

export function parseRuleId(raw) {
  if (raw == null) return 0;
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : 0;
  const m = String(raw).match(/\d+/);
  return m ? Number(m[0]) : 0;
}

export function normScope(raw, fallback = "global") {
  const v = String(raw || "").trim().toLowerCase();
  return VALID_SCOPES.has(v) ? v : fallback;
}

export function sanitizeTavilyPatch(patch = {}) {
  const out = {};
  if (!patch || typeof patch !== "object") return out;
  for (const [k, v] of Object.entries(patch)) {
    if (ALLOWED_TAVILY_KEYS.has(k) && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function buildLlmCandidates(aiConfig, llmPool = [], env = {}) {
  const candidates = [];
  for (const acc of llmPool || []) {
    if (!acc || !acc.api_key || !acc.base_url) continue;
    const baseUrl = String(acc.base_url || DEFAULT_OPENROUTER_BASE_URL).trim().replace(/\/+$/, "");
    // Ưu tiên model riêng của tài khoản (tránh smart_model của provider khác ghi đè)
    const model = String(
      acc.default_model || aiConfig?.smart_model || aiConfig?.default_model || DEFAULT_OPENROUTER_MODEL
    ).trim();
    candidates.push({
      label: acc.label || acc.provider || "llm",
      provider: acc.provider || "openrouter",
      apiKey: acc.api_key,
      baseUrl,
      model,
    });
  }
  const fallbackKey = String(aiConfig?.openrouter_api_key || env?.OPENROUTER_API_KEY || "").trim();
  if (fallbackKey) {
    candidates.push({
      label: "fallback-openrouter",
      provider: "openrouter",
      apiKey: fallbackKey,
      baseUrl: String(aiConfig?.base_url || DEFAULT_OPENROUTER_BASE_URL).trim().replace(/\/+$/, ""),
      model: String(aiConfig?.smart_model || aiConfig?.default_model || DEFAULT_OPENROUTER_MODEL).trim(),
    });
  }
  return candidates;
}

export async function resolveLlm(env) {
  const [aiConfig, llmResult] = await Promise.all([
    loadAiConfig(env),
    loadManagedLlmAccounts(env),
  ]);
  const llmPool = Array.isArray(llmResult?.accounts) ? llmResult.accounts : [];
  const loadError = llmResult?.error || null;
  const candidates = buildLlmCandidates(aiConfig, llmPool, env);
  if (!candidates.length) {
    return { ok: false, error: loadError || "Chưa có tài khoản LLM khả dụng trong Cấu hình AI.", candidates: [] };
  }
  return {
    ok: true,
    ...candidates[0],
    candidates,
    error: null,
  };
}

export async function fetchGroupedPrompts(env) {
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

export async function fetchAllRules(env) {
  const res = await d1Fetch(env, "/api/ai-learnings").then((r) => r.json()).catch(() => ({ data: [] }));
  return Array.isArray(res?.data) ? res.data : [];
}

export const CONF_RANK = { high: 3, medium: 2, low: 1 };

export function renderTemplateStr(tpl, args = {}) {
  return String(tpl || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) =>
    args && args[k] !== undefined && args[k] !== null ? String(args[k]) : ""
  );
}


export function extractReasoningText(msg) {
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
