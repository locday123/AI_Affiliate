import { DEFAULT_D1_API_BASE_URL } from "../config.js";

const CACHE_TTL_MS = 30_000;
let cachedMap = null;
let cachedAt = 0;

export async function loadAiPermissionsMap(env, { bypassCache = false } = {}) {
  const now = Date.now();
  if (!bypassCache && cachedMap && now - cachedAt < CACHE_TTL_MS) {
    return cachedMap;
  }

  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  const path = "/api/ai-permissions";
  const map = new Map();

  try {
    const res = env?.D1_API?.fetch
      ? await env.D1_API.fetch(`https://d1-api.internal${path}`, { method: "GET" })
      : await fetch(`${baseUrl}${path}`, { method: "GET" });

    if (!res.ok) return map;
    const json = await res.json();
    const rows = Array.isArray(json?.data) ? json.data : [];
    for (const row of rows) {
      const name = String(row?.tool_name || "").trim();
      if (!name) continue;
      map.set(name, {
        tool_name: name,
        label: row.label || name,
        category: row.category || "general",
        mode: String(row.mode || "propose").trim().toLowerCase(),
        max_per_day: row.max_per_day ?? null,
      });
    }
    cachedMap = map;
    cachedAt = now;
  } catch {
    // Fallback an toàn: trả Map rỗng (orchestrator giữ hành vi mặc định)
  }

  return map;
}

export function mapOrchestratorToolToPermissionKey(toolName) {
  const raw = String(toolName || "").trim();
  const map = {
    propose_create_rule: "create_rule",
    propose_update_rule: "update_rule",
    propose_reject_rule: "reject_rule",
    propose_publish_prompt: "publish_prompt",
    propose_activate_prompt: "activate_prompt",
    propose_update_tavily_config: "update_tavily_config",
  };
  return map[raw] || raw;
}
