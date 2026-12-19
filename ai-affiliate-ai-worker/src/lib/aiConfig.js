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

  try {
    const res = env?.D1_API?.fetch
      ? await env.D1_API.fetch("https://d1-api.internal/api/ai-config", { method: "GET" })
      : await fetch(`${baseUrl}/api/ai-config`, { method: "GET" });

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
      updated_at: row.updated_at || null,
    };

    cachedConfig = resolved;
    cachedAt = now;
    return resolved;
  } catch {
    return fallback;
  }
}
