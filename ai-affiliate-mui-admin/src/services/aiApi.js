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
    throw new Error(json.error || `Lỗi AI API HTTP ${res.status}`);
  }
  return json;
}

export const aiApi = {
  health: () => aiRequest("/api/health", {}),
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
