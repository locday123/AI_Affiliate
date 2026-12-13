import { CORS_HEADERS, jsonResponse } from "./lib/response.js";
import { handlePrompts } from "./routes/prompts.js";
import { listRows, getRowById, createRow, updateRow, deleteRow } from "./lib/crud.js";

// Cấu hình danh sách các bảng và các cột được phép thêm/sửa qua API
const TABLE_CONFIGS = {
  products: {
    table: "products",
    columns: [
      "source", "external_id", "source_url", "title", "price", "currency",
      "sales_count", "rating", "description", "highlights_json",
      "media_urls_json", "status", "captured_at",
    ],
    hasStatus: true,
    hasUpdatedAt: true,
  },
  hashtags: {
    table: "hashtags",
    columns: ["tag", "category", "niche", "video_count", "views_count", "growth_score", "is_active"],
    hasStatus: false,
    hasUpdatedAt: true,
  },
  videos: {
    table: "videos",
    columns: [
      "product_id", "prompt_id", "prompt_version", "title_caption", "hook_text",
      "script_body", "cta_text", "selected_hashtags_json", "voice_name",
      "audio_url", "video_url", "thumbnail_url", "duration_sec", "status",
      "error_message", "scheduled_at", "published_at", "tiktok_publish_id",
    ],
    hasStatus: true,
    hasUpdatedAt: true,
  },
  publish_logs: {
    table: "publish_logs",
    columns: [
      "video_id", "attempt_no", "target_platform", "status",
      "request_payload_json", "response_payload_json", "error_detail",
    ],
    hasStatus: false,
    hasUpdatedAt: false,
  },
};

export default {
  async fetch(request, env) {
    // Trả về ngay cho request kiểm tra CORS (Preflight OPTIONS) từ trình duyệt
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // Tách đường dẫn URL theo dạng: /api/<tên_bảng>/<id>/<nhánh_phụ>
    const url = new URL(request.url);
    const [, apiPrefix, resource, id, subPath] = url.pathname.split("/");

    // Nếu truy cập trang gốc "/" thì trả về thông tin kiểm tra trạng thái API
    if (apiPrefix !== "api") {
      return jsonResponse({
        success: true,
        database: "ai_affiliate",
        message: "API quản lý D1 (ai_affiliate) đang hoạt động",
        resources: ["products", "hashtags", "prompts", "videos", "publish_logs"],
      });
    }

    try {
      // Tài nguyên prompts có logic riêng (/api/prompts/active) nên chuyển sang module riêng
      if (resource === "prompts") {
        return await handlePrompts(request, env, url, id, subPath);
      }

      // Kiểm tra xem tên bảng client gọi có nằm trong danh sách cho phép không
      const config = TABLE_CONFIGS[resource];
      if (!config) {
        return jsonResponse({ success: false, error: `Bảng không tồn tại: ${resource}` }, 404);
      }

      // Điều hướng theo phương thức HTTP (GET / POST / PUT / PATCH / DELETE)
      switch (request.method) {
        case "GET":
          return id ? getRowById(env, config.table, id) : listRows(env, url, config);
        case "POST":
          return id
            ? jsonResponse({ success: false, error: "Phương thức không được hỗ trợ" }, 405)
            : createRow(env, request, config);
        case "PUT":
        case "PATCH":
          return id
            ? updateRow(env, request, id, config)
            : jsonResponse({ success: false, error: "Thiếu ID bản ghi cần cập nhật" }, 400);
        case "DELETE":
          return id
            ? deleteRow(env, config.table, id)
            : jsonResponse({ success: false, error: "Thiếu ID bản ghi cần xóa" }, 400);
        default:
          return jsonResponse({ success: false, error: "Phương thức không được hỗ trợ" }, 405);
      }
    } catch (err) {
      // Bắt mọi lỗi hệ thống hoặc lỗi SQL và trả về JSON để dễ debug
      return jsonResponse({ success: false, error: err.message || "Lỗi hệ thống nội bộ" }, 500);
    }
  },
};
