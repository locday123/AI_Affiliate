import { DEFAULT_D1_API_BASE_URL } from "../config.js";

function d1Fetch(env, path, options = {}) {
  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  if (env?.D1_API?.fetch) {
    return env.D1_API.fetch(`https://d1-api.internal${path}`, options);
  }
  return fetch(`${baseUrl}${path}`, options);
}

export async function loadActiveLearnings(env, { scope = "global", productId = null } = {}) {
  try {
    const qs = new URLSearchParams();
    if (scope) qs.set("scope", scope);
    if (productId) qs.set("product_id", String(productId));
    const res = await d1Fetch(env, `/api/ai-learnings/active?${qs.toString()}`, { method: "GET" });
    if (!res.ok) return [];
    const json = await res.json().catch(() => null);
    return Array.isArray(json?.data) ? json.data : [];
  } catch {
    return [];
  }
}

export function formatLearningsBlock(rules, heading = "QUY TẮC TỰ HỌC TỪ D1 (ƯU TIÊN TUÂN THỦ):") {
  const list = (Array.isArray(rules) ? rules : [])
    .map((r) => String(r?.rule_text || "").trim())
    .filter(Boolean);
  if (!list.length) return "";
  return `${heading}\n${list.map((t, i) => `${i + 1}. ${t}`).join("\n")}`;
}

export async function loadActivePromptByKey(env, promptKey) {
  if (!promptKey) return null;
  try {
    const res = await d1Fetch(env, `/api/prompts/active/${encodeURIComponent(promptKey)}`, {
      method: "GET",
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    return json?.success && json?.data ? json.data : null;
  } catch {
    return null;
  }
}
