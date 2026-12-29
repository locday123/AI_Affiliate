import { loadManagedTavilyAccounts } from "./tavilyAccounts.js";
import { loadManagedElevenLabsAccounts } from "./elevenlabsAccounts.js";
import { loadManagedCfAccounts } from "./cfAccounts.js";
import { loadManagedLlmAccounts } from "./llmAccounts.js";
import { DEFAULT_D1_API_BASE_URL } from "../config.js";

export const PROVIDER_DOMAIN_ALLOWLIST = {
  tavily: ["api.tavily.com"],
  elevenlabs: ["api.elevenlabs.io"],
  cf: ["api.cloudflare.com", "gateway.ai.cloudflare.com"],
  llm: ["openrouter.ai", "api.openai.com", "gateway.ai.cloudflare.com"],
};

// Hỗ trợ cả provider hệ thống lẫn mọi slug tùy biến do người dùng tự thêm trên UI: {{SECRET:<slug>}}
const SECRET_PLACEHOLDER_RE = /\{\{\s*SECRET:([a-z0-9_]+)\s*\}\}/i;

/**
 * Xác định provider secret cần dùng từ placeholder {{SECRET:<slug>}}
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
 * Với provider tùy biến từ UI, allowlist lấy động từ extraAllowedHosts (D1 custom_ai_providers).
 */
export function isHostAllowedForProvider(provider, targetUrl, extraAllowedHosts = []) {
  const builtInAllowed = PROVIDER_DOMAIN_ALLOWLIST[provider] || [];
  let hostname = "";
  try {
    hostname = new URL(String(targetUrl || "")).hostname.toLowerCase();
  } catch {
    return false;
  }
  const allAllowed = [...builtInAllowed, ...(extraAllowedHosts || [])]
    .map((h) => String(h || "").toLowerCase().trim())
    .filter(Boolean);
  if (!allAllowed.length) return false;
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
 * Đọc danh sách custom_ai_providers + accounts (đã giải mã) từ d1-manager-api.
 */
export async function loadManagedCustomProviders(env) {
  const internalKey = String(env?.INTERNAL_SERVICE_KEY || env?.CF_TOKEN_ENCRYPTION_KEY || "").trim();
  if (!internalKey) {
    return { providers: [], error: "Chưa đặt CF_TOKEN_ENCRYPTION_KEY trên ai-affiliate-ai-worker." };
  }
  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  const headers = { "X-Internal-Key": internalKey };

  try {
    const res = env?.D1_API?.fetch
      ? await env.D1_API.fetch("https://d1-api.internal/api/custom-providers/internal", { method: "GET", headers })
      : await fetch(`${baseUrl}/api/custom-providers/internal`, { method: "GET", headers });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return {
        providers: [],
        error: `Lỗi đọc custom_ai_providers (HTTP ${res.status}): ${txt.slice(0, 180)}`,
      };
    }
    const json = await res.json();
    if (!json?.success || !Array.isArray(json.data)) {
      return { providers: [], error: json?.error || "Dữ liệu provider tùy biến không hợp lệ." };
    }
    return { providers: json.data, error: null };
  } catch (err) {
    return {
      providers: [],
      error: `Không kết nối được ai-affiliate-server: ${String(err?.message || err).slice(0, 180)}`,
    };
  }
}

function hostFromUrl(urlStr) {
  try {
    return new URL(String(urlStr || "").trim()).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/**
 * Tải danh sách tài khoản đang bật cho provider tương ứng (cả hệ thống & tùy biến từ UI).
 */
export async function resolveDynamicSecretPool(env, provider) {
  const key = String(provider || "").toLowerCase().trim();
  try {
    if (key === "tavily") {
      const res = await loadManagedTavilyAccounts(env);
      let pool = (res?.accounts || [])
        .filter((a) => a && a.api_key)
        .map((a) => ({ label: a.label || `tavily#${a.id}`, secret: a.api_key, baseUrl: "https://api.tavily.com" }));
      const envKey = String(env?.TAVILY_API_KEY || "").trim();
      if (!pool.length && envKey) pool = [{ label: "ENV TAVILY_API_KEY", secret: envKey, baseUrl: "https://api.tavily.com" }];
      return { accounts: pool, allowedHosts: [], error: pool.length ? null : res?.error || "Chưa có tài khoản Tavily khả dụng." };
    }
    if (key === "elevenlabs") {
      const res = await loadManagedElevenLabsAccounts(env);
      let pool = (res?.accounts || [])
        .filter((a) => a && a.api_key)
        .map((a) => ({ label: a.label || `elevenlabs#${a.id}`, secret: a.api_key, baseUrl: "https://api.elevenlabs.io" }));
      const envKey = String(env?.ELEVENLABS_API_KEY || "").trim();
      if (!pool.length && envKey) pool = [{ label: "ENV ELEVENLABS_API_KEY", secret: envKey, baseUrl: "https://api.elevenlabs.io" }];
      return { accounts: pool, allowedHosts: [], error: pool.length ? null : res?.error || "Chưa có tài khoản ElevenLabs khả dụng." };
    }
    if (key === "cf") {
      const res = await loadManagedCfAccounts(env);
      const pool = (res?.accounts || [])
        .filter((a) => a && (a.api_token || a.api_key))
        .map((a) => ({
          label: a.label || `cf#${a.id}`,
          secret: a.api_token || a.api_key,
          baseUrl: "https://api.cloudflare.com",
        }));
      return { accounts: pool, allowedHosts: [], error: pool.length ? null : res?.error || "Chưa có tài khoản Cloudflare khả dụng." };
    }
    if (key === "llm") {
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
      const allowedHosts = pool.map((a) => hostFromUrl(a.baseUrl)).filter(Boolean);
      return { accounts: pool, allowedHosts, error: pool.length ? null : res?.error || "Chưa có tài khoản LLM khả dụng." };
    }

    // Fallback: tìm trong custom_ai_providers do người dùng tự thêm trên UI
    const customRes = await loadManagedCustomProviders(env);
    const match = (customRes?.providers || []).find((p) => String(p?.slug || "").toLowerCase() === key);
    if (!match) {
      return {
        accounts: [],
        allowedHosts: [],
        error: customRes?.error || `Provider secret "${key}" chưa được khai báo trên UI hoặc đang tắt.`,
      };
    }
    const pool = (match.accounts || [])
      .filter((a) => a && a.api_key)
      .map((a) => ({
        label: a.label || `${key}#${a.id}`,
        secret: a.api_key,
        baseUrl: String(a.base_url || match.base_url || "").trim(),
        defaultModel: String(a.default_model || "").trim(),
      }));
    const allowedHosts = [
      ...(Array.isArray(match.allowed_domains_list) ? match.allowed_domains_list : []),
      hostFromUrl(match.base_url),
      ...pool.map((a) => hostFromUrl(a.baseUrl)),
    ].filter(Boolean);
    return {
      accounts: pool,
      allowedHosts: [...new Set(allowedHosts)],
      error: pool.length ? null : `Provider "${match.display_name || key}" chưa có tài khoản nào đang bật.`,
    };
  } catch (err) {
    return { accounts: [], allowedHosts: [], error: String(err?.message || err) };
  }
}
