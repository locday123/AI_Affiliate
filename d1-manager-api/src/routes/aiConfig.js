import { logEvent, verifyInternalAuth } from "../lib/auth.js";
import { decryptSecret, encryptSecret, maskToken } from "../lib/crypto.js";
import { jsonError, jsonOk } from "../lib/response.js";

const DEFAULT_AI_CONFIG = {
  id: 1,
  provider: "openrouter",
  base_url: "https://openrouter.ai/api/v1",
  default_model: "google/gemini-3.1-flash-lite",
  image_enhance_model: "google/gemini-3.1-flash-lite",
  image_model: "@cf/black-forest-labs/flux-1-schnell",
  script_model: "",
  smart_model: "",
  autopilot_mode: "hybrid",
};

const ALLOWED_PROVIDERS = new Set(["openrouter"]);
const ALLOWED_AUTOPILOT_MODES = new Set(["full_auto", "hybrid", "manual_only"]);

const EXTRA_KEY_COLUMNS = [
  { name: "requesty_key_encrypted", def: "TEXT" },
  { name: "requesty_key_hint", def: "TEXT" },
  { name: "openrouter_key_encrypted", def: "TEXT" },
  { name: "openrouter_key_hint", def: "TEXT" },
  { name: "script_model", def: "TEXT NOT NULL DEFAULT ''" },
  { name: "smart_model", def: "TEXT NOT NULL DEFAULT ''" },
  { name: "autopilot_mode", def: "TEXT NOT NULL DEFAULT 'hybrid'" },
];

export async function ensureAiConfigTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ai_config (
      id INTEGER PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'openrouter',
      base_url TEXT NOT NULL DEFAULT 'https://openrouter.ai/api/v1',
      default_model TEXT NOT NULL DEFAULT 'google/gemini-3.1-flash-lite',
      image_enhance_model TEXT NOT NULL DEFAULT 'google/gemini-3.1-flash-lite',
      image_model TEXT NOT NULL DEFAULT '@cf/black-forest-labs/flux-1-schnell',
      requesty_key_encrypted TEXT,
      requesty_key_hint TEXT,
      openrouter_key_encrypted TEXT,
      openrouter_key_hint TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();

  try {
    const { results } = await env.DB.prepare("PRAGMA table_info(ai_config)").all();
    const existing = new Set((results || []).map((c) => c.name));
    for (const col of EXTRA_KEY_COLUMNS) {
      if (!existing.has(col.name)) {
        await env.DB.prepare(`ALTER TABLE ai_config ADD COLUMN ${col.name} ${col.def}`).run();
      }
    }
  } catch {
    // Bỏ qua nếu cột vừa được tạo đồng thời
  }

  await env.DB.prepare(
    `INSERT OR IGNORE INTO ai_config (
      id, provider, base_url, default_model, image_enhance_model, image_model
    ) VALUES (
      1, ?, ?, ?, ?, ?
    )`
  )
    .bind(
      DEFAULT_AI_CONFIG.provider,
      DEFAULT_AI_CONFIG.base_url,
      DEFAULT_AI_CONFIG.default_model,
      DEFAULT_AI_CONFIG.image_enhance_model,
      DEFAULT_AI_CONFIG.image_model
    )
    .run();
}

function sanitizePublicRow(row) {
  const src = row || DEFAULT_AI_CONFIG;
  return {
    id: src.id || 1,
    provider: ALLOWED_PROVIDERS.has(String(src.provider || "").trim().toLowerCase()) ? String(src.provider).trim().toLowerCase() : DEFAULT_AI_CONFIG.provider,
    base_url: src.base_url || DEFAULT_AI_CONFIG.base_url,
    default_model: src.default_model || DEFAULT_AI_CONFIG.default_model,
    image_enhance_model: src.image_enhance_model || DEFAULT_AI_CONFIG.image_enhance_model,
    image_model: src.image_model || DEFAULT_AI_CONFIG.image_model,
    script_model: String(src.script_model || "").trim(),
    smart_model: String(src.smart_model || "").trim(),
    autopilot_mode: ALLOWED_AUTOPILOT_MODES.has(String(src.autopilot_mode || "").trim().toLowerCase())
      ? String(src.autopilot_mode).trim().toLowerCase()
      : "hybrid",
    has_openrouter_key: Boolean(src.openrouter_key_encrypted),
    openrouter_key_hint: src.openrouter_key_hint || null,
    updated_at: src.updated_at || null,
  };
}

export async function handleGetAiConfig(env) {
  await ensureAiConfigTable(env);
  const row = await env.DB.prepare(
    `SELECT id, provider, base_url, default_model, image_enhance_model, image_model, script_model, smart_model, autopilot_mode,
            requesty_key_encrypted, requesty_key_hint,
            openrouter_key_encrypted, openrouter_key_hint,
            updated_at
     FROM ai_config
     WHERE id = 1`
  ).first();

  return jsonOk(sanitizePublicRow(row));
}

