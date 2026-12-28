import { logEvent, verifyInternalAuth } from "../lib/auth.js";
import { decryptSecret, encryptSecret, maskToken } from "../lib/crypto.js";
import { jsonError, jsonOk } from "../lib/response.js";

const DEFAULT_MODEL_ID = "eleven_multilingual_v2";
const DEFAULT_EVERAI_MODEL_ID = "everai-v1.6";
const ALLOWED_TTS_PROVIDERS = new Set(["elevenlabs", "everai"]);

function normProvider(raw) {
  const v = String(raw || "elevenlabs").trim().toLowerCase();
  return ALLOWED_TTS_PROVIDERS.has(v) ? v : "elevenlabs";
}

function defaultModelFor(provider) {
  return provider === "everai" ? DEFAULT_EVERAI_MODEL_ID : DEFAULT_MODEL_ID;
}

async function ensureElevenLabsAccountsTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS elevenlabs_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'elevenlabs',
      voice_id TEXT NOT NULL,
      model_id TEXT NOT NULL DEFAULT 'eleven_multilingual_v2',
      key_encrypted TEXT NOT NULL,
      key_hint TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 10,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_elevenlabs_accounts_active_priority
      ON elevenlabs_accounts(is_active, priority ASC, id ASC)`
  ).run();
}

function sanitizeRow(row) {
  const provider = normProvider(row.provider);
  return {
    id: row.id,
    label: row.label,
    provider,
    voice_id: row.voice_id,
    model_id: row.model_id || defaultModelFor(provider),
    key_hint: row.key_hint,
    priority: Number(row.priority ?? 10),
    is_active: Number(row.is_active ?? 1) === 1 ? 1 : 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function handleListElevenLabsAccounts(env) {
  await ensureElevenLabsAccountsTable(env);
  const { results } = await env.DB.prepare(
    `SELECT id, label, provider, voice_id, model_id, key_hint, priority, is_active, created_at, updated_at
     FROM elevenlabs_accounts
     ORDER BY priority ASC, id ASC`
  ).all();
  return jsonOk((results || []).map(sanitizeRow));
}

export async function handleInternalListElevenLabsAccounts(request, env) {
  const authCheck = verifyInternalAuth(request, env);
  if (!authCheck.ok) {
    return jsonError("Unauthorized internal access", 401);
  }
  if (authCheck.usedLegacyKey) {
    logEvent("warn", "legacy_internal_key_used", { route: request.url });
  }

  await ensureElevenLabsAccountsTable(env);
  const { results } = await env.DB.prepare(
    `SELECT id, label, provider, voice_id, model_id, key_encrypted, key_hint, priority, is_active
     FROM elevenlabs_accounts
     WHERE is_active = 1
     ORDER BY priority ASC, id ASC`
  ).all();

  const items = [];
  for (const row of results || []) {
    try {
      const apiKey = await decryptSecret(row.key_encrypted, String(env?.CF_TOKEN_ENCRYPTION_KEY || "").trim());
      if (!apiKey) continue;
      const provider = normProvider(row.provider);
      items.push({
        id: row.id,
        label: row.label,
        provider,
        voice_id: row.voice_id,
        model_id: row.model_id || defaultModelFor(provider),
        api_key: apiKey,
        key_hint: row.key_hint,
        priority: Number(row.priority ?? 10),
      });
    } catch (err) {
      logEvent("error", "decrypt_secret_failed", { table: "elevenlabs_accounts", account_id: row?.id, error: String(err?.message || err) });
    }
  }
  return jsonOk(items);
}

export async function handleCreateElevenLabsAccount(env, body = {}) {
  await ensureElevenLabsAccountsTable(env);

  const label = String(body.label || "").trim();
  const provider = normProvider(body.provider);
  const voice_id = String(body.voice_id || "").trim();
  const model_id = String(body.model_id || defaultModelFor(provider)).trim() || defaultModelFor(provider);
  const rawKey = String(body.api_key || "").trim();
  const priority = Number.isFinite(Number(body.priority)) ? Math.round(Number(body.priority)) : 10;
  const is_active = body.is_active === false || Number(body.is_active) === 0 ? 0 : 1;

  if (!label) return jsonError("Thiếu tên gợi nhớ tài khoản (label).", 400);
  if (!voice_id) return jsonError("Thiếu Voice ID (voice_id).", 400);
  if (!rawKey) return jsonError("Thiếu API Key (api_key).", 400);

  const key_encrypted = await encryptSecret(rawKey, env?.CF_TOKEN_ENCRYPTION_KEY);
  const key_hint = maskToken(rawKey);

  const res = await env.DB.prepare(
    `INSERT INTO elevenlabs_accounts (label, provider, voice_id, model_id, key_encrypted, key_hint, priority, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
  )
    .bind(label, provider, voice_id, model_id, key_encrypted, key_hint, priority, is_active)
    .run();

  const created = await env.DB.prepare(
    `SELECT id, label, provider, voice_id, model_id, key_hint, priority, is_active, created_at, updated_at
     FROM elevenlabs_accounts
     WHERE id = ?`
  )
    .bind(res.meta?.last_row_id)
    .first();

  return jsonOk(sanitizeRow(created), 201);
}

