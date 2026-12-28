import { AI_API_BASE_URL, buildAuthHeaders } from "./config.js";

async function aiRequest(path, options = {}) {
  const baseUrl = AI_API_BASE_URL.replace(/\/+$/, "");
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: buildAuthHeaders({
      "Content-Type": "application/json",
      ...(options.headers || {}),
    }),
  });

  const json = await res.json();
  if (res.status === 401 && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ai-affiliate:unauthorized"));
  }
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
  orchestrateStream: async (payload, onEvent) => {
    const baseUrl = AI_API_BASE_URL.replace(/\/+$/, "");
    const res = await fetch(`${baseUrl}/api/ai/orchestrate`, {
      method: "POST",
      headers: buildAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ ...(payload || {}), stream: true }),
    });
    if (res.status === 401 && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ai-affiliate:unauthorized"));
    }
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || `Lỗi AI API HTTP ${res.status}`);
    }
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("text/event-stream") || !res.body) {
      const json = await res.json();
      if (json?.success === false) throw new Error(json.error || "Lỗi AI Orchestrator");
      onEvent?.({ type: "done", data: json.data });
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parts = buf.split("\n\n");
      buf = parts.pop() || "";
      for (const chunk of parts) {
        const line = chunk
          .split("\n")
          .find((l) => l.startsWith("data:"));
        if (!line) continue;
        try {
          const parsed = JSON.parse(line.slice(5).trim());
          onEvent?.(parsed);
        } catch {}
      }
    }
  },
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
  qaVideo: (payload) =>
    aiRequest("/api/ai/qa-video", {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),
};
