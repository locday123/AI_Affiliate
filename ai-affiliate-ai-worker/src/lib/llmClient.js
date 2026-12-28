/**
 * Unified OpenAI-compatible chat completions HTTP client
 * with AbortController timeout, Cloudflare AI Gateway auth support,
 * and exponential backoff retry on transient errors (429 / 502 / 503 / 504).
 */

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function buildLlmHeaders({ apiKey, baseUrl, env }) {
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "X-Title": env?.OPENROUTER_APP_NAME || "AI Affiliate Studio",
  };
  if (env?.OPENROUTER_SITE_URL) {
    headers["HTTP-Referer"] = String(env.OPENROUTER_SITE_URL).trim();
  }
  if (String(baseUrl || "").includes("gateway.ai.cloudflare.com")) {
    headers["cf-aig-authorization"] = `Bearer ${String(env?.CF_AIG_TOKEN || apiKey || "").trim()}`;
  }
  return headers;
}

export async function fetchChatCompletion({
  baseUrl,
  apiKey,
  body,
  env = {},
  timeoutMs = 45_000,
  maxRetries = 2,
  baseDelayMs = 600,
  fetchImpl = fetch,
}) {
  const cleanBase = String(baseUrl || "").trim().replace(/\/+$/, "");
  const endpoint = `${cleanBase}/chat/completions`;
  const headers = buildLlmHeaders({ apiKey, baseUrl: cleanBase, env });

  let lastError = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (res.ok) {
        const data = await res.json();
        return { ok: true, status: res.status, data, attempts: attempt + 1 };
      }

      const errText = await res.text().catch(() => "");
      lastError = {
        ok: false,
        status: res.status,
        reason: "llm_http_error",
        detail: `Lỗi LLM API (${res.status}): ${errText.slice(0, 300)}`,
        attempts: attempt + 1,
      };

      if (!RETRYABLE_STATUSES.has(res.status) || attempt === maxRetries) {
        return lastError;
      }
    } catch (err) {
      const isAbort = err?.name === "AbortError";
      lastError = {
        ok: false,
        status: isAbort ? 504 : 502,
        reason: isAbort ? "llm_timeout" : "llm_network_error",
        detail: isAbort
          ? `LLM API timeout sau ${Math.round(timeoutMs / 1000)}s`
          : String(err?.message || err),
        attempts: attempt + 1,
      };
      if (attempt === maxRetries) {
        return lastError;
      }
    } finally {
      clearTimeout(timer);
    }

    const delay = baseDelayMs * Math.pow(2, attempt);
    await sleep(delay);
  }

  return lastError || { ok: false, status: 500, reason: "llm_unknown_error", detail: "Lỗi không xác định" };
}
