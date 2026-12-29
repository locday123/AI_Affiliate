import {
  handleCrudCreate,
  handleCrudDelete,
  handleCrudGetById,
  handleCrudList,
  handleCrudUpdate,
} from "./lib/crud.js";
import { handleOptions, jsonError, jsonOk, withCors } from "./lib/response.js";
import { createRequestId, logEvent, verifyAdminAuth } from "./lib/auth.js";
import { handleCleanupLogs } from "./routes/maintenance.js";
import {
  handleAppendProductImage,
  handleCrawlerUpsertProduct,
  handleGetProductHashtags,
  handleGetProductImages,
  handleSyncProductHashtags,
  handleSyncProductImages,
} from "./routes/products.js";
import { handleGetVideoImages, handleSyncVideoImages } from "./routes/videoImages.js";
import { handleGetAiUsageToday, handleLogAiUsage } from "./routes/aiUsage.js";
import { handleGetAiConfig, handleInternalGetAiConfig, handleUpdateAiConfig } from "./routes/aiConfig.js";
import { handleGetTavilyConfig, handleUpdateTavilyConfig } from "./routes/tavilyConfig.js";
import { handleCreateDecisionLog, handleListDecisionLogs } from "./routes/decisionLogs.js";
import { handleGetSystemMap, handleReadTable, handleSaveUiSystemMap } from "./routes/systemMap.js";
import { handleDeleteAiTool, handleListAiTools, handleUpdateAiTool, handleUpsertAiTool } from "./routes/aiTools.js";
import { handleBulkUpdateAiPermissions, handleListAiPermissions, handleUpdateAiPermission } from "./routes/aiPermissions.js";
import {
  handleCreateAiLearning,
  handleDeleteAiLearning,
  handleListActiveAiLearnings,
  handleListAiLearnings,
  handleUpdateAiLearning,
} from "./routes/aiLearnings.js";
import {
  handleCreateLlmAccount,
  handleDeleteLlmAccount,
  handleInternalListLlmAccounts,
  handleListLlmAccounts,
  handleUpdateLlmAccount,
} from "./routes/llmAccounts.js";
import {
  handleCreateElevenLabsAccount,
  handleDeleteElevenLabsAccount,
  handleInternalListElevenLabsAccounts,
  handleListElevenLabsAccounts,
  handleUpdateElevenLabsAccount,
} from "./routes/elevenlabsAccounts.js";
import {
  handleCreateCustomAccount,
  handleCreateCustomProvider,
  handleDeleteCustomAccount,
  handleDeleteCustomProvider,
  handleInternalListCustomProviders,
  handleListCustomAccounts,
  handleListCustomProviders,
  handleUpdateCustomAccount,
  handleUpdateCustomProvider,
} from "./routes/customProviders.js";
import {
  handleCreateTavilyAccount,
  handleDeleteTavilyAccount,
  handleInternalListTavilyAccounts,
  handleListTavilyAccounts,
  handleUpdateTavilyAccount,
} from "./routes/tavilyAccounts.js";
import { getMigrationsStatus, runAutoMigrations } from "./lib/autoMigrate.js";
import {
  handleCreateCfAccount,
  handleDeleteCfAccount,
  handleInternalListCfAccounts,
  handleListCfAccounts,
  handleUpdateCfAccount,
} from "./routes/cfAccounts.js";
import {
  handleActivePromptByKey,
  handleActivatePromptVersion,
  handleListPromptsGrouped,
  handlePublishPromptVersion,
} from "./routes/prompts.js";
import { handleUploadAudioFromUrl, handleUploadImageFromUrl, handleUploadProductImage } from "./routes/upload.js";
import {
  handleCreateSchedule,
  handleDeleteSchedule,
  handleGetAuto24hConfig,
  handleRunSchedulesNow,
  handleSchedulesList,
  handleUpdateAuto24hConfig,
  handleUpdateSchedule,
  runScheduledAiScripts,
} from "./routes/schedules.js";

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runScheduledAiScripts(env));
  },

  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return handleOptions(request, env);
    }

    const requestId = createRequestId();
    const startedAt = Date.now();
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    const isPublicHealth = path === "/" || path === "/api/health";
    const isInternalRoute = path.endsWith("/internal");

    if (!isPublicHealth && !isInternalRoute) {
      const auth = verifyAdminAuth(request, env);
      if (!auth.ok) {
        logEvent("warn", "admin_auth_rejected", { request_id: requestId, method: request.method, path, mode: auth.mode });
        return jsonError("Không có quyền truy cập API (thiếu hoặc sai ADMIN_API_KEY).", 401, { request, env });
      }
    }

    try {
      // Tự động chạy các file SQL migration mới (chỉ chạy 1 lần mỗi isolate, bỏ qua file đã áp dụng)
      await runAutoMigrations(env);

      // Kiểm tra sức khỏe API
      if (path === "/" || path === "/api/health") {
        return jsonOk({
          service: "ai-affiliate-server",
          database: "ai_affiliate",
          version: "v39",
        });
      }

      // Kiểm tra trạng thái & ép chạy lại SQL migrations trong D1
      if (path === "/api/admin/migrations" && request.method === "GET") {
        const status = await getMigrationsStatus(env);
        return jsonOk(status);
      }
      if (path === "/api/admin/migrate" && request.method === "POST") {
        const result = await runAutoMigrations(env, { force: true });
        return jsonOk(result);
      }
      if (path === "/api/admin/cleanup-logs" && request.method === "POST") {
        let body = {};
        try {
          body = await request.json();
        } catch {
          body = {};
        }
        return handleCleanupLogs(env, body);
      }

      // Cấu hình model AI dùng chung lưu trong D1: GET / PUT / PATCH /api/ai-config
      if (path === "/api/ai-config/internal" && request.method === "GET") {
        return handleInternalGetAiConfig(request, env);
      }
      if (path === "/api/ai-config") {
        if (request.method === "GET") {
          return handleGetAiConfig(env);
        }
        if (request.method === "PUT" || request.method === "PATCH") {
          const body = await request.json();
          return handleUpdateAiConfig(env, body);
        }
      }

      // Cấu hình tự động lên lịch 24h lưu trong D1: GET / PUT / PATCH /api/auto-24h/config
      if (path === "/api/auto-24h/config") {
        if (request.method === "GET") {
          return handleGetAuto24hConfig(env);
        }
        if (request.method === "PUT" || request.method === "PATCH") {
          const body = await request.json();
          return handleUpdateAuto24hConfig(env, body);
        }
      }

      // Chạy ngay các lịch tự động tạo kịch bản AI
      if (path === "/api/ai/run-scheduled" && request.method === "POST") {
        let body = {};
        try {
          body = await request.json();
        } catch {
          body = {};
        }
        return handleRunSchedulesNow(env, body);
      }

      // Quản lý lịch tự động tạo kịch bản AI: GET / POST /api/ai/schedules
      if (path === "/api/ai/schedules") {
        if (request.method === "GET") return handleSchedulesList(env);
        if (request.method === "POST") {
          const body = await request.json();
          return handleCreateSchedule(env, body);
        }
      }

      // Cập nhật / bật tắt / xóa lịch AI: PATCH / PUT / DELETE /api/ai/schedules/:id
      const scheduleItemMatch = path.match(/^\/api\/ai\/schedules\/(\d+)$/);
      if (scheduleItemMatch) {
        const scheduleId = scheduleItemMatch[1];
        if (request.method === "PATCH" || request.method === "PUT") {
          const body = await request.json();
          return handleUpdateSchedule(env, scheduleId, body);
        }
        if (request.method === "DELETE") {
          return handleDeleteSchedule(env, scheduleId);
        }
      }

      // Quản lý nhiều tài khoản LLM (OpenRouter / FreeModel, API key mã hóa AES-GCM trong D1)
      if (path === "/api/llm-accounts/internal" && request.method === "GET") {
        return handleInternalListLlmAccounts(request, env);
      }
      if (path === "/api/llm-accounts") {
        if (request.method === "GET") return handleListLlmAccounts(env);
        if (request.method === "POST") {
          const body = await request.json();
          return handleCreateLlmAccount(env, body);
        }
      }
      const llmAccountMatch = path.match(/^\/api\/llm-accounts\/(\d+)$/);
      if (llmAccountMatch) {
        const llmId = llmAccountMatch[1];
        if (request.method === "PATCH" || request.method === "PUT") {
          const body = await request.json();
          return handleUpdateLlmAccount(env, llmId, body);
        }
        if (request.method === "DELETE") {
          return handleDeleteLlmAccount(env, llmId);
        }
      }

      // Bộ nhớ quy tắc tự học của AI (D1 ai_learnings)
      if (path === "/api/ai-learnings/active" && request.method === "GET") {
        return handleListActiveAiLearnings(env, url);
      }
      if (path === "/api/ai-learnings") {
        if (request.method === "GET") return handleListAiLearnings(env, url);
        if (request.method === "POST") {
          const body = await request.json();
          return handleCreateAiLearning(env, body);
        }
      }
      const aiLearnMatch = path.match(/^\/api\/ai-learnings\/(\d+)$/);
      if (aiLearnMatch) {
        const lid = aiLearnMatch[1];
        if (request.method === "PATCH" || request.method === "PUT") {
          const body = await request.json();
          return handleUpdateAiLearning(env, lid, body);
        }
        if (request.method === "DELETE") {
          return handleDeleteAiLearning(env, lid);
        }
      }

      // Cấu hình Tavily Search & Extract lưu trong D1: GET / PUT / PATCH /api/tavily-config
      if (path === "/api/tavily-config") {
        if (request.method === "GET") return handleGetTavilyConfig(env);
        if (request.method === "PUT" || request.method === "PATCH") {
          const body = await request.json();
          return handleUpdateTavilyConfig(env, body);
        }
      }

      // Quản lý nhà cung cấp AI / dịch vụ API tùy biến (động từ UI) + đa tài khoản mã hóa AES-GCM
      if (path === "/api/custom-providers/internal" && request.method === "GET") {
        return handleInternalListCustomProviders(request, env);
      }
      if (path === "/api/custom-providers") {
        if (request.method === "GET") return handleListCustomProviders(env);
        if (request.method === "POST") {
          const body = await request.json();
          return handleCreateCustomProvider(env, body);
        }
      }
      const customProviderMatch = path.match(/^\/api\/custom-providers\/(\d+)$/);
      if (customProviderMatch) {
        const providerId = customProviderMatch[1];
        if (request.method === "PATCH" || request.method === "PUT") {
          const body = await request.json();
          return handleUpdateCustomProvider(env, providerId, body);
        }
        if (request.method === "DELETE") {
          return handleDeleteCustomProvider(env, providerId);
        }
      }
      const customAccListMatch = path.match(/^\/api\/custom-providers\/([a-z0-9_]+)\/accounts$/);
      if (customAccListMatch) {
        const slug = customAccListMatch[1];
        if (request.method === "GET") return handleListCustomAccounts(env, slug);
        if (request.method === "POST") {
          const body = await request.json();
          return handleCreateCustomAccount(env, slug, body);
        }
      }
      const customAccItemMatch = path.match(/^\/api\/custom-providers\/([a-z0-9_]+)\/accounts\/(\d+)$/);
      if (customAccItemMatch) {
        const [, slug, accId] = customAccItemMatch;
        if (request.method === "PATCH" || request.method === "PUT") {
          const body = await request.json();
          return handleUpdateCustomAccount(env, slug, accId, body);
        }
        if (request.method === "DELETE") {
          return handleDeleteCustomAccount(env, slug, accId);
        }
      }

      // Quản lý nhiều tài khoản Tavily (API key mã hóa AES-GCM trong D1)
      if (path === "/api/tavily-accounts/internal" && request.method === "GET") {
        return handleInternalListTavilyAccounts(request, env);
      }
      if (path === "/api/tavily-accounts") {
        if (request.method === "GET") return handleListTavilyAccounts(env);
        if (request.method === "POST") {
          const body = await request.json();
          return handleCreateTavilyAccount(env, body);
        }
      }
      const tavilyAccountMatch = path.match(/^\/api\/tavily-accounts\/(\d+)$/);
      if (tavilyAccountMatch) {
        const tavilyId = tavilyAccountMatch[1];
        if (request.method === "PATCH" || request.method === "PUT") {
          const body = await request.json();
          return handleUpdateTavilyAccount(env, tavilyId, body);
        }
        if (request.method === "DELETE") {
          return handleDeleteTavilyAccount(env, tavilyId);
        }
      }

      // Quản lý nhiều tài khoản ElevenLabs (API key mã hóa AES-GCM trong D1)
      if (path === "/api/elevenlabs-accounts/internal" && request.method === "GET") {
        return handleInternalListElevenLabsAccounts(request, env);
      }
      if (path === "/api/elevenlabs-accounts") {
        if (request.method === "GET") return handleListElevenLabsAccounts(env);
        if (request.method === "POST") {
          const body = await request.json();
          return handleCreateElevenLabsAccount(env, body);
        }
      }
      const elAccountMatch = path.match(/^\/api\/elevenlabs-accounts\/(\d+)$/);
      if (elAccountMatch) {
        const elId = elAccountMatch[1];
        if (request.method === "PATCH" || request.method === "PUT") {
          const body = await request.json();
          return handleUpdateElevenLabsAccount(env, elId, body);
        }
        if (request.method === "DELETE") {
          return handleDeleteElevenLabsAccount(env, elId);
        }
      }

      // Quản lý nhiều tài khoản Cloudflare (token mã hóa AES-GCM)
      if (path === "/api/cf-accounts/internal" && request.method === "GET") {
        return handleInternalListCfAccounts(request, env);
      }
      if (path === "/api/cf-accounts") {
        if (request.method === "GET") return handleListCfAccounts(env);
        if (request.method === "POST") {
          const body = await request.json();
          return handleCreateCfAccount(env, body);
        }
      }
      const cfAccountItemMatch = path.match(/^\/api\/cf-accounts\/(\d+)$/);
      if (cfAccountItemMatch) {
        const accId = cfAccountItemMatch[1];
        if (request.method === "PATCH" || request.method === "PUT") {
          const body = await request.json();
          return handleUpdateCfAccount(env, accId, body);
        }
        if (request.method === "DELETE") {
          return handleDeleteCfAccount(env, accId);
        }
      }

      // Phân quyền động cho trợ lý AI: GET / PUT /api/ai-permissions | PATCH / PUT /api/ai-permissions/:tool_name
      if (path === "/api/ai-permissions") {
        if (request.method === "GET") return handleListAiPermissions(env);
        if (request.method === "PUT" || request.method === "PATCH") {
          const body = await request.json();
          return handleBulkUpdateAiPermissions(env, body);
        }
      }
      const aiPermMatch = path.match(/^\/api\/ai-permissions\/([a-z0-9_]+)$/i);
      if (aiPermMatch && (request.method === "PUT" || request.method === "PATCH")) {
        const body = await request.json();
        return handleUpdateAiPermission(env, aiPermMatch[1], body);
      }

      // Bản đồ hệ thống động (auto-scan D1 schema, prompts, permissions, UI map)
      if (path === "/api/system-map" && request.method === "GET") {
        return handleGetSystemMap(env);
      }
      if (path === "/api/system-map/ui" && request.method === "POST") {
        const body = await request.json();
        return handleSaveUiSystemMap(env, body);
      }
      if (path === "/api/system-map/query" && request.method === "GET") {
        return handleReadTable(env, url);
      }

      // Đăng ký endpoint động cho AI Orchestrator: /api/ai-tools
      if (path === "/api/ai-tools") {
        if (request.method === "GET") return handleListAiTools(env);
        if (request.method === "POST") {
          const body = await request.json();
          return handleUpsertAiTool(env, body);
        }
      }
      const aiToolMatch = path.match(/^\/api\/ai-tools\/(\d+)$/);
      if (aiToolMatch) {
        const tid = aiToolMatch[1];
        if (request.method === "PUT" || request.method === "PATCH") {
          const body = await request.json();
          return handleUpdateAiTool(env, tid, body);
        }
        if (request.method === "DELETE") return handleDeleteAiTool(env, tid);
      }

      // Nhật ký quyết định chung (AI & Người dùng): GET / POST /api/ai-decision-logs
      if (path === "/api/ai-decision-logs") {
        if (request.method === "GET") return handleListDecisionLogs(env, url);
        if (request.method === "POST") {
          const body = await request.json();
          return handleCreateDecisionLog(env, body);
        }
      }

      // Theo dõi quota Neurons Workers AI theo ngày UTC: GET /api/ai-usage/today | POST /api/ai-usage/log
      if (path === "/api/ai-usage/today" && request.method === "GET") {
        return handleGetAiUsageToday(env, url);
      }
      if (path === "/api/ai-usage/log" && request.method === "POST") {
        const body = await request.json();
        return handleLogAiUsage(env, body);
      }

      // Lưu ảnh AI tạo (URL hoặc base64) lên Cloudinary: POST /api/upload/image-from-url
      if (path === "/api/upload/image-from-url" && request.method === "POST") {
        return handleUploadImageFromUrl(request, env);
      }

      // Lưu audio MP3 (ElevenLabs base64 hoặc URL) lên Cloudinary: POST /api/upload/audio-from-url
      if (path === "/api/upload/audio-from-url" && request.method === "POST") {
        return handleUploadAudioFromUrl(request, env);
      }

      // Upload ảnh sản phẩm lên Cloudinary: POST /api/upload/product-image
      if (path === "/api/upload/product-image" && request.method === "POST") {
        return handleUploadProductImage(request, env);
      }

      // Endpoint dành cho bot crawler đẩy dữ liệu Shopee/TikTok (tự UPSERT + lưu snapshot + tính hot_score)
      if (path === "/api/crawler/products" && request.method === "POST") {
        const body = await request.json();
        return handleCrawlerUpsertProduct(env, body);
      }

      // Quản lý phiên bản động cho bảng prompts (Single Source of Truth)
      if (path === "/api/prompts/grouped" && request.method === "GET") {
        return handleListPromptsGrouped(env);
      }
      if (path === "/api/prompts/publish" && request.method === "POST") {
        const body = await request.json();
        return handlePublishPromptVersion(env, body);
      }
      const activatePromptMatch = path.match(/^\/api\/prompts\/activate\/(\d+)$/);
      if (activatePromptMatch && request.method === "POST") {
        return handleActivatePromptVersion(env, activatePromptMatch[1]);
      }

      // Lấy prompt đang active theo key
      const activePromptMatch = path.match(/^\/api\/prompts\/active\/([^/]+)$/);
      if (activePromptMatch && request.method === "GET") {
        return handleActivePromptByKey(env, decodeURIComponent(activePromptMatch[1]));
      }

      // Quản lý hashtag gắn theo từng sản phẩm: GET / PUT / api/products/:id/hashtags
      const productHashtagsMatch = path.match(/^\/api\/products\/(\d+)\/hashtags$/);
      if (productHashtagsMatch) {
        const productId = productHashtagsMatch[1];
        if (request.method === "GET") {
          return handleGetProductHashtags(env, productId);
        }
        if (request.method === "PUT" || request.method === "POST") {
          const body = await request.json();
          return handleSyncProductHashtags(env, productId, body);
        }
      }

      // Quản lý gallery nhiều ảnh cho sản phẩm: GET / PUT /api/products/:id/images
      // Quản lý gallery nhiều ảnh cảnh quay cho video/kịch bản: GET / PUT /api/videos/:id/images
      const videoImagesMatch = path.match(/^\/api\/videos\/(\d+)\/images$/);
      if (videoImagesMatch) {
        const videoId = videoImagesMatch[1];
        if (request.method === "GET") {
          return handleGetVideoImages(env, videoId);
        }
        if (request.method === "PUT") {
          const body = await request.json();
          return handleSyncVideoImages(env, videoId, body);
        }
      }

      if (path === "/api/product_images" && request.method === "POST") {
        const body = await request.json();
        return handleAppendProductImage(env, body?.product_id, body);
      }
      const productImagesMatch = path.match(/^\/api\/products\/(\d+)\/images$/);
      if (productImagesMatch) {
        const productId = productImagesMatch[1];
        if (request.method === "GET") {
          return handleGetProductImages(env, productId);
        }
        if (request.method === "POST") {
          const body = await request.json();
          if (Array.isArray(body?.images)) return handleSyncProductImages(env, productId, body);
          return handleAppendProductImage(env, productId, body);
        }
        if (request.method === "PUT") {
          const body = await request.json();
          return handleSyncProductImages(env, productId, body);
        }
      }

      // Lấy lịch sử snapshot của 1 sản phẩm: GET /api/products/:id/snapshots
      const productSnapshotsMatch = path.match(/^\/api\/products\/(\d+)\/snapshots$/);
      if (productSnapshotsMatch && request.method === "GET") {
        const productId = Number(productSnapshotsMatch[1]);
        const { results } = await env.DB.prepare(
          "SELECT * FROM product_snapshots WHERE product_id = ? ORDER BY crawled_at DESC, id DESC LIMIT 60"
        )
          .bind(productId)
          .all();
        return jsonOk(results || []);
      }

      // CRUD chuẩn cho /api/:table và /api/:table/:id
      const itemMatch = path.match(/^\/api\/([a-z_]+)\/(\d+)$/);
      if (itemMatch) {
        const [, table, id] = itemMatch;
        if (request.method === "GET") return handleCrudGetById(env, table, id);
        if (request.method === "PATCH" || request.method === "PUT") {
          const body = await request.json();
          return handleCrudUpdate(env, table, id, body);
        }
        if (request.method === "DELETE") return handleCrudDelete(env, table, id);
      }

      const listMatch = path.match(/^\/api\/([a-z_]+)$/);
      if (listMatch) {
        const [, table] = listMatch;
        if (request.method === "GET") return handleCrudList(env, table, url);
        if (request.method === "POST") {
          const body = await request.json();
          return handleCrudCreate(env, table, body);
        }
      }

      return jsonError(`Không tìm thấy endpoint: ${request.method} ${path}`, 404);
    } catch (err) {
      logEvent("error", "unhandled_error", {
        request_id: requestId,
        method: request.method,
        path,
        duration_ms: Date.now() - startedAt,
        error: String(err?.message || err),
      });
      return jsonError("Lỗi máy chủ nội bộ", 500, { request, env });
    }
  },
};
