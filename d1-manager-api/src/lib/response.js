// Cấu hình header CORS để cho phép giao diện web (Frontend) gọi API này từ domain khác
export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

/**
 * Hàm đóng gói dữ liệu trả về dạng JSON chuẩn cho toàn bộ API
 * @param {object} payload - Dữ liệu muốn trả về client
 * @param {number} status - Mã HTTP status (200: thành công, 400: lỗi dữ liệu, 404: không thấy, 500: lỗi server)
 */
export function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

/**
 * Lọc chỉ giữ lại những cột hợp lệ được phép ghi vào database
 * Giúp tránh lỗi SQL khi client gửi thừa trường dữ liệu lạ
 */
export function pickFields(body, allowedColumns) {
  return Object.fromEntries(
    Object.entries(body || {}).filter(([key]) => allowedColumns.includes(key))
  );
}
