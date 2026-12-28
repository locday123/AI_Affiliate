function resolveAllowedOrigin(request, env) {
  const rawList = String(env?.ALLOWED_ORIGINS || "").trim();
  if (!rawList) return "*";

  const allowlist = rawList
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!allowlist.length) return "*";

  const origin = String(request?.headers?.get?.("Origin") || "").trim();
  if (origin && allowlist.includes(origin)) {
    return origin;
  }
  return allowlist[0];
}

function buildCorsHeaders(request = null, env = null) {
  const headers = new Headers();
  headers.set("Access-Control-Allow-Origin", resolveAllowedOrigin(request, env));
  headers.set("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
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

export function jsonOk(data, status = 200, extra = {}, ctx = null) {
  const headers = buildCorsHeaders(ctx?.request, ctx?.env);
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(
    JSON.stringify({
      success: true,
      data,
      ...extra,
    }),
    {
      status,
      headers,
    }
  );
}

export function jsonError(message, status = 400, ctx = null) {
  const headers = buildCorsHeaders(ctx?.request, ctx?.env);
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(
    JSON.stringify({
      success: false,
      error: message,
    }),
    {
      status,
      headers,
    }
  );
}

export function handleOptions(request = null, env = null) {
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(request, env),
  });
}

export function withCors(response, request, env) {
  const cors = buildCorsHeaders(request, env);
  const headers = new Headers(response.headers);
  for (const [k, v] of cors.entries()) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
