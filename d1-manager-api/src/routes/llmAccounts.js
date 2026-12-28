import { logEvent, verifyInternalAuth } from "../lib/auth.js";
import { decryptSecret, encryptSecret, maskToken } from "../lib/crypto.js";
import { jsonError, jsonOk } from "../lib/response.js";

const ALLOWED_PROVIDERS = new Set(["openrouter", "freemodel", "cf_gateway"]);

function defaultBaseUrl(provider) {
  if (provider === "freemodel") return "https://freemodel.in/v1";
  if (provider === "cf_gateway") return "https://gateway.ai.cloudflare.com/v1";
  return "https://openrouter.ai/api/v1";
}

async function ensureLlmAccountsTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS llm_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'openrouter',
      base_url TEXT NOT NULL DEFAULT 'https://openrouter.ai/api/v1',
      default_model TEXT,
      key_encrypted TEXT NOT NULL,
      key_hint TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 10,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_llm_accounts_active_priority
      ON llm_accounts(is_active, priority ASC, id ASC)`
  ).run();
}

function sanitizeRow(row) {
  return {
    id: row.id,
    label: row.label,
    provider: row.provider || "openrouter",
    base_url: row.base_url || defaultBaseUrl(row.provider),
    default_model: row.default_model || "",
    key_hint: row.key_hint,
    priority: Number(row.priority ?? 10),
    is_active: Number(row.is_active ?? 1) === 1 ? 1 : 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function handleListLlmAccounts(env) {
  await ensureLlmAccountsTable(env);
  const { results } = await env.DB.prepare(
    `SELECT id, label, provider, base_url, default_model, key_hint, priority, is_active, created_at, updated_at
     FROM llm_accounts
     ORDER BY priority ASC, id ASC`
  ).all();
  return jsonOk((results || []).map(sanitizeRow));
}

export async function handleInternalListLlmAccounts(request, env) {
  const authCheck = verifyInternalAuth(request, env);
  if (!authCheck.ok) {
    return jsonError("Unauthorized internal access", 401);
  }
  if (authCheck.usedLegacyKey) {
    logEvent("warn", "legacy_internal_key_used", { route: request.url });
  }

  await ensureLlmAccountsTable(env);
  const { results } = await env.DB.prepare(
    `SELECT id, label, provider, base_url, default_model, key_encrypted, key_hint, priority, is_active
     FROM llm_accounts
     WHERE is_active = 1
     ORDER BY priority ASC, id ASC`
  ).all();

  const items = [];
  for (const row of results || []) {
    try {
      const apiKey = await decryptSecret(row.key_encrypted, String(env?.CF_TOKEN_ENCRYPTION_KEY || "").trim());
      if (!apiKey) continue;
      items.push({
        id: row.id,
        label: row.label,
        provider: row.provider || "openrouter",
        base_url: row.base_url || defaultBaseUrl(row.provider),
        default_model: row.default_model || "",
        api_key: apiKey,
        key_hint: row.key_hint,
        priority: Number(row.priority ?? 10),
      });
    } catch (err) {
      logEvent("error", "decrypt_secret_failed", { table: "llm_accounts", account_id: row?.id, error: String(err?.message || err) });
    }
  }
  return jsonOk(items);
}

export async function handleCreateLlmAccount(env, body = {}) {
  await ensureLlmAccountsTable(env);

  const label = String(body.label || "").trim();
  const providerRaw = String(body.provider || "openrouter").trim().toLowerCase();
  const provider = ALLOWED_PROVIDERS.has(providerRaw) ? providerRaw : "openrouter";
  const base_url =
    String(body.base_url || defaultBaseUrl(provider)).trim().replace(/\/+$/, "") ||
    defaultBaseUrl(provider);
  const default_model = String(body.default_model || "").trim() || null;
  const rawKey = String(body.api_key || "").trim();
  const priority = Number.isFinite(Number(body.priority)) ? Math.round(Number(body.priority)) : 10;
  const is_active = body.is_active === false || Number(body.is_active) === 0 ? 0 : 1;

  if (!label) return jsonError("Thiếu tên gợi nhớ tài khoản (label).", 400);
  if (!rawKey) return jsonError("Thiếu API Key (api_key).", 400);
  if (!/^https?:\/\//i.test(base_url)) {
    return jsonError("base_url phải bắt đầu bằng http:// hoặc https://", 400);
  }

  const key_encrypted = await encryptSecret(rawKey, env?.CF_TOKEN_ENCRYPTION_KEY);
  const key_hint = maskToken(rawKey);

  const res = await env.DB.prepare(
    `INSERT INTO llm_accounts (label, provider, base_url, default_model, key_encrypted, key_hint, priority, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
  )
    .bind(label, provider, base_url, default_model, key_encrypted, key_hint, priority, is_active)
    .run();

  const created = await env.DB.prepare(
    `SELECT id, label, provider, base_url, default_model, key_hint, priority, is_active, created_at, updated_at
     FROM llm_accounts
     WHERE id = ?`
  )
    .bind(res.meta?.last_row_id)
    .first();

  return jsonOk(sanitizeRow(created), 201);
}

export async function handleUpdateLlmAccount(env, idParam, body = {}) {
  await ensureLlmAccountsTable(env);
  const id = Number(idParam);
  if (!id) return jsonError("ID tài khoản không hợp lệ.", 400);

  const current = await env.DB.prepare(
    `SELECT id, label, provider, base_url, default_model, key_encrypted, key_hint, priority, is_active
     FROM llm_accounts
     WHERE id = ?`
  )
    .bind(id)
    .first();
  if (!current) return jsonError(`Không tìm thấy tài khoản LLM #${id}.`, 404);

  const label = body.label !== undefined ? String(body.label).trim() || current.label : current.label;
  const providerRaw = body.provider !== undefined ? String(body.provider).trim().toLowerCase() : current.provider;
  const provider = ALLOWED_PROVIDERS.has(providerRaw) ? providerRaw : current.provider;
  const base_url =
    body.base_url !== undefined
      ? String(body.base_url).trim().replace(/\/+$/, "") || defaultBaseUrl(provider)
      : current.base_url;
  const default_model =
    body.default_model !== undefined ? String(body.default_model).trim() || null : current.default_model;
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
    `UPDATE llm_accounts
     SET label = ?, provider = ?, base_url = ?, default_model = ?, key_encrypted = ?, key_hint = ?, priority = ?, is_active = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(label, provider, base_url, default_model, key_encrypted, key_hint, priority, is_active, id)
    .run();

  const updated = await env.DB.prepare(
    `SELECT id, label, provider, base_url, default_model, key_hint, priority, is_active, created_at, updated_at
     FROM llm_accounts
     WHERE id = ?`
  )
    .bind(id)
    .first();

  return jsonOk(sanitizeRow(updated));
}

export async function handleDeleteLlmAccount(env, idParam) {
  await ensureLlmAccountsTable(env);
  const id = Number(idParam);
  if (!id) return jsonError("ID tài khoản không hợp lệ.", 400);

  await env.DB.prepare("DELETE FROM llm_accounts WHERE id = ?").bind(id).run();
  return jsonOk({ deleted: true, id });
}
