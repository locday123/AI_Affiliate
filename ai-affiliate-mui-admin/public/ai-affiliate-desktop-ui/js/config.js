// Endpoint mặc định dùng chung với ai-affiliate-mui-admin (UI v57)
// Có thể ghi đè tạm trên từng trình duyệt qua cửa sổ ⚙️ Cài đặt (localStorage)
export const DEFAULT_ENDPOINTS = {
  API_BASE_URL: "https://ai-affiliate-server.xuanloc060393phu.workers.dev",
  AI_API_BASE_URL: "https://ai-affiliate-ai-worker.xuanloc060393phu.workers.dev",
};

const EP_KEY = "aff_desk_endpoints_v1";

export function getEndpoints() {
  try {
    const saved = JSON.parse(localStorage.getItem(EP_KEY) || "{}");
    return {
      API_BASE_URL: String(saved.API_BASE_URL || DEFAULT_ENDPOINTS.API_BASE_URL).replace(/\/+$/, ""),
      AI_API_BASE_URL: String(saved.AI_API_BASE_URL || DEFAULT_ENDPOINTS.AI_API_BASE_URL).replace(/\/+$/, ""),
    };
  } catch {
    return { ...DEFAULT_ENDPOINTS };
  }
}

export function saveEndpoints(next) {
  const clean = {
    API_BASE_URL: String(next.API_BASE_URL || DEFAULT_ENDPOINTS.API_BASE_URL).trim().replace(/\/+$/, ""),
    AI_API_BASE_URL: String(next.AI_API_BASE_URL || DEFAULT_ENDPOINTS.AI_API_BASE_URL).trim().replace(/\/+$/, ""),
  };
  try { localStorage.setItem(EP_KEY, JSON.stringify(clean)); } catch {}
  return clean;
}

export const DESKTOP_UI_VERSION = "v0.1.0-desktop";
