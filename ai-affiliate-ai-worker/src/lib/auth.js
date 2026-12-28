/**
 * Security, authentication & structured logging helpers for ai-affiliate-ai-worker.
 */

const enc = new TextEncoder();

export function timingSafeEqual(a, b) {
  const bytesA = enc.encode(String(a || ""));
  const bytesB = enc.encode(String(b || ""));
  if (bytesA.length !== bytesB.length || bytesA.length === 0) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

export function createRequestId() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function logEvent(level, event, fields = {}) {
  const payload = {
    ts: new Date().toISOString(),
    service: "ai-affiliate-ai-worker",
    level,
    event,
    ...fields,
  };
  const line = JSON.stringify(payload);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

function extractAdminToken(request) {
  const auth = String(request.headers.get("Authorization") || "").trim();
  if (/^Bearer\s+/i.test(auth)) {
    return auth.replace(/^Bearer\s+/i, "").trim();
  }
  return String(request.headers.get("X-Admin-Key") || "").trim();
}

export function verifyAdminAuth(request, env) {
  const adminKey = String(env?.ADMIN_API_KEY || "").trim();
  const internalKey = String(env?.INTERNAL_SERVICE_KEY || "").trim();
  const requireAuth = String(env?.REQUIRE_ADMIN_AUTH || "").toLowerCase() === "true";
  const trustCfAccess = String(env?.TRUST_CF_ACCESS || "").toLowerCase() === "true";

  if (!adminKey && !requireAuth) {
    return { ok: true, mode: "open_unconfigured" };
  }

  if (trustCfAccess && request.headers.get("Cf-Access-Jwt-Assertion")) {
    return { ok: true, mode: "cf_access" };
  }

  if (internalKey) {
    const providedInternal = String(request.headers.get("X-Internal-Key") || "").trim();
    if (providedInternal && timingSafeEqual(providedInternal, internalKey)) {
      return { ok: true, mode: "internal_service" };
    }
  }

  if (!adminKey) {
    return { ok: false, mode: "missing_server_key" };
  }

  const provided = extractAdminToken(request);
  if (!provided || !timingSafeEqual(provided, adminKey)) {
    return { ok: false, mode: "invalid_token" };
  }

  return { ok: true, mode: "bearer" };
}
