import { AI_API_BASE_URL } from "./config.js";

const AI_URL_STORAGE_KEY = "ai_affiliate_ai_api_url";

export function getSavedAiApiUrl() {
  try {
    const saved = window.localStorage.getItem(AI_URL_STORAGE_KEY);
    return saved && saved.trim() ? saved.trim().replace(/\/+$/, "") : AI_API_BASE_URL;
  } catch {
    return AI_API_BASE_URL;
  }
}

export function saveAiApiUrl(url) {
  try {
    const cleaned = String(url || "").trim().replace(/\/+$/, "");
    if (cleaned) {
      window.localStorage.setItem(AI_URL_STORAGE_KEY, cleaned);
    } else {
      window.localStorage.removeItem(AI_URL_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

async function aiRequest(path, options = {}, customBaseUrl = null) {
  const baseUrl = (customBaseUrl || getSavedAiApiUrl()).replace(/\/+$/, "");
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
  health: (baseUrl = null) => aiRequest("/api/health", {}, baseUrl),
  generateScript: (payload, baseUrl = null) =>
    aiRequest(
      "/api/ai/generate-script",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      baseUrl
    ),
  generateVoice: (payload, baseUrl = null) =>
    aiRequest(
      "/api/ai/generate-voice",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      baseUrl
    ),
};
