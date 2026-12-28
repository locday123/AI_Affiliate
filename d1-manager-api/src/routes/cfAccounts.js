import { logEvent, verifyInternalAuth } from "../lib/auth.js";
import { decryptSecret, encryptSecret, maskToken } from "../lib/crypto.js";
import { jsonError, jsonOk } from "../lib/response.js";

async function ensureCfAccountsTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS cf_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      account_id TEXT NOT NULL UNIQUE,
      token_encrypted TEXT NOT NULL,
      token_hint TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 10,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_main_binding INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_cf_accounts_active_priority
      ON cf_accounts(is_active, priority ASC, id ASC)`
  ).run();
}

function isMissingTable(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return msg.includes("no such table") && msg.includes("cf_accounts");
}

function sanitizeRow(row) {
  return {
    id: row.id,
    label: row.label,
    account_id: row.account_id,
    token_hint: row.token_hint,
    priority: Number(row.priority ?? 10),
    is_active: Number(row.is_active ?? 1) === 1 ? 1 : 0,
    is_main_binding: Number(row.is_main_binding ?? 0) === 1 ? 1 : 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function handleListCfAccounts(env) {
  const runQuery = () =>
    env.DB.prepare(
      `SELECT id, label, account_id, token_hint, priority, is_active, is_main_binding, created_at, updated_at
       FROM cf_accounts
       ORDER BY priority ASC, id ASC`
    ).all();

  try {
    const { results } = await runQuery();
    return jsonOk((results || []).map(sanitizeRow));
  } catch (err) {
    if (isMissingTable(err)) {
      await ensureCfAccountsTable(env);
      return jsonOk([]);
    }
    throw err;
  }
}

export async function handleCreateCfAccount(env, body) {
  const label = String(body?.label || "").trim();
  const accountId = String(body?.account_id || "").trim();
  const apiToken = String(body?.api_token || "").trim();
  const priority = Number.isFinite(Number(body?.priority)) ? Number(body.priority) : 10;
  const isActive = body?.is_active === false || Number(body?.is_active) === 0 ? 0 : 1;
  const isMainBinding = body?.is_main_binding === true || Number(body?.is_main_binding) === 1 ? 1 : 0;

  if (!label || !accountId || !apiToken) {
    return jsonError("Vui lòng nhập đầy đủ Tên gợi nhớ, Account ID và API Token.", 400);
  }
  if (!/^[a-f0-9]{20,40}$/i.test(accountId)) {
    return jsonError("Account ID không hợp lệ (thường là chuỗi 32 ký tự hex).", 400);
  }

  let tokenEncrypted;
  try {
    tokenEncrypted = await encryptSecret(apiToken, env?.CF_TOKEN_ENCRYPTION_KEY);
  } catch (err) {
    return jsonError(err?.message || "Chưa cấu hình CF_TOKEN_ENCRYPTION_KEY.", 400);
  }

  const tokenHint = maskToken(apiToken);
  const runInsert = () =>
    env.DB.prepare(
      `INSERT INTO cf_accounts (label, account_id, token_encrypted, token_hint, priority, is_active, is_main_binding)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(label, accountId, tokenEncrypted, tokenHint, priority, isActive, isMainBinding)
      .run();

  try {
    const info = await runInsert();
    const row = await env.DB.prepare(
      "SELECT id, label, account_id, token_hint, priority, is_active, is_main_binding, created_at, updated_at FROM cf_accounts WHERE id = ?"
    )
      .bind(info?.meta?.last_row_id)
      .first();
    return jsonOk(sanitizeRow(row), 201);
  } catch (err) {
    if (isMissingTable(err)) {
      await ensureCfAccountsTable(env);
      const info = await runInsert();
      const row = await env.DB.prepare(
        "SELECT id, label, account_id, token_hint, priority, is_active, is_main_binding, created_at, updated_at FROM cf_accounts WHERE id = ?"
      )
        .bind(info?.meta?.last_row_id)
        .first();
      return jsonOk(sanitizeRow(row), 201);
    }
    const msg = String(err?.message || "");
    if (msg.toLowerCase().includes("unique")) {
      return jsonError("Account ID này đã tồn tại trong danh sách.", 409);
    }
    throw err;
  }
}

