function resolveAllowedOrigin(request, env) {
  const rawList = String(env?.ALLOWED_ORIGINS || "").trim();
  if (!rawList) return "*";
  const allowlist = rawList
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!allowlist.length) return "*";
  const origin = String(request?.headers?.get?.("Origin") || "").trim();
  if (origin && allowlist.includes(origin)) return origin;
  return allowlist[0];
}

export function applyCorsHeaders(baseHeaders = {}, request = null, env = null) {
  const headers = new Headers(baseHeaders);
  headers.set("Access-Control-Allow-Origin", resolveAllowedOrigin(request, env));
  headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Requested-With, X-Admin-Key, X-Internal-Key"
  );
  headers.set("Access-Control-Max-Age", "86400");
  if (env?.ALLOWED_ORIGINS) {
    headers.set("Vary", "Origin");
  }
  return headers;
}

export function jsonOk(data, status = 200, ctx = null) {
  return new Response(JSON.stringify({ success: true, data }), {
    status,
    headers: applyCorsHeaders(
      { "Content-Type": "application/json; charset=utf-8" },
      ctx?.request,
      ctx?.env
    ),
  });
}

export function jsonError(message, status = 400, ctx = null) {
  return new Response(JSON.stringify({ success: false, error: message }), {
    status,
    headers: applyCorsHeaders(
      { "Content-Type": "application/json; charset=utf-8" },
      ctx?.request,
      ctx?.env
    ),
  });
}

export function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function jsonErrorWithMeta(message, status = 400, extra = {}, ctx = null) {
  return new Response(JSON.stringify({ success: false, error: message, ...extra }), {
    status,
    headers: applyCorsHeaders(
      { "Content-Type": "application/json; charset=utf-8" },
      ctx?.request,
      ctx?.env
    ),
  });
}
