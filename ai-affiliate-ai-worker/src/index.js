import {
  WORKER_VERSION,
  DEFAULT_OPENROUTER_MODEL,
  DEFAULT_ELEVENLABS_VOICE_ID,
} from "./config.js";
import { applyCorsHeaders, jsonOk, jsonError } from "./lib/response.js";
import { loadAiConfig } from "./lib/aiConfig.js";
import { handleGenerateScript } from "./routes/script.js";
import { handleGenerateImage } from "./routes/image.js";
import { handleGenerateVoice } from "./routes/voice.js";
import { handleGetCfUsage, handleGetElevenLabsUsage, handleGetTavilyUsage, handleTestTavilyAccount } from "./routes/usage.js";
import { handleLookupReleaseDate } from "./routes/releaseDate.js";
import { handleEnrichProduct } from "./routes/enrichProduct.js";
import { handleReflectLearnings, handleCheckLearningConflicts, handleCompileLearningsPrompt, handleChatLearningCoach } from "./routes/learnings.js";
import { handleOrchestrate } from "./routes/orchestrator.js";

function detectActiveProvider(env, aiConfig) {
  const hasOr = Boolean(aiConfig?.openrouter_api_key || aiConfig?.has_openrouter_key || env?.OPENROUTER_API_KEY);
  if (hasOr) return "openrouter";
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
      const aiConfig = await loadAiConfig(env, { bypassCache: url.searchParams.get("refresh") === "1" });
      return jsonOk({
        service: "ai-affiliate-ai-worker",
        mode: "modular-ai-api",
        version: WORKER_VERSION,
        ai_provider: detectActiveProvider(env, aiConfig),
        ai_config_source: aiConfig.source,
        ai_config: {
          provider: aiConfig.provider,
          base_url: aiConfig.base_url,
          default_model: aiConfig.default_model,
          image_enhance_model: aiConfig.image_enhance_model,
          image_model: aiConfig.image_model,
          updated_at: aiConfig.updated_at,
        },
        has_openrouter_key: Boolean(aiConfig.openrouter_api_key || aiConfig.has_openrouter_key || env?.OPENROUTER_API_KEY),
        openrouter_model: aiConfig.default_model || DEFAULT_OPENROUTER_MODEL,
        image_provider: "cloudflare-workers-ai",
        has_ai_binding: Boolean(env?.AI),
        has_cf_d1_encryption_key: Boolean(env?.CF_TOKEN_ENCRYPTION_KEY),
        has_elevenlabs_key: Boolean(env?.ELEVENLABS_API_KEY),
        default_voice_id: env?.ELEVENLABS_VOICE_ID || DEFAULT_ELEVENLABS_VOICE_ID,
      });
    }

    if (request.method === "GET" && path === "/api/ai/cf-usage") {
      return handleGetCfUsage(env);
    }

    if (request.method === "GET" && path === "/api/ai/elevenlabs-usage") {
      return handleGetElevenLabsUsage(env);
    }

    if (request.method === "GET" && path === "/api/ai/tavily-usage") {
      return handleGetTavilyUsage(env);
    }

    if (request.method !== "POST") {
      return jsonError("Chỉ hỗ trợ GET /api/health, GET /api/ai/cf-usage, GET /api/ai/elevenlabs-usage, GET /api/ai/tavily-usage và POST /api/ai/*", 405);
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
      if (path === "/api/ai/release-date") {
        return await handleLookupReleaseDate(env, body);
      }
      if (path === "/api/ai/tavily-usage") {
        return await handleTestTavilyAccount(env, body);
      }
      if (path === "/api/ai/enrich-product") {
        return await handleEnrichProduct(env, body);
      }
      if (path === "/api/ai/reflect-learnings") {
        return await handleReflectLearnings(env, body);
      }
      if (path === "/api/ai/check-learning-conflicts") {
        return await handleCheckLearningConflicts(env);
      }
      if (path === "/api/ai/compile-learnings-prompt") {
        return await handleCompileLearningsPrompt(env, body);
      }
      if (path === "/api/ai/chat-learning-coach") {
        return await handleChatLearningCoach(env, body);
      }
      if (path === "/api/ai/orchestrate") {
        return await handleOrchestrate(env, body);
      }
      return jsonError(`Không tìm thấy endpoint AI: ${path}`, 404);
    } catch (err) {
      return jsonError(err?.message || "Lỗi xử lý AI Worker", 500);
    }
  },
};
