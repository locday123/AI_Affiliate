import { loadManagedTavilyAccounts } from "./tavilyAccounts.js";
import { loadManagedElevenLabsAccounts } from "./elevenlabsAccounts.js";
import { loadManagedCfAccounts } from "./cfAccounts.js";
import { loadManagedLlmAccounts } from "./llmAccounts.js";

export const PROVIDER_DOMAIN_ALLOWLIST = {
  tavily: ["api.tavily.com"],
  elevenlabs: ["api.elevenlabs.io"],
  cf: ["api.cloudflare.com", "gateway.ai.cloudflare.com"],
  llm: ["openrouter.ai", "api.openai.com", "gateway.ai.cloudflare.com"],
};

const SECRET_PLACEHOLDER_RE = /\{\{\s*SECRET:(tavily|elevenlabs|cf|llm)\s*\}\}/i;

/**
 * Xác định provider secret cần dùng từ placeholder {{SECRET:<provider>}}
 * hoặc tự suy luận khi gọi thẳng https://api.tavily.com/.
 */
export function detectSecretProvider(specText = "", targetUrl = "") {
  const m = String(specText || "").match(SECRET_PLACEHOLDER_RE);
  if (m) return m[1].toLowerCase();
  if (/^https:\/\/api\.tavily\.com\//i.test(String(targetUrl || ""))) {
    return "tavily";
  }
  return null;
}

/**
 * Chặn rò rỉ API key sang domain lạ không thuộc allowlist của provider.
 */
export function isHostAllowedForProvider(provider, targetUrl, extraAllowedHosts = []) {
  const allowed = PROVIDER_DOMAIN_ALLOWLIST[provider];
  if (!allowed) return false;
  let hostname = "";
  try {
    hostname = new URL(String(targetUrl || "")).hostname.toLowerCase();
  } catch {
    return false;
  }
  const allAllowed = [...allowed, ...(extraAllowedHosts || [])]
    .map((h) => String(h || "").toLowerCase().trim())
    .filter(Boolean);
  return allAllowed.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

/**
 * Thay thế {{SECRET:<provider>}} trong chuỗi headers/body ngay trong RAM.
 */
export function applySecretPlaceholder(rawStr, secretKey, provider) {
  const re = new RegExp(`\\{\\{\\s*SECRET:${provider}\\s*\\}\\}`, "gi");
  return String(rawStr || "").replace(re, String(secretKey || ""));
}

/**
 * Tải danh sách tài khoản đang bật cho provider tương ứng (kèm ENV fallback).
 */
export async function resolveDynamicSecretPool(env, provider) {
  try {
    if (provider === "tavily") {
      const res = await loadManagedTavilyAccounts(env);
      let pool = (res?.accounts || [])
        .filter((a) => a && a.api_key)
        .map((a) => ({ label: a.label || `tavily#${a.id}`, secret: a.api_key, baseUrl: "https://api.tavily.com" }));
      const envKey = String(env?.TAVILY_API_KEY || "").trim();
      if (!pool.length && envKey) pool = [{ label: "ENV TAVILY_API_KEY", secret: envKey, baseUrl: "https://api.tavily.com" }];
      return { accounts: pool, error: pool.length ? null : res?.error || "Chưa có tài khoản Tavily khả dụng." };
    }
    if (provider === "elevenlabs") {
      const res = await loadManagedElevenLabsAccounts(env);
      let pool = (res?.accounts || [])
        .filter((a) => a && a.api_key)
        .map((a) => ({ label: a.label || `elevenlabs#${a.id}`, secret: a.api_key, baseUrl: "https://api.elevenlabs.io" }));
      const envKey = String(env?.ELEVENLABS_API_KEY || "").trim();
      if (!pool.length && envKey) pool = [{ label: "ENV ELEVENLABS_API_KEY", secret: envKey, baseUrl: "https://api.elevenlabs.io" }];
      return { accounts: pool, error: pool.length ? null : res?.error || "Chưa có tài khoản ElevenLabs khả dụng." };
    }
    if (provider === "cf") {
      const res = await loadManagedCfAccounts(env);
      const pool = (res?.accounts || [])
        .filter((a) => a && (a.api_token || a.api_key))
        .map((a) => ({
          label: a.label || `cf#${a.id}`,
          secret: a.api_token || a.api_key,
          baseUrl: "https://api.cloudflare.com",
        }));
      return { accounts: pool, error: pool.length ? null : res?.error || "Chưa có tài khoản Cloudflare khả dụng." };
    }
    if (provider === "llm") {
      const res = await loadManagedLlmAccounts(env);
      let pool = (res?.accounts || [])
        .filter((a) => a && a.api_key)
        .map((a) => ({
          label: a.label || `llm#${a.id}`,
          secret: a.api_key,
          baseUrl: String(a.base_url || "https://openrouter.ai/api/v1").trim(),
        }));
      const envKey = String(env?.OPENROUTER_API_KEY || "").trim();
      if (!pool.length && envKey) {
        pool = [{ label: "ENV OPENROUTER_API_KEY", secret: envKey, baseUrl: "https://openrouter.ai/api/v1" }];
      }
      return { accounts: pool, error: pool.length ? null : res?.error || "Chưa có tài khoản LLM khả dụng." };
    }
    return { accounts: [], error: `Provider secret không được hỗ trợ: ${provider}` };
  } catch (err) {
    return { accounts: [], error: String(err?.message || err) };
  }
}
