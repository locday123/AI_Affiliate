/**
 * Security, authentication & structured logging helpers for d1-manager-api.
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
    service: "d1-manager-api",
    level,
    event,
    ...fields,
  };
  const line = JSON.stringify(payload);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

/**
 * Checks X-Internal-Key for service-to-service endpoints (/internal).
 * Prefers dedicated INTERNAL_SERVICE_KEY; falls back to CF_TOKEN_ENCRYPTION_KEY
 * during migration so existing deployments continue working.
 */
export function verifyInternalAuth(request, env) {
  const provided = String(request.headers.get("X-Internal-Key") || "").trim();
  const dedicatedKey = String(env?.INTERNAL_SERVICE_KEY || "").trim();
  const legacyKey = String(env?.CF_TOKEN_ENCRYPTION_KEY || "").trim();

  if (dedicatedKey) {
    return {
      ok: timingSafeEqual(provided, dedicatedKey),
      usedLegacyKey: false,
    };
  }
  if (legacyKey) {
    return {
      ok: timingSafeEqual(provided, legacyKey),
      usedLegacyKey: true,
    };
  }
  return { ok: false, usedLegacyKey: false };
}

/**
 * Extracts bearer token from Authorization header or X-Admin-Key header.
 */
function extractAdminToken(request) {
  const auth = String(request.headers.get("Authorization") || "").trim();
  if (/^Bearer\s+/i.test(auth)) {
    return auth.replace(/^Bearer\s+/i, "").trim();
  }
  return String(request.headers.get("X-Admin-Key") || "").trim();
}

/**
 * Checks admin authorization for public API endpoints.
 * Enforcement mode:
 * - If env.ADMIN_API_KEY is configured: requires matching Bearer token / X-Admin-Key,
 *   OR matching X-Internal-Key (for trusted worker-to-worker calls),
 *   OR Cloudflare Access header (Cf-Access-Jwt-Assertion) when TRUST_CF_ACCESS="true".
 * - If env.ADMIN_API_KEY is NOT configured: allows requests (compatibility mode)
 *   unless REQUIRE_ADMIN_AUTH="true" is set.
 */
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
