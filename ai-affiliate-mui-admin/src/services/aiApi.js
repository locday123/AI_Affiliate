import { AI_API_BASE_URL, ELEVENLABS_VOICE_ID } from "./config.js";

async function aiRequest(path, options = {}) {
  const baseUrl = AI_API_BASE_URL.replace(/\/+$/, "");
  const res = await fetch(`${baseUrl}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const json = await res.json();
  if (!res.ok || json.success === false) {
    const err = new Error(json.error || `Lỗi AI API HTTP ${res.status}`);
    err.status = res.status;
    err.error_code = json.error_code;
    err.exhausted_accounts = Array.isArray(json.exhausted_accounts) ? json.exhausted_accounts : [];
    throw err;
  }
  return json;
}

export const aiApi = {
  health: () => aiRequest("/api/health", {}),
  getCfUsage: () => aiRequest("/api/ai/cf-usage", {}),
  generateScript: (payload) =>
    aiRequest("/api/ai/generate-script", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  generateImage: (payload) =>
    aiRequest("/api/ai/generate-image", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  generateVoice: (payload) =>
    aiRequest("/api/ai/generate-voice", {
      method: "POST",
      body: JSON.stringify({
        voice_id: ELEVENLABS_VOICE_ID,
        ...payload,
      }),
    }),
};
