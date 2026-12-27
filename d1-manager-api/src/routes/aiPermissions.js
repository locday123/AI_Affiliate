import { jsonError, jsonOk } from "../lib/response.js";

const ALLOWED_MODES = new Set(["off", "propose", "auto"]);

const DEFAULT_PERMISSIONS = [
  ["list_products", "Đọc danh sách sản phẩm", "Đọc dữ liệu", "auto", null, "Xem danh sách sản phẩm trong D1"],
  ["list_videos", "Đọc danh sách video/kịch bản", "Đọc dữ liệu", "auto", null, "Xem danh sách kịch bản và trạng thái video"],
  ["list_prompts", "Đọc danh sách Prompts", "Đọc dữ liệu", "auto", null, "Xem toàn bộ prompt_key và bản active"],
  ["get_active_prompt", "Đọc Prompt đang bật", "Đọc dữ liệu", "auto", null, "Xem nội dung System Prompt đang active"],
  ["get_prompt_versions", "Đọc lịch sử Prompt", "Đọc dữ liệu", "auto", null, "Xem các phiên bản v1, v2... để so sánh hoặc rollback"],
  ["list_rules", "Đọc quy tắc tự học", "Đọc dữ liệu", "auto", null, "Xem danh sách ai_learnings"],
  ["get_rule", "Đọc chi tiết 1 quy tắc", "Đọc dữ liệu", "auto", null, "Xem nội dung đầy đủ và lịch sử sửa của 1 quy tắc"],
  ["get_tavily_config", "Đọc cấu hình Tavily", "Đọc dữ liệu", "auto", null, "Xem tham số Tavily Search & Extract hiện tại"],
  ["get_decision_logs", "Đọc nhật ký quyết định", "Đọc dữ liệu", "auto", null, "Xem lịch sử hành động chung của AI và Người dùng"],
  ["create_product", "Thêm sản phẩm mới", "Sản phẩm", "propose", 20, "Tạo bản ghi sản phẩm mới trong bảng products"],
  ["update_product", "Cập nhật thông tin sản phẩm", "Sản phẩm", "propose", 30, "Sửa giá, mô tả, danh mục (bỏ qua SP đang locked_by_user)"],
  ["toggle_product_ai", "Bật/tắt tự động AI cho SP", "Sản phẩm", "propose", 30, "Bật hoặc tắt cờ ai_enabled trên sản phẩm"],
  ["delete_product", "Xóa sản phẩm", "Sản phẩm", "off", 0, "Xóa vĩnh viễn sản phẩm khỏi D1"],
  ["run_video_qa", "Chấm điểm QA video", "Video & QA", "auto", 50, "Chấm điểm và bắt cụm từ rủi ro qua /api/ai/qa-video"],
  ["generate_script", "Chạy sinh kịch bản", "Video & QA", "propose", 20, "Gọi AI Worker tạo kịch bản cho video"],
  ["generate_image", "Chạy sinh ảnh cảnh quay", "Video & QA", "propose", 20, "Gọi Cloudflare Workers AI sinh ảnh"],
  ["generate_voice", "Chạy sinh giọng đọc MP3", "Video & QA", "propose", 20, "Gọi TTS tạo audio lời thoại"],
  ["enrich_product", "Chạy Tavily Enrich", "Video & QA", "propose", 20, "Tìm thông tin và ảnh gốc cho sản phẩm"],
  ["delete_video", "Xóa video/kịch bản", "Video & QA", "off", 0, "Xóa vĩnh viễn video khỏi D1"],
  ["publish_prompt", "Xuất bản Prompt v+1", "Prompt & Quy tắc", "propose", 5, "Tạo phiên bản prompt mới và bật active"],
  ["activate_prompt", "Rollback Prompt cũ", "Prompt & Quy tắc", "propose", 5, "Kích hoạt lại phiên bản prompt trước đó"],
  ["create_rule", "Tạo quy tắc tự học", "Prompt & Quy tắc", "propose", 15, "Thêm quy tắc mới vào ai_learnings"],
  ["update_rule", "Cập nhật quy tắc tự học", "Prompt & Quy tắc", "propose", 15, "Gộp/cập nhật nội dung quy tắc đã có"],
  ["reject_rule", "Từ chối quy tắc tự học", "Prompt & Quy tắc", "propose", 15, "Đánh dấu rejected cho quy tắc trùng/mâu thuẫn"],
  ["update_tavily_config", "Cập nhật cấu hình Tavily", "Hệ thống", "propose", 5, "Sửa tham số tìm kiếm/extract Tavily"],
  ["set_autopilot_mode", "Đổi chế độ Auto/Hybrid/Manual", "Hệ thống", "propose", 10, "Thay đổi ai_config.autopilot_mode"],
];