export async function handleUpdateCfAccount(env, id, body) {
  const numericId = Number(id);
  const existing = await env.DB.prepare("SELECT * FROM cf_accounts WHERE id = ?")
    .bind(numericId)
    .first();
  if (!existing) {
    return jsonError(`Không tìm thấy tài khoản #${numericId}`, 404);
  }

  const label = body?.label !== undefined ? String(body.label).trim() : existing.label;
  const accountId =
    body?.account_id !== undefined ? String(body.account_id).trim() : existing.account_id;
  const priority =
    body?.priority !== undefined && Number.isFinite(Number(body.priority))
      ? Number(body.priority)
      : existing.priority;
  const isActive =
    body?.is_active !== undefined
      ? body.is_active === false || Number(body.is_active) === 0
        ? 0
        : 1
      : existing.is_active;
  const isMainBinding =
    body?.is_main_binding !== undefined
      ? body.is_main_binding === true || Number(body.is_main_binding) === 1
        ? 1
        : 0
      : existing.is_main_binding;

  let tokenEncrypted = existing.token_encrypted;
  let tokenHint = existing.token_hint;
  if (body?.api_token && String(body.api_token).trim()) {
    const newToken = String(body.api_token).trim();
    try {
      tokenEncrypted = await encryptSecret(newToken, env?.CF_TOKEN_ENCRYPTION_KEY);
    } catch (err) {
      return jsonError(err?.message || "Chưa cấu hình CF_TOKEN_ENCRYPTION_KEY.", 400);
    }
    tokenHint = maskToken(newToken);
  }

  await env.DB.prepare(
    `UPDATE cf_accounts
     SET label = ?, account_id = ?, token_encrypted = ?, token_hint = ?,
         priority = ?, is_active = ?, is_main_binding = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(label, accountId, tokenEncrypted, tokenHint, priority, isActive, isMainBinding, numericId)
    .run();

  const updated = await env.DB.prepare(
    "SELECT id, label, account_id, token_hint, priority, is_active, is_main_binding, created_at, updated_at FROM cf_accounts WHERE id = ?"
  )
    .bind(numericId)
    .first();
  return jsonOk(sanitizeRow(updated));
}

export async function handleDeleteCfAccount(env, id) {
  const numericId = Number(id);
  await env.DB.prepare("DELETE FROM cf_accounts WHERE id = ?").bind(numericId).run();
  return jsonOk({ deleted: true, id: numericId });
}

/**
 * Endpoint nội bộ chỉ dành cho ai-affiliate-ai-worker (bắt buộc header X-Internal-Key)
 */
export async function handleInternalListCfAccounts(request, env) {
  const authCheck = verifyInternalAuth(request, env);
  if (!authCheck.ok) {
    return jsonError("Unauthorized internal access", 401);
  }
  if (authCheck.usedLegacyKey) {
    logEvent("warn", "legacy_internal_key_used", { route: request.url });
  }

  const runQuery = () =>
    env.DB.prepare(
      `SELECT id, label, account_id, token_encrypted, token_hint, priority, is_active, is_main_binding
       FROM cf_accounts
       WHERE is_active = 1
       ORDER BY priority ASC, id ASC`
    ).all();

  let results = [];
  try {
    const res = await runQuery();
    results = res?.results || [];
  } catch (err) {
    if (isMissingTable(err)) {
      await ensureCfAccountsTable(env);
      return jsonOk([]);
    }
    throw err;
  }

  const decrypted = [];
  for (const row of results) {
    try {
      const apiToken = await decryptSecret(row.token_encrypted, String(env?.CF_TOKEN_ENCRYPTION_KEY || "").trim());
      decrypted.push({
        id: row.id,
        account_label: `d1_${row.id}`,
        label: row.label,
        account_id: row.account_id,
        api_token: apiToken,
        token_hint: row.token_hint,
        priority: Number(row.priority ?? 10),
        is_main_binding: Number(row.is_main_binding ?? 0) === 1,
      });
    } catch (err) {
      logEvent("error", "decrypt_secret_failed", { table: "cf_accounts", account_id: row?.id, error: String(err?.message || err) });
    }
  }
  return jsonOk(decrypted);
}
