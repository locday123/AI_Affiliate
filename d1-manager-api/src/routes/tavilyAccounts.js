import { logEvent, verifyInternalAuth } from "../lib/auth.js";
import { decryptSecret, encryptSecret, maskToken } from "../lib/crypto.js";
import { jsonError, jsonOk } from "../lib/response.js";

const ALLOWED_SEARCH_DEPTHS = new Set(["basic", "advanced"]);

function normSearchDepth(raw) {
  const v = String(raw || "basic").trim().toLowerCase();
  return ALLOWED_SEARCH_DEPTHS.has(v) ? v : "basic";
}

async function ensureTavilyAccountsTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS tavily_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      search_depth TEXT NOT NULL DEFAULT 'basic',
      key_encrypted TEXT NOT NULL,
      key_hint TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 10,
      is_active INTEGER NOT NULL DEFAULT 1,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_tavily_accounts_active_priority
      ON tavily_accounts(is_active, priority ASC, id ASC)`
  ).run();
}

function sanitizeRow(row) {
  return {
    id: row.id,
    label: row.label,
    search_depth: normSearchDepth(row.search_depth),
    key_hint: row.key_hint,
    priority: Number(row.priority ?? 10),
    is_active: Number(row.is_active ?? 1) === 1 ? 1 : 0,
    note: String(row.note || ""),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function handleListTavilyAccounts(env) {
  await ensureTavilyAccountsTable(env);
  const { results } = await env.DB.prepare(
    `SELECT id, label, search_depth, key_hint, priority, is_active, note, created_at, updated_at
     FROM tavily_accounts
     ORDER BY priority ASC, id ASC`
  ).all();
  return jsonOk((results || []).map(sanitizeRow));
}

export async function handleInternalListTavilyAccounts(request, env) {
  const authCheck = verifyInternalAuth(request, env);
  if (!authCheck.ok) {
    return jsonError("Unauthorized internal access", 401);
  }
  if (authCheck.usedLegacyKey) {
    logEvent("warn", "legacy_internal_key_used", { route: request.url });
  }

  await ensureTavilyAccountsTable(env);
  const { results } = await env.DB.prepare(
    `SELECT id, label, search_depth, key_encrypted, key_hint, priority, is_active, note
     FROM tavily_accounts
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
        search_depth: normSearchDepth(row.search_depth),
        api_key: apiKey,
        key_hint: row.key_hint,
        priority: Number(row.priority ?? 10),
        note: String(row.note || ""),
      });
    } catch (err) {
      logEvent("error", "decrypt_secret_failed", { table: "tavily_accounts", account_id: row?.id, error: String(err?.message || err) });
    }
  }
  return jsonOk(items);
}

export async function handleCreateTavilyAccount(env, body = {}) {
  await ensureTavilyAccountsTable(env);

  const label = String(body.label || "").trim();
  const search_depth = normSearchDepth(body.search_depth);
  const rawKey = String(body.api_key || "").trim();
  const priority = Number.isFinite(Number(body.priority)) ? Math.round(Number(body.priority)) : 10;
  const is_active = body.is_active === false || Number(body.is_active) === 0 ? 0 : 1;
  const note = String(body.note || "").trim();

  if (!label) return jsonError("Thiếu tên gợi nhớ tài khoản (label).", 400);
  if (!rawKey) return jsonError("Thiếu Tavily API Key (api_key).", 400);

  const key_encrypted = await encryptSecret(rawKey, env?.CF_TOKEN_ENCRYPTION_KEY);
  const key_hint = maskToken(rawKey);

  const res = await env.DB.prepare(
    `INSERT INTO tavily_accounts (label, search_depth, key_encrypted, key_hint, priority, is_active, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
  )
    .bind(label, search_depth, key_encrypted, key_hint, priority, is_active, note)
    .run();

  const created = await env.DB.prepare(
    `SELECT id, label, search_depth, key_hint, priority, is_active, note, created_at, updated_at
     FROM tavily_accounts
     WHERE id = ?`
  )
    .bind(res.meta?.last_row_id)
    .first();

  return jsonOk(sanitizeRow(created), 201);
}

export async function handleUpdateTavilyAccount(env, idParam, body = {}) {
  await ensureTavilyAccountsTable(env);
  const id = Number(idParam);
  if (!id) return jsonError("ID tài khoản không hợp lệ.", 400);

  const current = await env.DB.prepare(
    `SELECT id, label, search_depth, key_encrypted, key_hint, priority, is_active, note
     FROM tavily_accounts
     WHERE id = ?`
  )
    .bind(id)
    .first();
  if (!current) return jsonError(`Không tìm thấy tài khoản Tavily #${id}.`, 404);

  const label = body.label !== undefined ? String(body.label).trim() || current.label : current.label;
  const search_depth =
    body.search_depth !== undefined ? normSearchDepth(body.search_depth) : normSearchDepth(current.search_depth);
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
  const note = body.note !== undefined ? String(body.note).trim() : String(current.note || "");

  let key_encrypted = current.key_encrypted;
  let key_hint = current.key_hint;
  if (typeof body.api_key === "string" && body.api_key.trim()) {
    const rawKey = body.api_key.trim();
    key_encrypted = await encryptSecret(rawKey, env?.CF_TOKEN_ENCRYPTION_KEY);
    key_hint = maskToken(rawKey);
  }

  await env.DB.prepare(
    `UPDATE tavily_accounts
     SET label = ?, search_depth = ?, key_encrypted = ?, key_hint = ?, priority = ?, is_active = ?, note = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(label, search_depth, key_encrypted, key_hint, priority, is_active, note, id)
    .run();

  const updated = await env.DB.prepare(
    `SELECT id, label, search_depth, key_hint, priority, is_active, note, created_at, updated_at
     FROM tavily_accounts
     WHERE id = ?`
  )
    .bind(id)
    .first();

  return jsonOk(sanitizeRow(updated));
}

export async function handleDeleteTavilyAccount(env, idParam) {
  await ensureTavilyAccountsTable(env);
  const id = Number(idParam);
  if (!id) return jsonError("ID tài khoản không hợp lệ.", 400);

  await env.DB.prepare("DELETE FROM tavily_accounts WHERE id = ?").bind(id).run();
  return jsonOk({ deleted: true, id });
}
