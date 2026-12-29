// Cấu hình endpoints & tham số AI (ưu tiên biến môi trường Vite, fallback mặc định)

const env = import.meta?.env || {};

// URL Cloudflare Worker API kết nối tới database D1 ai_affiliate
export const API_BASE_URL = (
  env.VITE_API_BASE_URL || "https://ai-affiliate-server.xuanloc060393phu.workers.dev"
).replace(/\/+$/, "");

// URL Cloudflare Worker API riêng biệt dành cho các tính năng AI
export const AI_API_BASE_URL = (
  env.VITE_AI_API_BASE_URL || "https://ai-affiliate-ai-worker.xuanloc060393phu.workers.dev"
).replace(/\/+$/, "");

// Voice ID mặc định cấu hình cố định cho ElevenLabs
export const ELEVENLABS_VOICE_ID = env.VITE_ELEVENLABS_VOICE_ID || "EXAVITQu4vr4xnSDxMaL";

// Phiên bản giao diện ai-affiliate-mui-admin
export const ADMIN_VERSION = "v68";

/**
 * Lấy ADMIN_API_KEY từ biến môi trường Vite hoặc localStorage (khi bật auth trên Workers).
 */
export function getAdminApiKey() {
  if (env.VITE_ADMIN_API_KEY) return String(env.VITE_ADMIN_API_KEY).trim();
  try {
    return String(window.localStorage.getItem("ai_affiliate_admin_key") || "").trim();
  } catch {
    return "";
  }
}

export function buildAuthHeaders(extra = {}) {
  const token = getAdminApiKey();
  if (!token) return { ...extra };
  return {
    Authorization: `Bearer ${token}`,
    ...extra,
  };
}
