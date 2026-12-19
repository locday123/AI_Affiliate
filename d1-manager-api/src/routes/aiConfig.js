import { decryptSecret, encryptSecret, maskToken } from "../lib/crypto.js";
import { jsonError, jsonOk } from "../lib/response.js";

const DEFAULT_AI_CONFIG = {
  id: 1,
  provider: "requesty",
  base_url: "https://router.us.requesty.ai/v1",
  default_model: "google/gemini-4-hydrogen",
  image_enhance_model: "google/gemini-3.1-flash-lite",
  image_model: "@cf/black-forest-labs/flux-1-schnell",
};

const ALLOWED_PROVIDERS = new Set(["requesty", "openrouter", "cf-gateway"]);

const EXTRA_KEY_COLUMNS = [
  { name: "requesty_key_encrypted", def: "TEXT" },
  { name: "requesty_key_hint", def: "TEXT" },
  { name: "openrouter_key_encrypted", def: "TEXT" },
  { name: "openrouter_key_hint", def: "TEXT" },
];

export async function ensureAiConfigTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ai_config (
      id INTEGER PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'requesty',
      base_url TEXT NOT NULL DEFAULT 'https://router.us.requesty.ai/v1',
      default_model TEXT NOT NULL DEFAULT 'google/gemini-4-hydrogen',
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
    provider: src.provider || DEFAULT_AI_CONFIG.provider,
    base_url: src.base_url || DEFAULT_AI_CONFIG.base_url,
    default_model: src.default_model || DEFAULT_AI_CONFIG.default_model,
    image_enhance_model: src.image_enhance_model || DEFAULT_AI_CONFIG.image_enhance_model,
    image_model: src.image_model || DEFAULT_AI_CONFIG.image_model,
    has_requesty_key: Boolean(src.requesty_key_encrypted),
    requesty_key_hint: src.requesty_key_hint || null,
    has_openrouter_key: Boolean(src.openrouter_key_encrypted),
    openrouter_key_hint: src.openrouter_key_hint || null,
    updated_at: src.updated_at || null,
  };
}

export async function handleGetAiConfig(env) {
  await ensureAiConfigTable(env);
  const row = await env.DB.prepare(
    `SELECT id, provider, base_url, default_model, image_enhance_model, image_model,
            requesty_key_encrypted, requesty_key_hint,
            openrouter_key_encrypted, openrouter_key_hint,
            updated_at
     FROM ai_config
     WHERE id = 1`
  ).first();

  return jsonOk(sanitizePublicRow(row));
}

export async function handleInternalGetAiConfig(request, env) {
  const internalKey = String(request.headers.get("X-Internal-Key") || "").trim();
  const expectedKey = String(env?.CF_TOKEN_ENCRYPTION_KEY || "").trim();
  if (!expectedKey || internalKey !== expectedKey) {
    return jsonError("Unauthorized internal access", 401);
  }

  await ensureAiConfigTable(env);
  const row = await env.DB.prepare(
    `SELECT id, provider, base_url, default_model, image_enhance_model, image_model,
            requesty_key_encrypted, requesty_key_hint,
            openrouter_key_encrypted, openrouter_key_hint,
            updated_at
     FROM ai_config
     WHERE id = 1`
  ).first();

  const pub = sanitizePublicRow(row);
  let requesty_api_key = "";
  let openrouter_api_key = "";

  if (row?.requesty_key_encrypted) {
    try {
      requesty_api_key = await decryptSecret(row.requesty_key_encrypted, expectedKey);
    } catch {
      requesty_api_key = "";
    }
  }
  if (row?.openrouter_key_encrypted) {
    try {
      openrouter_api_key = await decryptSecret(row.openrouter_key_encrypted, expectedKey);
    } catch {
      openrouter_api_key = "";
    }
  }

  return jsonOk({
    ...pub,
    requesty_api_key,
    openrouter_api_key,
  });
}

export async function handleUpdateAiConfig(env, body = {}) {
  await ensureAiConfigTable(env);

  const current =
    (await env.DB.prepare(
      `SELECT id, provider, base_url, default_model, image_enhance_model, image_model,
              requesty_key_encrypted, requesty_key_hint,
              openrouter_key_encrypted, openrouter_key_hint
       FROM ai_config
       WHERE id = 1`
    ).first()) || { ...DEFAULT_AI_CONFIG };

  const providerRaw = body.provider !== undefined ? String(body.provider).trim().toLowerCase() : current.provider;
  const provider = ALLOWED_PROVIDERS.has(providerRaw) ? providerRaw : current.provider;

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

  let requesty_key_encrypted = current.requesty_key_encrypted || null;
  let requesty_key_hint = current.requesty_key_hint || null;
  if (body.clear_requesty_key === true) {
    requesty_key_encrypted = null;
    requesty_key_hint = null;
  } else if (typeof body.requesty_api_key === "string" && body.requesty_api_key.trim()) {
    const clean = body.requesty_api_key.trim();
    requesty_key_encrypted = await encryptSecret(clean, env?.CF_TOKEN_ENCRYPTION_KEY);
    requesty_key_hint = maskToken(clean);
  }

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
       requesty_key_encrypted, requesty_key_hint,
       openrouter_key_encrypted, openrouter_key_hint,
       updated_at
     ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       provider = excluded.provider,
       base_url = excluded.base_url,
       default_model = excluded.default_model,
       image_enhance_model = excluded.image_enhance_model,
       image_model = excluded.image_model,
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
      requesty_key_encrypted,
      requesty_key_hint,
      openrouter_key_encrypted,
      openrouter_key_hint
    )
    .run();

  const updated = await env.DB.prepare(
    `SELECT id, provider, base_url, default_model, image_enhance_model, image_model,
            requesty_key_encrypted, requesty_key_hint,
            openrouter_key_encrypted, openrouter_key_hint,
            updated_at
     FROM ai_config
     WHERE id = 1`
  ).first();

  return jsonOk(sanitizePublicRow(updated));
}
