import { DEFAULT_D1_API_BASE_URL } from "../config.js";

export async function loadManagedCfAccounts(env) {
  const internalKey = String(env?.CF_TOKEN_ENCRYPTION_KEY || "").trim();
  if (!internalKey) {
    return { accounts: [], error: "Chưa đặt CF_TOKEN_ENCRYPTION_KEY trên ai-affiliate-ai-worker." };
  }
  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  const headers = { "X-Internal-Key": internalKey };
  try {
    const res = env?.D1_API?.fetch
      ? await env.D1_API.fetch("https://d1-api.internal/api/cf-accounts/internal", {
          method: "GET",
          headers,
        })
      : await fetch(`${baseUrl}/api/cf-accounts/internal`, {
          method: "GET",
          headers,
        });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return {
        accounts: [],
        error:
          res.status === 401
            ? "HTTP 401: CF_TOKEN_ENCRYPTION_KEY trên ai-affiliate-ai-worker KHÔNG KHỚP với ai-affiliate-server."
            : `Lỗi gọi ai-affiliate-server (HTTP ${res.status}): ${txt.slice(0, 180)}`,
      };
    }
    const json = await res.json();
    if (!json?.success || !Array.isArray(json.data)) {
      return {
        accounts: [],
        error: json?.error || "ai-affiliate-server không trả danh sách tài khoản hợp lệ.",
      };
    }
    const accounts = json.data.filter((a) => a && a.account_id && a.api_token);
    return { accounts, error: null };
  } catch (err) {
    return {
      accounts: [],
      error: `Không kết nối được ai-affiliate-server: ${String(err?.message || err).slice(0, 180)}`,
    };
  }
}


export async function resolveCfGatewayCredentials(env, accountMode = "") {
  const envApiKey = String(env?.CF_AI_GATEWAY_API_KEY || "").trim();
  const envAccountId = String(env?.CF_AI_GATEWAY_ACCOUNT_ID || "").trim();
  if (envApiKey && envAccountId) {
    return {
      apiKey: envApiKey,
      accountId: envAccountId,
      source: "env",
      label: "ENV",
      error: null,
    };
  }

  const { accounts, error } = await loadManagedCfAccounts(env);
  if (accounts.length === 0) {
    return {
      apiKey: "",
      accountId: "",
      source: "d1",
      label: null,
      error: error || "Chưa có tài khoản Cloudflare nào đang bật trong D1 (cf_accounts).",
    };
  }

  const mode = String(accountMode || "").trim();
  let chosen = null;
  if (mode.startsWith("d1_")) {
    const targetId = Number(mode.slice(3));
    chosen = accounts.find((a) => Number(a.id) === targetId) || null;
  }
  if (!chosen) {
    chosen = accounts[0];
  }

  return {
    apiKey: String(chosen.api_token || "").trim(),
    accountId: String(chosen.account_id || "").trim(),
    source: "d1",
    label: chosen.name || `D1 #${chosen.id}`,
    error: null,
  };
}

