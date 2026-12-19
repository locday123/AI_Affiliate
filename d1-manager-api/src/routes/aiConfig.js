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

export async function ensureAiConfigTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ai_config (
      id INTEGER PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'requesty',
      base_url TEXT NOT NULL DEFAULT 'https://router.us.requesty.ai/v1',
      default_model TEXT NOT NULL DEFAULT 'google/gemini-4-hydrogen',
      image_enhance_model TEXT NOT NULL DEFAULT 'google/gemini-3.1-flash-lite',
      image_model TEXT NOT NULL DEFAULT '@cf/black-forest-labs/flux-1-schnell',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();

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

export async function handleGetAiConfig(env) {
  await ensureAiConfigTable(env);
  const row = await env.DB.prepare(
    `SELECT id, provider, base_url, default_model, image_enhance_model, image_model, updated_at
     FROM ai_config
     WHERE id = 1`
  ).first();

  return jsonOk(row || { ...DEFAULT_AI_CONFIG });
}

export async function handleUpdateAiConfig(env, body = {}) {
  await ensureAiConfigTable(env);

  const current =
    (await env.DB.prepare(
      `SELECT id, provider, base_url, default_model, image_enhance_model, image_model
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

  await env.DB.prepare(
    `INSERT INTO ai_config (id, provider, base_url, default_model, image_enhance_model, image_model, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       provider = excluded.provider,
       base_url = excluded.base_url,
       default_model = excluded.default_model,
       image_enhance_model = excluded.image_enhance_model,
       image_model = excluded.image_model,
       updated_at = datetime('now')`
  )
    .bind(provider, base_url, default_model, image_enhance_model, image_model)
    .run();

  const updated = await env.DB.prepare(
    `SELECT id, provider, base_url, default_model, image_enhance_model, image_model, updated_at
     FROM ai_config
     WHERE id = 1`
  ).first();

  return jsonOk(updated);
}
