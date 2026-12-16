function buildCorsHeaders() {
  const headers = new Headers();
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  headers.set("Access-Control-Max-Age", "86400");
  return headers;
}

export function jsonOk(data, status = 200, extra = {}) {
  const headers = buildCorsHeaders();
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

export function jsonError(message, status = 400) {
  const headers = buildCorsHeaders();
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

export function handleOptions() {
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(),
  });
}