function normMode(raw) {
  const m = String(raw || "propose").trim().toLowerCase();
  return ALLOWED_MODES.has(m) ? m : "propose";
}

function normMaxPerDay(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

export async function ensureAiPermissionsTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ai_permissions (
      tool_name TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      mode TEXT NOT NULL DEFAULT 'propose',
      max_per_day INTEGER,
      description TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();

  const stmt = env.DB.prepare(
    `INSERT OR IGNORE INTO ai_permissions (tool_name, label, category, mode, max_per_day, description)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  await env.DB.batch(DEFAULT_PERMISSIONS.map((row) => stmt.bind(...row)));
}

export async function handleListAiPermissions(env) {
  await ensureAiPermissionsTable(env);
  const { results } = await env.DB.prepare(
    `SELECT tool_name, label, category, mode, max_per_day, description, updated_at
     FROM ai_permissions
     ORDER BY category ASC, tool_name ASC`
  ).all();
  return jsonOk(results || []);
}

export async function handleUpdateAiPermission(env, toolName, body = {}) {
  const cleanName = String(toolName || "").trim();
  if (!cleanName) return jsonError("Thiếu tool_name", 400);

  await ensureAiPermissionsTable(env);
  const current = await env.DB.prepare(
    `SELECT tool_name, label, category, mode, max_per_day, description
     FROM ai_permissions
     WHERE tool_name = ?`
  )
    .bind(cleanName)
    .first();

  if (!current) {
    return jsonError(`Không tìm thấy quyền AI: ${cleanName}`, 404);
  }

  const nextMode = body.mode !== undefined ? normMode(body.mode) : current.mode;
  const nextMax = body.max_per_day !== undefined ? normMaxPerDay(body.max_per_day) : current.max_per_day;
  const nextDesc = body.description !== undefined ? String(body.description || "").trim() : current.description;

  await env.DB.prepare(
    `UPDATE ai_permissions
     SET mode = ?, max_per_day = ?, description = ?, updated_at = datetime('now')
     WHERE tool_name = ?`
  )
    .bind(nextMode, nextMax, nextDesc, cleanName)
    .run();

  const updated = await env.DB.prepare(
    `SELECT tool_name, label, category, mode, max_per_day, description, updated_at
     FROM ai_permissions
     WHERE tool_name = ?`
  )
    .bind(cleanName)
    .first();

  return jsonOk(updated);
}

export async function handleBulkUpdateAiPermissions(env, body = {}) {
  const items = Array.isArray(body?.items) ? body.items : Array.isArray(body) ? body : [];
  if (items.length === 0) {
    return jsonError("Thiếu danh sách items để cập nhật quyền AI", 400);
  }
  await ensureAiPermissionsTable(env);

  const stmt = env.DB.prepare(
    `UPDATE ai_permissions
     SET mode = ?, max_per_day = ?, updated_at = datetime('now')
     WHERE tool_name = ?`
  );
  const batch = [];
  for (const item of items) {
    const cleanName = String(item?.tool_name || "").trim();
    if (!cleanName) continue;
    batch.push(stmt.bind(normMode(item.mode), normMaxPerDay(item.max_per_day), cleanName));
  }
  if (batch.length > 0) {
    await env.DB.batch(batch);
  }
  return handleListAiPermissions(env);
}
