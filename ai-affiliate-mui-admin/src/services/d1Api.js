import { API_BASE_URL } from "./config.js";

/**
 * Hàm gọi API dùng chung tới Cloudflare Worker
 */
async function request(path, options = {}) {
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
export const d1Api = {
  list: (resource, limit = 100) => request(`/api/${resource}?limit=${limit}`),
  getById: (resource, id) => request(`/api/${resource}/${id}`),
  create: (resource, payload) =>
    request(`/api/${resource}`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (resource, id, payload) =>
    request(`/api/${resource}/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  remove: (resource, id) =>
    request(`/api/${resource}/${id}`, {
      method: "DELETE",
    }),
};