export async function handleInternalGetAiConfig(request, env) {
  const authCheck = verifyInternalAuth(request, env);
  if (!authCheck.ok) {
    return jsonError("Unauthorized internal access", 401);
  }
  if (authCheck.usedLegacyKey) {
    logEvent("warn", "legacy_internal_key_used", { route: request.url });
  }

  await ensureAiConfigTable(env);
  const row = await env.DB.prepare(
    `SELECT id, provider, base_url, default_model, image_enhance_model, image_model, script_model, smart_model, autopilot_mode,
            requesty_key_encrypted, requesty_key_hint,
            openrouter_key_encrypted, openrouter_key_hint,
            updated_at
     FROM ai_config
     WHERE id = 1`
  ).first();

  const pub = sanitizePublicRow(row);
  let openrouter_api_key = "";

  if (row?.openrouter_key_encrypted) {
    try {
      openrouter_api_key = await decryptSecret(row.openrouter_key_encrypted, String(env?.CF_TOKEN_ENCRYPTION_KEY || "").trim());
    } catch {
      openrouter_api_key = "";
    }
  }

  return jsonOk({
    ...pub,
    openrouter_api_key,
  });
}

export async function handleUpdateAiConfig(env, body = {}) {
  await ensureAiConfigTable(env);

  const current =
    (await env.DB.prepare(
      `SELECT id, provider, base_url, default_model, image_enhance_model, image_model, script_model, smart_model, autopilot_mode,
              requesty_key_encrypted, requesty_key_hint,
              openrouter_key_encrypted, openrouter_key_hint
       FROM ai_config
       WHERE id = 1`
    ).first()) || { ...DEFAULT_AI_CONFIG };

  const providerRaw = body.provider !== undefined ? String(body.provider).trim().toLowerCase() : current.provider;
  const provider = ALLOWED_PROVIDERS.has(providerRaw) ? providerRaw : DEFAULT_AI_CONFIG.provider;

  const autopilotModeRaw = body.autopilot_mode !== undefined ? String(body.autopilot_mode).trim().toLowerCase() : String(current.autopilot_mode || "hybrid").trim().toLowerCase();
  const autopilot_mode = ALLOWED_AUTOPILOT_MODES.has(autopilotModeRaw) ? autopilotModeRaw : "hybrid";

  const baseUrlRaw = body.base_url !== undefined ? String(body.base_url).trim() : current.base_url;
  const base_url = baseUrlRaw.replace(/\/+$/, "") || DEFAULT_AI_CONFIG.base_url;
  if (!/^https?:\/\//i.test(base_url)) {
    return jsonError("base_url phải bắt đầu bằng http:// hoặc https://", 400);
  }

  const default_model =
    body.default_model !== undefined
      ? String(body.default_model).trim() || DEFAULT_AI_CONFIG.default_model
      : current.default_model;

  const image_enhance_model =
    body.image_enhance_model !== undefined
      ? String(body.image_enhance_model).trim() || DEFAULT_AI_CONFIG.image_enhance_model
      : current.image_enhance_model;

  const image_model =
    body.image_model !== undefined
      ? String(body.image_model).trim() || DEFAULT_AI_CONFIG.image_model
      : current.image_model;

  const script_model =
    body.script_model !== undefined
      ? String(body.script_model || "").trim()
      : String(current.script_model || "").trim();

  const smart_model =
    body.smart_model !== undefined
      ? String(body.smart_model || "").trim()
      : String(current.smart_model || "").trim();

  const requesty_key_encrypted = null;
  const requesty_key_hint = null;

  let openrouter_key_encrypted = current.openrouter_key_encrypted || null;
  let openrouter_key_hint = current.openrouter_key_hint || null;
  if (body.clear_openrouter_key === true) {
    openrouter_key_encrypted = null;
    openrouter_key_hint = null;
  } else if (typeof body.openrouter_api_key === "string" && body.openrouter_api_key.trim()) {
    const clean = body.openrouter_api_key.trim();
    openrouter_key_encrypted = await encryptSecret(clean, env?.CF_TOKEN_ENCRYPTION_KEY);
    openrouter_key_hint = maskToken(clean);
  }

  await env.DB.prepare(
    `INSERT INTO ai_config (
       id, provider, base_url, default_model, image_enhance_model, image_model,
       script_model, smart_model, autopilot_mode,
       requesty_key_encrypted, requesty_key_hint,
       openrouter_key_encrypted, openrouter_key_hint,
       updated_at
     ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       provider = excluded.provider,
       base_url = excluded.base_url,
       default_model = excluded.default_model,
       image_enhance_model = excluded.image_enhance_model,
       image_model = excluded.image_model,
       script_model = excluded.script_model,
       smart_model = excluded.smart_model,
       autopilot_mode = excluded.autopilot_mode,
       requesty_key_encrypted = excluded.requesty_key_encrypted,
       requesty_key_hint = excluded.requesty_key_hint,
       openrouter_key_encrypted = excluded.openrouter_key_encrypted,
       openrouter_key_hint = excluded.openrouter_key_hint,
       updated_at = datetime('now')`
  )
    .bind(
      provider,
      base_url,
      default_model,
      image_enhance_model,
      image_model,
      script_model,
      smart_model,
      autopilot_mode,
      requesty_key_encrypted,
      requesty_key_hint,
      openrouter_key_encrypted,
      openrouter_key_hint
    )
    .run();

  const updated = await env.DB.prepare(
    `SELECT id, provider, base_url, default_model, image_enhance_model, image_model, script_model, smart_model, autopilot_mode,
            requesty_key_encrypted, requesty_key_hint,
            openrouter_key_encrypted, openrouter_key_hint,
            updated_at
     FROM ai_config
     WHERE id = 1`
  ).first();

  return jsonOk(sanitizePublicRow(updated));
}
