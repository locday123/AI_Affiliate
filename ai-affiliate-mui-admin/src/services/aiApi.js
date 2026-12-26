import { AI_API_BASE_URL } from "./config.js";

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
  getElevenLabsUsage: () => aiRequest("/api/ai/elevenlabs-usage", {}),
  getTavilyUsage: () => aiRequest("/api/ai/tavily-usage", {}),
  testTavilyAccount: (accountId) =>
    aiRequest("/api/ai/tavily-usage", {
      method: "POST",
      body: JSON.stringify({ account_id: accountId }),
    }),
  enrichProduct: (payload) =>
    aiRequest("/api/ai/enrich-product", {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),
  reflectLearnings: (payload) =>
    aiRequest("/api/ai/reflect-learnings", {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),
  checkLearningConflicts: () =>
    aiRequest("/api/ai/check-learning-conflicts", {
      method: "POST",
      body: JSON.stringify({}),
    }),
  compileLearningsPrompt: (payload) =>
    aiRequest("/api/ai/compile-learnings-prompt", {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),
  chatLearningCoach: (payload) =>
    aiRequest("/api/ai/chat-learning-coach", {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),
  orchestrate: (payload) =>
    aiRequest("/api/ai/orchestrate", {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),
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
      body: JSON.stringify(payload || {}),
    }),
};
