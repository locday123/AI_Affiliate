import { getEndpoints } from "./config.js";

async function req(base, path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });
  let json = null;
  try { json = await res.json(); } catch {}
  if (!res.ok || (json && json.success === false)) {
    throw new Error((json && json.error) || `HTTP ${res.status}`);
  }
  return json;
}

export const d1Api = {
  list: (resource, limit = 100) => req(getEndpoints().API_BASE_URL, `/api/${resource}?limit=${limit}`),
  create: (resource, payload) =>
    req(getEndpoints().API_BASE_URL, `/api/${resource}`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (resource, id, payload) =>
    req(getEndpoints().API_BASE_URL, `/api/${resource}/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  remove: (resource, id) =>
    req(getEndpoints().API_BASE_URL, `/api/${resource}/${id}`, {
      method: "DELETE",
    }),
};

export const aiApi = {
  health: () => req(getEndpoints().AI_API_BASE_URL, "/api/health"),
  cfUsage: () => req(getEndpoints().AI_API_BASE_URL, "/api/ai/cf-usage"),
  elevenUsage: () => req(getEndpoints().AI_API_BASE_URL, "/api/ai/elevenlabs-usage"),
  generateScript: (payload) =>
    req(getEndpoints().AI_API_BASE_URL, "/api/ai/generate-script", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
