import {
  DEFAULT_D1_API_BASE_URL,
  DEFAULT_REQUESTY_BASE_URL,
  DEFAULT_REQUESTY_MODEL,
  DEFAULT_IMAGE_ENHANCE_MODEL,
  DEFAULT_CF_IMAGE_MODEL,
} from "../config.js";

const CACHE_TTL_MS = 30_000;
let cachedConfig = null;
let cachedAt = 0;

export function buildDefaultAiConfig() {
  return {
    source: "default",
    provider: "requesty",
    base_url: DEFAULT_REQUESTY_BASE_URL,
    default_model: DEFAULT_REQUESTY_MODEL,
    image_enhance_model: DEFAULT_IMAGE_ENHANCE_MODEL,
    image_model: DEFAULT_CF_IMAGE_MODEL,
    requesty_api_key: "",
    openrouter_api_key: "",
    has_requesty_key: false,
    has_openrouter_key: false,
    requesty_key_hint: null,
    openrouter_key_hint: null,
    updated_at: null,
  };
}

export async function loadAiConfig(env, { bypassCache = false } = {}) {
  const now = Date.now();
  if (!bypassCache && cachedConfig && now - cachedAt < CACHE_TTL_MS) {
    return cachedConfig;
  }

  const fallback = buildDefaultAiConfig();
  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  const internalKey = String(env?.CF_TOKEN_ENCRYPTION_KEY || "").trim();
  const useInternal = Boolean(internalKey);
  const path = useInternal ? "/api/ai-config/internal" : "/api/ai-config";
  const headers = useInternal ? { "X-Internal-Key": internalKey } : {};

  try {
    const res = env?.D1_API?.fetch
      ? await env.D1_API.fetch(`https://d1-api.internal${path}`, { method: "GET", headers })
      : await fetch(`${baseUrl}${path}`, { method: "GET", headers });

    if (!res.ok) {
      return fallback;
    }
    const json = await res.json();
    const row = json?.success ? json.data : null;
    if (!row || typeof row !== "object") {
      return fallback;
    }

    const resolved = {
      source: "d1",
      provider: String(row.provider || fallback.provider).trim().toLowerCase(),
      base_url: String(row.base_url || fallback.base_url).trim().replace(/\/+$/, ""),
      default_model: String(row.default_model || fallback.default_model).trim(),
      image_enhance_model: String(row.image_enhance_model || fallback.image_enhance_model).trim(),
      image_model: String(row.image_model || fallback.image_model).trim(),
      requesty_api_key: String(row.requesty_api_key || "").trim(),
      openrouter_api_key: String(row.openrouter_api_key || "").trim(),
      has_requesty_key: Boolean(row.has_requesty_key || row.requesty_api_key),
      has_openrouter_key: Boolean(row.has_openrouter_key || row.openrouter_api_key),
      requesty_key_hint: row.requesty_key_hint || null,
      openrouter_key_hint: row.openrouter_key_hint || null,
      updated_at: row.updated_at || null,
    };

    cachedConfig = resolved;
    cachedAt = now;
    return resolved;
  } catch {
    return fallback;
  }
}
