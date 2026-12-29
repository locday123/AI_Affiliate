import { API_BASE_URL, buildAuthHeaders } from "./config.js";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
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
    throw new Error(json.error || `Lỗi HTTP ${res.status}`);
  }
  return json;
}

export const d1Api = {
  list: (resource, limit = 100) => request(`/api/${resource}?limit=${limit}`),
  getById: (resource, id) => request(`/api/${resource}/${id}`),
  create: (resource, payload) =>
    request(`/api/${resource}`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (resource, id, payload) =>
    request(`/api/${resource}/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  remove: (resource, id) =>
    request(`/api/${resource}/${id}`, {
      method: "DELETE",
    }),
  // Gắn / lấy bộ hashtag đi chung với sản phẩm
  getProductHashtags: (productId) => request(`/api/products/${productId}/hashtags`),
  syncProductHashtags: (productId, hashtagIds) =>
    request(`/api/products/${productId}/hashtags`, {
      method: "PUT",
      body: JSON.stringify({ hashtag_ids: hashtagIds }),
    }),
  // Quản lý gallery nhiều ảnh cảnh quay (storyboard) cho kịch bản/video
  getVideoImages: (videoId) => request(`/api/videos/${videoId}/images`),
  syncVideoImages: (videoId, images) =>
    request(`/api/videos/${videoId}/images`, {
      method: "PUT",
      body: JSON.stringify({ images }),
    }),
  // Quản lý gallery nhiều ảnh cho sản phẩm
  getProductImages: (productId) => request(`/api/products/${productId}/images`),
  syncProductImages: (productId, images) =>
    request(`/api/products/${productId}/images`, {
      method: "PUT",
      body: JSON.stringify({ images }),
    }),
  // Upload ảnh sản phẩm lên Cloudinary
  uploadProductImage: async (file) => {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch(`${API_BASE_URL}/api/upload/product-image`, {
      method: "POST",
      headers: buildAuthHeaders(),
      body: formData,
    });
    if (res.status === 401 && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ai-affiliate:unauthorized"));
    }
    const json = await res.json();
    if (!res.ok || json.success === false) {
      throw new Error(json.error || `Lỗi upload ảnh HTTP ${res.status}`);
    }
    return json;
  },
  // Lưu ảnh từ URL hoặc base64 lên Cloudinary (ảnh AI tạo)
  uploadImageFromUrl: (source, folder = "ai-affiliate/videos") =>
    request("/api/upload/image-from-url", {
      method: "POST",
      body: JSON.stringify({ source, folder }),
    }),
  // Lưu audio MP3 (ElevenLabs base64 hoặc URL) lên Cloudinary
  uploadAudioFromUrl: (source, folder = "ai-affiliate/audios") =>
    request("/api/upload/audio-from-url", {
      method: "POST",
      body: JSON.stringify({ source, folder }),
    }),
  // Quản lý nhiều tài khoản LLM (OpenRouter / FreeModel, API key mã hóa AES-GCM trong D1)
  listLlmAccounts: () => request("/api/llm-accounts"),
  createLlmAccount: (payload) =>
    request("/api/llm-accounts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateLlmAccount: (id, payload) =>
    request(`/api/llm-accounts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteLlmAccount: (id) =>
    request(`/api/llm-accounts/${id}`, {
      method: "DELETE",
    }),
  // Quản lý nhiều tài khoản ElevenLabs (API key mã hóa AES-GCM trong D1)
  listElevenLabsAccounts: () => request("/api/elevenlabs-accounts"),
  createElevenLabsAccount: (payload) =>
    request("/api/elevenlabs-accounts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateElevenLabsAccount: (id, payload) =>
    request(`/api/elevenlabs-accounts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteElevenLabsAccount: (id) =>
    request(`/api/elevenlabs-accounts/${id}`, {
      method: "DELETE",
    }),
  // Quản lý nhiều tài khoản Cloudflare (token mã hóa AES-GCM trong D1)
  listCfAccounts: () => request("/api/cf-accounts"),
  createCfAccount: (payload) =>
    request("/api/cf-accounts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCfAccount: (id, payload) =>
    request(`/api/cf-accounts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteCfAccount: (id) =>
    request(`/api/cf-accounts/${id}`, {
      method: "DELETE",
    }),
  // Quản lý nhiều tài khoản Tavily (API key mã hóa AES-GCM trong D1)
  listTavilyAccounts: () => request("/api/tavily-accounts"),
  createTavilyAccount: (payload) =>
    request("/api/tavily-accounts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTavilyAccount: (id, payload) =>
    request(`/api/tavily-accounts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteTavilyAccount: (id) =>
    request(`/api/tavily-accounts/${id}`, {
      method: "DELETE",
    }),
  // Cấu hình Tavily Search & Extract lưu trong D1
  getTavilyConfig: () => request("/api/tavily-config"),
  updateTavilyConfig: (payload) =>
    request("/api/tavily-config", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  // Quản lý phiên bản động cho bảng prompts (Single Source of Truth)
  listPromptsGrouped: () => request("/api/prompts/grouped"),
  publishPromptVersion: (payload) =>
    request("/api/prompts/publish", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  activatePromptVersion: (id) =>
    request(`/api/prompts/activate/${id}`, {
      method: "POST",
    }),
  // Bộ nhớ quy tắc tự học của AI (bảng ai_learnings trong D1)
  listAiLearnings: () => request("/api/ai-learnings"),
  createAiLearning: (payload) =>
    request("/api/ai-learnings", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateAiLearning: (id, payload) =>
    request(`/api/ai-learnings/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteAiLearning: (id) =>
    request(`/api/ai-learnings/${id}`, {
      method: "DELETE",
    }),
  // Theo dõi quota Neurons Cloudflare Workers AI theo ngày UTC
  getAiUsageToday: (hasSecondary = true) =>
    request(`/api/ai-usage/today?has_secondary=${hasSecondary ? "1" : "0"}`),
  logAiUsage: (payload) =>
    request("/api/ai-usage/log", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  // Xem lịch sử snapshot crawl của sản phẩm
  getProductSnapshots: (productId) => request(`/api/products/${productId}/snapshots`),
  // Cấu hình model AI dùng chung lưu trong D1 (bảng ai_config)
  getAiConfig: () => request("/api/ai-config"),
  updateAiConfig: (payload) =>
    request("/api/ai-config", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  // Cấu hình tự động lên lịch 24h lưu trong D1
  getAuto24hConfig: () => request("/api/auto-24h/config"),
  updateAuto24hConfig: (payload) =>
    request("/api/auto-24h/config", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  // Quản lý lịch tự động tạo kịch bản AI
  listSchedules: () => request("/api/ai/schedules"),
  createSchedule: (payload) =>
    request("/api/ai/schedules", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateSchedule: (id, payload) =>
    request(`/api/ai/schedules/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteSchedule: (id) =>
    request(`/api/ai/schedules/${id}`, {
      method: "DELETE",
    }),
  runScheduledNow: (scheduleId = null, options = {}) =>
    request("/api/ai/run-scheduled", {
      method: "POST",
      body: JSON.stringify({
        ...(scheduleId ? { schedule_id: scheduleId } : {}),
        ...(options || {}),
      }),
    }),
  // Phân quyền động cho trợ lý AI (D1: ai_permissions)
  listAiPermissions: () => request("/api/ai-permissions"),
  updateAiPermission: (toolName, payload) =>
    request(`/api/ai-permissions/${encodeURIComponent(toolName)}`, {
      method: "PATCH",
      body: JSON.stringify(payload || {}),
    }),

  // Nhật ký quyết định chung (AI & Người dùng)
  listDecisionLogs: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.target_type) qs.set("target_type", params.target_type);
    if (params.target_id !== undefined && params.target_id !== null && params.target_id !== "") {
      qs.set("target_id", String(params.target_id));
    }
    if (params.actor) qs.set("actor", params.actor);
    if (params.limit) qs.set("limit", String(params.limit));
    const q = qs.toString();
    return request(`/api/ai-decision-logs${q ? `?${q}` : ""}`);
  },
  createDecisionLog: (payload) =>
    request("/api/ai-decision-logs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Nhà cung cấp AI / dịch vụ API tùy biến (tự thêm từ UI) + đa tài khoản
  listCustomProviders: () => request("/api/custom-providers"),
  createCustomProvider: (payload) =>
    request("/api/custom-providers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCustomProvider: (id, payload) =>
    request(`/api/custom-providers/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteCustomProvider: (id) =>
    request(`/api/custom-providers/${id}`, {
      method: "DELETE",
    }),
  listCustomAccounts: (slug) =>
    request(`/api/custom-providers/${encodeURIComponent(slug)}/accounts`),
  createCustomAccount: (slug, payload) =>
    request(`/api/custom-providers/${encodeURIComponent(slug)}/accounts`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCustomAccount: (slug, id, payload) =>
    request(`/api/custom-providers/${encodeURIComponent(slug)}/accounts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteCustomAccount: (slug, id) =>
    request(`/api/custom-providers/${encodeURIComponent(slug)}/accounts/${id}`, {
      method: "DELETE",
    }),

};
