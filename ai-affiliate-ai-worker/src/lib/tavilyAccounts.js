import { DEFAULT_D1_API_BASE_URL } from "../config.js";

export async function loadManagedTavilyAccounts(env) {
  const internalKey = String(env?.INTERNAL_SERVICE_KEY || env?.CF_TOKEN_ENCRYPTION_KEY || "").trim();
  if (!internalKey) {
    return { accounts: [], error: "Chưa đặt CF_TOKEN_ENCRYPTION_KEY trên ai-affiliate-ai-worker." };
  }
  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  const headers = { "X-Internal-Key": internalKey };

  try {
    const res = env?.D1_API?.fetch
      ? await env.D1_API.fetch("https://d1-api.internal/api/tavily-accounts/internal", {
          method: "GET",
          headers,
        })
      : await fetch(`${baseUrl}/api/tavily-accounts/internal`, {
          method: "GET",
          headers,
        });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return {
        accounts: [],
        error: `Lỗi đọc tavily_accounts (HTTP ${res.status}): ${txt.slice(0, 180)}`,
      };
    }
    const json = await res.json();
    if (!json?.success || !Array.isArray(json.data)) {
      return { accounts: [], error: json?.error || "Dữ liệu tài khoản Tavily không hợp lệ." };
    }
    const accounts = json.data.filter((a) => a && a.api_key);
    return { accounts, error: null };
  } catch (err) {
    return {
      accounts: [],
      error: `Không kết nối được ai-affiliate-server: ${String(err?.message || err).slice(0, 180)}`,
    };
  }
}


export const DEFAULT_TAVILY_CONFIG = {
  enabled: 1,
  query_template: "{title}",
  search_depth: "basic",
  topic: "general",
  country: "vietnam",
  max_results: 5,
  top_urls_count: 3,
  time_range: "",
  include_domains: "",
  exclude_domains: "",
  extract_depth: "basic",
  include_images: 1,
  max_images: 12,
  include_answer: 0,
};

export async function loadTavilyConfig(env) {
  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  try {
    const res = env?.D1_API?.fetch
      ? await env.D1_API.fetch("https://d1-api.internal/api/tavily-config", { method: "GET" })
      : await fetch(`${baseUrl}/api/tavily-config`, { method: "GET" });
    if (!res.ok) return { ...DEFAULT_TAVILY_CONFIG };
    const json = await res.json().catch(() => null);
    if (!json?.success || !json?.data) return { ...DEFAULT_TAVILY_CONFIG };
    return { ...DEFAULT_TAVILY_CONFIG, ...json.data };
  } catch {
    return { ...DEFAULT_TAVILY_CONFIG };
  }
}
