/**
 * Lightweight per-isolate sliding-window rate limiter to protect AI quotas
 * from runaway loops or accidental bursts.
 * Note: for global cross-PoP enforcement, pair with Cloudflare Rate Limiting Rules.
 */

const buckets = new Map();
const MAX_KEYS = 200;

export function checkRateLimit(key, { limit = 60, windowMs = 60_000, now = Date.now() } = {}) {
  const safeKey = String(key || "global");
  const safeLimit = Math.max(1, Number(limit) || 60);
  const safeWindow = Math.max(1000, Number(windowMs) || 60_000);

  if (buckets.size > MAX_KEYS && !buckets.has(safeKey)) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey) buckets.delete(oldestKey);
  }

  const cutoff = now - safeWindow;
  const timestamps = (buckets.get(safeKey) || []).filter((ts) => ts > cutoff);

  if (timestamps.length >= safeLimit) {
    const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + safeWindow - now) / 1000));
    buckets.set(safeKey, timestamps);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  timestamps.push(now);
  buckets.set(safeKey, timestamps);
  return {
    allowed: true,
    remaining: Math.max(0, safeLimit - timestamps.length),
    retryAfterSec: 0,
  };
}

export function resetRateLimits() {
  buckets.clear();
}
