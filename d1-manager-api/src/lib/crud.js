import { jsonResponse, pickFields } from "./response.js";

/**
 * Lấy danh sách bản ghi của một bảng (hỗ trợ phân trang limit/offset và lọc theo status)
 * Ví dụ: GET /api/products?status=new&limit=20&offset=0
 */
export async function listRows(env, url, { table, columns, hasStatus = true }) {
  // Giới hạn tối đa 200 dòng mỗi lần gọi để tránh quá tải
  const limit = Math.min(Number(url.searchParams.get("limit") || 50), 200);
  const offset = Math.max(Number(url.searchParams.get("offset") || 0), 0);
  const status = url.searchParams.get("status");

  let sql = `SELECT * FROM ${table}`;
  const params = [];

  // Nếu bảng có cột status và client truyền ?status=... thì thêm điều kiện lọc
  if (hasStatus && status && columns.includes("status")) {
    sql += " WHERE status = ?";
    params.push(status);
  }

  // Sắp xếp bản ghi mới nhất lên đầu
  sql += " ORDER BY id DESC LIMIT ? OFFSET ?";
  params.push(limit, offset);

  const { results } = await env.DB.prepare(sql).bind(...params).all();
  return jsonResponse({ success: true, count: results.length, data: results });
}

/**
 * Lấy chi tiết 1 bản ghi theo ID
 * Ví dụ: GET /api/products/1
 */
export async function getRowById(env, table, id) {
  const row = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first();
  if (!row) {
    return jsonResponse({ success: false, error: "Không tìm thấy bản ghi" }, 404);
  }
  return jsonResponse({ success: true, data: row });
}

/**
 * Thêm mới 1 bản ghi vào bảng và trả về chính bản ghi vừa tạo
 * Ví dụ: POST /api/products
 */
export async function createRow(env, request, { table, columns }) {
  const body = await request.json();
  const data = pickFields(body, columns);
  const keys = Object.keys(data);

  if (keys.length === 0) {
    return jsonResponse({ success: false, error: "Không có trường dữ liệu hợp lệ để lưu" }, 400);
  }

  const placeholders = keys.map(() => "?").join(", ");
  const values = keys.map((k) => data[k]);
  const sql = `INSERT INTO ${table} (${keys.join(", ")}) VALUES (${placeholders}) RETURNING *`;

  const created = await env.DB.prepare(sql).bind(...values).first();
  return jsonResponse({ success: true, data: created }, 201);
}

/**
 * Cập nhật thông tin 1 bản ghi theo ID và tự động cập nhật thời gian updated_at
 * Ví dụ: PATCH /api/products/1
 */
export async function updateRow(env, request, id, { table, columns, hasUpdatedAt = true }) {
  const body = await request.json();
  const data = pickFields(body, columns);
  const keys = Object.keys(data);

  if (keys.length === 0) {
    return jsonResponse({ success: false, error: "Không có trường dữ liệu hợp lệ để cập nhật" }, 400);
  }

  const setClause = keys.map((k) => `${k} = ?`).join(", ");
  const values = [...keys.map((k) => data[k]), id];

  // Nếu bảng có cột updated_at thì tự cập nhật giờ hiện tại
  const sql = hasUpdatedAt
    ? `UPDATE ${table} SET ${setClause}, updated_at = datetime('now') WHERE id = ? RETURNING *`
    : `UPDATE ${table} SET ${setClause} WHERE id = ? RETURNING *`;

  const updated = await env.DB.prepare(sql).bind(...values).first();
  if (!updated) {
    return jsonResponse({ success: false, error: "Không tìm thấy bản ghi để cập nhật" }, 404);
  }
  return jsonResponse({ success: true, data: updated });
}

/**
 * Xóa 1 bản ghi theo ID
 * Ví dụ: DELETE /api/products/1
 */
export async function deleteRow(env, table, id) {
  const deleted = await env.DB.prepare(`DELETE FROM ${table} WHERE id = ? RETURNING id`)
    .bind(id)
    .first();
  if (!deleted) {
    return jsonResponse({ success: false, error: "Không tìm thấy bản ghi để xóa" }, 404);
  }
  return jsonResponse({ success: true, deleted_id: deleted.id });
}
