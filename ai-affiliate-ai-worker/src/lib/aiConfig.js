import {
  DEFAULT_D1_API_BASE_URL,
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_MODEL,
  DEFAULT_IMAGE_ENHANCE_MODEL,
  DEFAULT_CF_IMAGE_MODEL,
} from "../config.js";

const CACHE_TTL_MS = 30_000;
let cachedConfig = null;
let cachedAt = 0;

export function buildDefaultAiConfig() {
  return {
    source: "default",
    provider: "openrouter",
    base_url: DEFAULT_OPENROUTER_BASE_URL,
    default_model: DEFAULT_OPENROUTER_MODEL,
    image_enhance_model: DEFAULT_IMAGE_ENHANCE_MODEL,
    image_model: DEFAULT_CF_IMAGE_MODEL,
    script_model: "",
    smart_model: "",
    autopilot_mode: "hybrid",
    openrouter_api_key: "",
    has_openrouter_key: false,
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
  const internalKey = String(env?.INTERNAL_SERVICE_KEY || env?.CF_TOKEN_ENCRYPTION_KEY || "").trim();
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
      script_model: String(row.script_model || "").trim(),
      smart_model: String(row.smart_model || "").trim(),
      autopilot_mode: String(row.autopilot_mode || "hybrid").trim().toLowerCase(),
      openrouter_api_key: String(row.openrouter_api_key || "").trim(),
      has_openrouter_key: Boolean(row.has_openrouter_key || row.openrouter_api_key),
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
