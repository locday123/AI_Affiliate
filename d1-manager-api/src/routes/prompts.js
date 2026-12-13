import { jsonResponse } from "../lib/response.js";
import { listRows, getRowById, createRow, updateRow, deleteRow } from "../lib/crud.js";

// Khai báo cấu hình các cột được phép thao tác của bảng prompts
const CONFIG = {
  table: "prompts",
  columns: [
    "prompt_key",
    "name",
    "system_prompt",
    "user_template",
    "model_name",
    "temperature",
    "version",
    "is_active",
  ],
  hasStatus: false,
  hasUpdatedAt: true,
};

/**
 * Bộ xử lý riêng cho tài nguyên /api/prompts
 * Hỗ trợ thêm route đặc biệt: GET /api/prompts/active?key=... để AI lấy prompt đang bật
 */
export async function handlePrompts(request, env, url, id, subPath) {
  // Route riêng: lấy prompt đang active có version cao nhất theo prompt_key
  if (request.method === "GET" && id === "active") {
    const key = url.searchParams.get("key");
    if (!key) {
      return jsonResponse({ success: false, error: "Thiếu tham số query: key" }, 400);
    }

    const prompt = await env.DB.prepare(
      "SELECT * FROM prompts WHERE prompt_key = ? AND is_active = 1 ORDER BY version DESC LIMIT 1"
    )
      .bind(key)
      .first();

    if (!prompt) {
      return jsonResponse({ success: false, error: `Chưa có prompt active cho key: ${key}` }, 404);
    }
    return jsonResponse({ success: true, data: prompt });
  }

  // Không hỗ trợ đường dẫn sâu hơn /api/prompts/:id/...
  if (subPath) {
    return jsonResponse({ success: false, error: "Đường dẫn không tồn tại" }, 404);
  }

  // Điều hướng các thao tác CRUD cơ bản
  switch (request.method) {
    case "GET":
      return id ? getRowById(env, CONFIG.table, id) : listRows(env, url, CONFIG);
    case "POST":
      return id
        ? jsonResponse({ success: false, error: "Phương thức không được hỗ trợ" }, 405)
        : createRow(env, request, CONFIG);
    case "PUT":
    case "PATCH":
      return id
        ? updateRow(env, request, id, CONFIG)
        : jsonResponse({ success: false, error: "Thiếu ID bản ghi cần cập nhật" }, 400);
    case "DELETE":
      return id
        ? deleteRow(env, CONFIG.table, id)
        : jsonResponse({ success: false, error: "Thiếu ID bản ghi cần xóa" }, 400);
    default:
      return jsonResponse({ success: false, error: "Phương thức không được hỗ trợ" }, 405);
  }
}
