import test from "node:test";
import assert from "node:assert/strict";
import { timingSafeEqual, verifyAdminAuth, verifyInternalAuth } from "../src/lib/auth.js";
import { sanitizeCloudinaryFolder, isAllowedMediaSource } from "../src/routes/upload.js";
import { TABLE_SCHEMAS } from "../src/lib/crud.js";

test("timingSafeEqual handles equal, unequal and empty strings", () => {
  assert.equal(timingSafeEqual("secret-key", "secret-key"), true);
  assert.equal(timingSafeEqual("secret-key", "secret-kez"), false);
  assert.equal(timingSafeEqual("short", "much-longer"), false);
  assert.equal(timingSafeEqual("", ""), false);
});

test("verifyInternalAuth prefers INTERNAL_SERVICE_KEY over CF_TOKEN_ENCRYPTION_KEY", () => {
  const req = new Request("https://example.com/api/ai-config/internal", {
    headers: { "X-Internal-Key": "internal-123" },
  });
  const res = verifyInternalAuth(req, {
    INTERNAL_SERVICE_KEY: "internal-123",
    CF_TOKEN_ENCRYPTION_KEY: "enc-456",
  });
  assert.deepEqual(res, { ok: true, usedLegacyKey: false });

  const legacyReq = new Request("https://example.com/api/ai-config/internal", {
    headers: { "X-Internal-Key": "enc-456" },
  });
  const legacyRes = verifyInternalAuth(legacyReq, {
    CF_TOKEN_ENCRYPTION_KEY: "enc-456",
  });
  assert.deepEqual(legacyRes, { ok: true, usedLegacyKey: true });

  const badRes = verifyInternalAuth(legacyReq, {
    INTERNAL_SERVICE_KEY: "internal-123",
    CF_TOKEN_ENCRYPTION_KEY: "enc-456",
  });
  assert.equal(badRes.ok, false);
});

test("verifyAdminAuth enforces Bearer token when ADMIN_API_KEY is set", () => {
  const openRes = verifyAdminAuth(new Request("https://example.com/api/products"), {});
  assert.equal(openRes.ok, true);
  assert.equal(openRes.mode, "open_unconfigured");

  const denied = verifyAdminAuth(new Request("https://example.com/api/products"), {
    ADMIN_API_KEY: "top-secret",
  });
  assert.equal(denied.ok, false);

  const allowed = verifyAdminAuth(
    new Request("https://example.com/api/products", {
      headers: { Authorization: "Bearer top-secret" },
    }),
    { ADMIN_API_KEY: "top-secret" }
  );
  assert.equal(allowed.ok, true);
  assert.equal(allowed.mode, "bearer");
});

test("sanitizeCloudinaryFolder blocks traversal and injection", () => {
  assert.equal(sanitizeCloudinaryFolder("ai-affiliate/videos"), "ai-affiliate/videos");
  assert.equal(sanitizeCloudinaryFolder("../../etc/passwd", "safe/dir"), "safe/dir");
  assert.equal(sanitizeCloudinaryFolder("a&signature=hack", "safe/dir"), "safe/dir");
  assert.equal(sanitizeCloudinaryFolder("/ai-affiliate/products/"), "ai-affiliate/products");
});

test("isAllowedMediaSource allows only https or matching base64 data URLs", () => {
  assert.equal(isAllowedMediaSource("https://cdn.example.com/a.png", "image"), true);
  assert.equal(isAllowedMediaSource("data:image/png;base64,iVBORw0KGgo=", "image"), true);
  assert.equal(isAllowedMediaSource("http://127.0.0.1/internal", "image"), false);
  assert.equal(isAllowedMediaSource("file:///etc/passwd", "image"), false);
  assert.equal(isAllowedMediaSource("data:audio/mpeg;base64,SUQz", "audio"), true);
  assert.equal(isAllowedMediaSource("javascript:alert(1)", "audio"), false);
});

test("crud TABLE_SCHEMAS whitelists expected core tables", () => {
  assert.ok(TABLE_SCHEMAS.products);
  assert.ok(TABLE_SCHEMAS.prompts);
  assert.ok(TABLE_SCHEMAS.hashtags);
  assert.equal(TABLE_SCHEMAS._app_migrations, undefined);
});
