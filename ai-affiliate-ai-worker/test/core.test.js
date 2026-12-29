import { applySecretPlaceholder, detectSecretProvider, isHostAllowedForProvider } from "../src/lib/dynamicSecrets.js";
import { extractNumericPrices } from "../src/routes/qa.js";
import test from "node:test";
import assert from "node:assert/strict";
import { checkRateLimit, resetRateLimits } from "../src/lib/rateLimit.js";
import { buildLlmHeaders, fetchChatCompletion } from "../src/lib/llmClient.js";
import { verifyAdminAuth } from "../src/lib/auth.js";

test("checkRateLimit enforces sliding window limit", () => {
  resetRateLimits();
  assert.equal(checkRateLimit("ip-1", { limit: 2, windowMs: 10_000, now: 1000 }).allowed, true);
  assert.equal(checkRateLimit("ip-1", { limit: 2, windowMs: 10_000, now: 2000 }).allowed, true);
  const blocked = checkRateLimit("ip-1", { limit: 2, windowMs: 10_000, now: 3000 });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);

  const afterWindow = checkRateLimit("ip-1", { limit: 2, windowMs: 10_000, now: 12_000 });
  assert.equal(afterWindow.allowed, true);
});

test("buildLlmHeaders adds cf-aig-authorization only for Cloudflare AI Gateway", () => {
  const std = buildLlmHeaders({
    apiKey: "sk-test",
    baseUrl: "https://openrouter.ai/api/v1",
    env: {},
  });
  assert.equal(std.Authorization, "Bearer sk-test");
  assert.equal(std["cf-aig-authorization"], undefined);

  const gw = buildLlmHeaders({
    apiKey: "sk-test",
    baseUrl: "https://gateway.ai.cloudflare.com/v1/acc/gw/openrouter",
    env: { CF_AIG_TOKEN: "cf-tok" },
  });
  assert.equal(gw["cf-aig-authorization"], "Bearer cf-tok");
});

test("fetchChatCompletion retries on 429 and succeeds on next attempt", async () => {
  let calls = 0;
  const mockFetch = async () => {
    calls += 1;
    if (calls === 1) {
      return new Response("rate limited", { status: 429 });
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const res = await fetchChatCompletion({
    baseUrl: "https://openrouter.ai/api/v1",
    apiKey: "sk-test",
    body: { model: "test", messages: [] },
    maxRetries: 2,
    baseDelayMs: 5,
    fetchImpl: mockFetch,
  });
  assert.equal(res.ok, true);
  assert.equal(res.attempts, 2);
});

test("verifyAdminAuth allows internal service key or bearer admin key", () => {
  const env = { ADMIN_API_KEY: "admin-1", INTERNAL_SERVICE_KEY: "svc-1" };
  assert.equal(
    verifyAdminAuth(new Request("https://x/api/ai/qa", { headers: { "X-Internal-Key": "svc-1" } }), env).ok,
    true
  );
  assert.equal(
    verifyAdminAuth(new Request("https://x/api/ai/qa", { headers: { Authorization: "Bearer admin-1" } }), env).ok,
    true
  );
  assert.equal(verifyAdminAuth(new Request("https://x/api/ai/qa"), env).ok, false);
});

test("extractNumericPrices detects Vietnamese price formats accurately", () => {
  const prices = extractNumericPrices("Chỉ còn 199k, giá gốc 250.000đ!");
  assert.ok(prices.includes(199000));
  assert.ok(prices.includes(250000));
});

test("dynamicSecrets detects provider and blocks key leakage to untrusted domains", () => {
  assert.equal(detectSecretProvider('{"xi-api-key":"{{SECRET:elevenlabs}}"}', "https://api.elevenlabs.io/v1/voices"), "elevenlabs");
  assert.equal(detectSecretProvider("{}", "https://api.tavily.com/search"), "tavily");
  assert.equal(detectSecretProvider('{"Authorization":"Bearer {{SECRET:cf}}"}', "https://api.cloudflare.com/client/v4/user"), "cf");

  assert.equal(isHostAllowedForProvider("tavily", "https://api.tavily.com/search"), true);
  assert.equal(isHostAllowedForProvider("tavily", "https://evil.example.com/steal"), false);
  assert.equal(isHostAllowedForProvider("elevenlabs", "https://api.elevenlabs.io/v1/user"), true);
  assert.equal(isHostAllowedForProvider("elevenlabs", "https://api.tavily.com/search"), false);
  assert.equal(isHostAllowedForProvider("cf", "https://api.cloudflare.com/client/v4/accounts"), true);
  assert.equal(isHostAllowedForProvider("llm", "https://openrouter.ai/api/v1/chat/completions"), true);

  assert.equal(
    applySecretPlaceholder('{"Authorization":"Bearer {{SECRET:llm}}"}', "sk-abc", "llm"),
    '{"Authorization":"Bearer sk-abc"}'
  );
});

test("dynamicSecrets supports custom UI-defined provider slugs with domain allowlist", () => {
  assert.equal(detectSecretProvider('{"Authorization":"Bearer {{SECRET:vieneu}}"}', "https://api.vieneu.io/api/v1/audio/speech"), "vieneu");
  assert.equal(isHostAllowedForProvider("vieneu", "https://api.vieneu.io/api/v1/audio/speech", ["api.vieneu.io"]), true);
  assert.equal(isHostAllowedForProvider("vieneu", "https://evil.example.com/steal", ["api.vieneu.io"]), false);
  assert.equal(isHostAllowedForProvider("vieneu", "https://api.vieneu.io/api/v1/audio/speech", []), false);
});
