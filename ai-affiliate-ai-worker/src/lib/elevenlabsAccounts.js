import { DEFAULT_D1_API_BASE_URL } from "../config.js";

export async function loadManagedElevenLabsAccounts(env) {
  const internalKey = String(env?.INTERNAL_SERVICE_KEY || env?.CF_TOKEN_ENCRYPTION_KEY || "").trim();
  if (!internalKey) {
    return { accounts: [], error: "Chưa đặt CF_TOKEN_ENCRYPTION_KEY trên ai-affiliate-ai-worker." };
  }
  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  const headers = { "X-Internal-Key": internalKey };

  try {
    const res = env?.D1_API?.fetch
      ? await env.D1_API.fetch("https://d1-api.internal/api/elevenlabs-accounts/internal", {
          method: "GET",
          headers,
        })
      : await fetch(`${baseUrl}/api/elevenlabs-accounts/internal`, {
          method: "GET",
          headers,
        });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return {
        accounts: [],
        error: `Lỗi đọc elevenlabs_accounts (HTTP ${res.status}): ${txt.slice(0, 180)}`,
      };
    }
    const json = await res.json();
    if (!json?.success || !Array.isArray(json.data)) {
      return { accounts: [], error: json?.error || "Dữ liệu tài khoản ElevenLabs không hợp lệ." };
    }
    const accounts = json.data.filter((a) => a && a.api_key && a.voice_id);
    return { accounts, error: null };
  } catch (err) {
    return {
      accounts: [],
      error: `Không kết nối được ai-affiliate-server: ${String(err?.message || err).slice(0, 180)}`,
    };
  }
}
