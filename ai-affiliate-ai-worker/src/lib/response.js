export function applyCorsHeaders(baseHeaders = {}) {
  const headers = new Headers(baseHeaders);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  headers.set("Access-Control-Max-Age", "86400");
  return headers;
}

export function jsonOk(data, status = 200) {
  return new Response(JSON.stringify({ success: true, data }), {
    status,
    headers: applyCorsHeaders({
      "Content-Type": "application/json; charset=utf-8",
    }),
  });
}

export function jsonError(message, status = 400) {
  return new Response(JSON.stringify({ success: false, error: message }), {
    status,
    headers: applyCorsHeaders({
      "Content-Type": "application/json; charset=utf-8",
    }),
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

export function jsonErrorWithMeta(message, status = 400, extra = {}) {
  return new Response(JSON.stringify({ success: false, error: message, ...extra }), {
    status,
    headers: applyCorsHeaders({
      "Content-Type": "application/json; charset=utf-8",
    }),
  });
}