export async function handleUpdateElevenLabsAccount(env, idParam, body = {}) {
  await ensureElevenLabsAccountsTable(env);
  const id = Number(idParam);
  if (!id) return jsonError("ID tài khoản không hợp lệ.", 400);

  const current = await env.DB.prepare(
    `SELECT id, label, provider, voice_id, model_id, key_encrypted, key_hint, priority, is_active
     FROM elevenlabs_accounts
     WHERE id = ?`
  )
    .bind(id)
    .first();
  if (!current) return jsonError(`Không tìm thấy tài khoản ElevenLabs #${id}.`, 404);

  const label = body.label !== undefined ? String(body.label).trim() || current.label : current.label;
  const provider = body.provider !== undefined ? normProvider(body.provider) : normProvider(current.provider);
  const voice_id = body.voice_id !== undefined ? String(body.voice_id).trim() || current.voice_id : current.voice_id;
  const model_id = body.model_id !== undefined ? String(body.model_id).trim() || defaultModelFor(provider) : current.model_id;
  const priority =
    body.priority !== undefined && Number.isFinite(Number(body.priority))
      ? Math.round(Number(body.priority))
      : current.priority;
  const is_active =
    body.is_active !== undefined
      ? body.is_active === false || Number(body.is_active) === 0
        ? 0
        : 1
      : current.is_active;

  let key_encrypted = current.key_encrypted;
  let key_hint = current.key_hint;
  if (typeof body.api_key === "string" && body.api_key.trim()) {
    const rawKey = body.api_key.trim();
    key_encrypted = await encryptSecret(rawKey, env?.CF_TOKEN_ENCRYPTION_KEY);
    key_hint = maskToken(rawKey);
  }

  await env.DB.prepare(
    `UPDATE elevenlabs_accounts
     SET label = ?, provider = ?, voice_id = ?, model_id = ?, key_encrypted = ?, key_hint = ?, priority = ?, is_active = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(label, provider, voice_id, model_id, key_encrypted, key_hint, priority, is_active, id)
    .run();

  const updated = await env.DB.prepare(
    `SELECT id, label, provider, voice_id, model_id, key_hint, priority, is_active, created_at, updated_at
     FROM elevenlabs_accounts
     WHERE id = ?`
  )
    .bind(id)
    .first();

  return jsonOk(sanitizeRow(updated));
}

export async function handleDeleteElevenLabsAccount(env, idParam) {
  await ensureElevenLabsAccountsTable(env);
  const id = Number(idParam);
  if (!id) return jsonError("ID tài khoản không hợp lệ.", 400);

  await env.DB.prepare("DELETE FROM elevenlabs_accounts WHERE id = ?").bind(id).run();
  return jsonOk({ deleted: true, id });
}
