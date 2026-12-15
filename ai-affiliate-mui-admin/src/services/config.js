// URL Cloudflare Worker API kết nối tới database D1 ai_affiliate
export const API_BASE_URL = "https://ai-affiliate-server.xuanloc060393phu.workers.dev";

// URL Cloudflare Worker API riêng biệt dành cho các tính năng AI (Gemini + ElevenLabs)
export const AI_API_BASE_URL =
  import.meta.env.VITE_AI_API_BASE_URL ||
  "https://ai-affiliate-ai-worker.xuanloc060393phu.workers.dev";
