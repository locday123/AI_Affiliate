import {
  WORKER_VERSION,
  DEFAULT_REQUESTY_BASE_URL,
  DEFAULT_REQUESTY_MODEL,
  DEFAULT_IMAGE_ENHANCE_MODEL,
  DEFAULT_OPENROUTER_MODEL,
  DEFAULT_CF_IMAGE_MODEL,
  DEFAULT_ELEVENLABS_VOICE_ID,
} from "./config.js";
import { applyCorsHeaders, jsonOk, jsonError } from "./lib/response.js";
import { handleGenerateScript } from "./routes/script.js";
import { handleGenerateImage } from "./routes/image.js";
import { handleGenerateVoice } from "./routes/voice.js";
import { handleGetCfUsage } from "./routes/usage.js";

function detectActiveProvider(env) {
  if (env?.REQUESTY_API_KEY) return "requesty";
  if (env?.OPENROUTER_API_KEY) return "openrouter";
  if (env?.CF_AI_GATEWAY_API_KEY && env?.CF_AI_GATEWAY_ACCOUNT_ID) return "cloudflare-ai-gateway";
  if (env?.CF_TOKEN_ENCRYPTION_KEY) return "cloudflare-ai-gateway-d1";
  return "unconfigured";
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: applyCorsHeaders() });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "GET" && (path === "/" || path === "/api/health")) {
      return jsonOk({
        service: "ai-affiliate-ai-worker",
        mode: "modular-ai-api",
        version: WORKER_VERSION,
        ai_provider: detectActiveProvider(env),
        has_requesty_key: Boolean(env?.REQUESTY_API_KEY),
        requesty_base_url: env?.REQUESTY_BASE_URL || DEFAULT_REQUESTY_BASE_URL,
        requesty_model: env?.REQUESTY_MODEL || DEFAULT_REQUESTY_MODEL,
        requesty_image_enhance_model: env?.REQUESTY_IMAGE_ENHANCE_MODEL || DEFAULT_IMAGE_ENHANCE_MODEL,
        has_openrouter_key: Boolean(env?.OPENROUTER_API_KEY),
        openrouter_model: env?.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
        image_provider: "cloudflare-workers-ai",
        has_ai_binding: Boolean(env?.AI),
        has_cf_ai_gateway_key: Boolean(env?.CF_AI_GATEWAY_API_KEY),
        has_cf_ai_gateway_account_id: Boolean(env?.CF_AI_GATEWAY_ACCOUNT_ID),
        cf_ai_gateway_id: env?.CF_AI_GATEWAY_ID || null,
        has_cf_d1_encryption_key: Boolean(env?.CF_TOKEN_ENCRYPTION_KEY),
        cf_image_model: env?.CF_IMAGE_MODEL || DEFAULT_CF_IMAGE_MODEL,
        has_elevenlabs_key: Boolean(env?.ELEVENLABS_API_KEY),
        default_voice_id: env?.ELEVENLABS_VOICE_ID || DEFAULT_ELEVENLABS_VOICE_ID,
      });
    }

    if (request.method === "GET" && path === "/api/ai/cf-usage") {
      return handleGetCfUsage(env);
    }

    if (request.method !== "POST") {
      return jsonError("Chỉ hỗ trợ GET /api/health, GET /api/ai/cf-usage và POST /api/ai/*", 405);
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      return jsonError("Payload JSON không hợp lệ", 400);
    }

    try {
      if (path === "/api/ai/generate-script") {
        return await handleGenerateScript(env, body);
      }
      if (path === "/api/ai/generate-voice") {
        return await handleGenerateVoice(env, body);
      }
      if (path === "/api/ai/generate-image") {
        return await handleGenerateImage(env, body);
      }
      return jsonError(`Không tìm thấy endpoint AI: ${path}`, 404);
    } catch (err) {
      return jsonError(err?.message || "Lỗi xử lý AI Worker", 500);
    }
  },
};
