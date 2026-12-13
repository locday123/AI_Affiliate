import { API_BASE_URL } from "./config.js";

/**
 * Hàm gọi API dùng chung tới Cloudflare Worker
 * @param {string} path - Đường dẫn endpoint (ví dụ: /api/products?limit=100)
 * @param {object} options - Tùy chọn fetch (method, body, headers...)
 * @param {boolean} isAuthed - Bắt buộc đã đăng nhập trong phiên RAM hiện tại
 */
async function request(path, options = {}, isAuthed = false) {
  if (!isAuthed) {
    throw new Error("Bạn chưa đăng nhập hoặc phiên làm việc đã hết hạn.");
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const json = await res.json();
  if (!res.ok || json.success === false) {
    throw new Error(json.error || `Lỗi HTTP ${res.status}`);
  }
  return json;
}

/**
 * Bộ phương thức thao tác dữ liệu (CRUD) cho các bảng trong D1
 */
export function createD1Api(isAuthed) {
  return {
    list: (resource, limit = 100) => request(`/api/${resource}?limit=${limit}`, {}, isAuthed),
    getById: (resource, id) => request(`/api/${resource}/${id}`, {}, isAuthed),
    create: (resource, payload) =>
      request(
        `/api/${resource}`,
        { method: "POST", body: JSON.stringify(payload) },
        isAuthed
      ),
    update: (resource, id, payload) =>
      request(
        `/api/${resource}/${id}`,
        { method: "PATCH", body: JSON.stringify(payload) },
        isAuthed
      ),
    remove: (resource, id) =>
      request(`/api/${resource}/${id}`, { method: "DELETE" }, isAuthed),
  };
}
