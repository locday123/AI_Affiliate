import { logEvent, verifyInternalAuth } from "../lib/auth.js";
import { decryptSecret, encryptSecret, maskToken } from "../lib/crypto.js";
import { jsonError, jsonOk } from "../lib/response.js";

const RESERVED_SLUGS = new Set(["tavily", "elevenlabs", "cf", "llm"]);
const ALLOWED_CATEGORIES = new Set(["llm", "tts", "image", "video", "search", "other"]);
const ALLOWED_AUTH_TYPES = new Set(["bearer", "header", "none"]);

function normSlug(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

function normCategory(raw) {
  const v = String(raw || "other").trim().toLowerCase();
  return ALLOWED_CATEGORIES.has(v) ? v : "other";
}

function normAuthType(raw) {
  const v = String(raw || "bearer").trim().toLowerCase();
  return ALLOWED_AUTH_TYPES.has(v) ? v : "bearer";
}

function extractHost(urlStr) {
  try {
    const u = new URL(String(urlStr || "").trim());
    return u.hostname.toLowerCase();
  } catch {
    return "";
  }
}

function normAllowedDomains(raw, baseUrl = "") {
  const parts = String(raw || "")
    .split(/[\s,;]+/)
    .map((s) => s.trim().toLowerCase())
    .map((s) => (s.includes("://") ? extractHost(s) : s.replace(/^\*\./, "")))
    .filter(Boolean);
  const baseHost = extractHost(baseUrl);
  if (baseHost && !parts.includes(baseHost)) {
    parts.unshift(baseHost);
  }
  return [...new Set(parts)].join(",");
}

async function ensureCustomProviderTables(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS custom_ai_providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'other',
      base_url TEXT NOT NULL DEFAULT '',
      allowed_domains TEXT NOT NULL DEFAULT '',
      auth_type TEXT NOT NULL DEFAULT 'bearer',
      auth_header TEXT NOT NULL DEFAULT 'Authorization',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 100,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_custom_ai_providers_active_sort
      ON custom_ai_providers(is_active, sort_order ASC, id ASC)`
  ).run();
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS custom_ai_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider_slug TEXT NOT NULL,
      label TEXT NOT NULL,
      key_encrypted TEXT NOT NULL,
      key_hint TEXT NOT NULL,
      base_url TEXT NOT NULL DEFAULT '',
      default_model TEXT NOT NULL DEFAULT '',
      priority INTEGER NOT NULL DEFAULT 10,
      is_active INTEGER NOT NULL DEFAULT 1,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_custom_ai_accounts_slug_active_priority
      ON custom_ai_accounts(provider_slug, is_active, priority ASC, id ASC)`
  ).run();
}

function sanitizeProvider(row, accountCount = 0, activeAccountCount = 0) {
  return {
    id: row.id,
    slug: row.slug,
    display_name: row.display_name,
    category: normCategory(row.category),
    base_url: String(row.base_url || ""),
    allowed_domains: String(row.allowed_domains || ""),
    auth_type: normAuthType(row.auth_type),
    auth_header: String(row.auth_header || "Authorization"),
    is_active: Number(row.is_active ?? 1) === 1 ? 1 : 0,
    sort_order: Number(row.sort_order ?? 100),
    note: String(row.note || ""),
    account_count: Number(accountCount ?? row.account_count ?? 0),
    active_account_count: Number(activeAccountCount ?? row.active_account_count ?? 0),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function sanitizeAccount(row) {
  return {
    id: row.id,
    provider_slug: row.provider_slug,
    label: row.label,
    key_hint: row.key_hint,
    base_url: String(row.base_url || ""),
    default_model: String(row.default_model || ""),
    priority: Number(row.priority ?? 10),
    is_active: Number(row.is_active ?? 1) === 1 ? 1 : 0,
    note: String(row.note || ""),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function handleListCustomProviders(env) {
  await ensureCustomProviderTables(env);
  const { results } = await env.DB.prepare(
    `SELECT p.*,
      COUNT(a.id) AS account_count,
      SUM(CASE WHEN a.is_active = 1 THEN 1 ELSE 0 END) AS active_account_count
     FROM custom_ai_providers p
     LEFT JOIN custom_ai_accounts a ON a.provider_slug = p.slug
     GROUP BY p.id
     ORDER BY p.sort_order ASC, p.id ASC`
  ).all();
  return jsonOk((results || []).map((r) => sanitizeProvider(r, r.account_count, r.active_account_count)));
}

export async function handleCreateCustomProvider(env, body = {}) {
  await ensureCustomProviderTables(env);
  const display_name = String(body.display_name || "").trim();
  const slug = normSlug(body.slug || display_name);
  if (!display_name) return jsonError("Thiếu tên hiển thị (display_name).", 400);
  if (!slug || slug.length < 2) return jsonError("Slug không hợp lệ (chỉ dùng a-z, 0-9, _).", 400);
  if (RESERVED_SLUGS.has(slug)) {
    return jsonError(`Slug "${slug}" trùng với provider hệ thống. Vui lòng chọn slug khác.`, 409);
  }

  const existing = await env.DB.prepare(`SELECT id FROM custom_ai_providers WHERE slug = ?`).bind(slug).first();
  if (existing) {
    return jsonError(`Provider với slug "${slug}" đã tồn tại.`, 409);
  }

  const category = normCategory(body.category);
  const base_url = String(body.base_url || "").trim().replace(/\/+$/, "");
  const allowed_domains = normAllowedDomains(body.allowed_domains, base_url);
  const auth_type = normAuthType(body.auth_type);
  const auth_header = String(body.auth_header || (auth_type === "bearer" ? "Authorization" : "X-API-Key")).trim() || "Authorization";
  const is_active = body.is_active === false || Number(body.is_active) === 0 ? 0 : 1;
  const sort_order = Number.isFinite(Number(body.sort_order)) ? Math.round(Number(body.sort_order)) : 100;
  const note = String(body.note || "").trim();

  const res = await env.DB.prepare(
    `INSERT INTO custom_ai_providers
      (slug, display_name, category, base_url, allowed_domains, auth_type, auth_header, is_active, sort_order, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
  )
    .bind(slug, display_name, category, base_url, allowed_domains, auth_type, auth_header, is_active, sort_order, note)
    .run();

  const created = await env.DB.prepare(`SELECT * FROM custom_ai_providers WHERE id = ?`)
    .bind(res.meta?.last_row_id)
    .first();
  return jsonOk(sanitizeProvider(created, 0, 0), 201);
}

export async function handleUpdateCustomProvider(env, id, body = {}) {
  await ensureCustomProviderTables(env);
  const existing = await env.DB.prepare(`SELECT * FROM custom_ai_providers WHERE id = ?`).bind(id).first();
  if (!existing) return jsonError("Không tìm thấy provider tùy biến.", 404);

  const display_name = body.display_name !== undefined ? String(body.display_name || "").trim() : existing.display_name;
  if (!display_name) return jsonError("Tên hiển thị không được để trống.", 400);

  const category = body.category !== undefined ? normCategory(body.category) : existing.category;
  const base_url = body.base_url !== undefined ? String(body.base_url || "").trim().replace(/\/+$/, "") : existing.base_url;
  const allowed_domains =
    body.allowed_domains !== undefined || body.base_url !== undefined
      ? normAllowedDomains(body.allowed_domains !== undefined ? body.allowed_domains : existing.allowed_domains, base_url)
      : existing.allowed_domains;
  const auth_type = body.auth_type !== undefined ? normAuthType(body.auth_type) : existing.auth_type;
  const auth_header = body.auth_header !== undefined ? String(body.auth_header || "").trim() || "Authorization" : existing.auth_header;
  const is_active =
    body.is_active !== undefined ? (body.is_active === false || Number(body.is_active) === 0 ? 0 : 1) : existing.is_active;
  const sort_order =
    body.sort_order !== undefined && Number.isFinite(Number(body.sort_order))
      ? Math.round(Number(body.sort_order))
      : existing.sort_order;
  const note = body.note !== undefined ? String(body.note || "").trim() : existing.note;

  await env.DB.prepare(
    `UPDATE custom_ai_providers
     SET display_name = ?, category = ?, base_url = ?, allowed_domains = ?, auth_type = ?, auth_header = ?,
         is_active = ?, sort_order = ?, note = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(display_name, category, base_url, allowed_domains, auth_type, auth_header, is_active, sort_order, note, id)
    .run();

  const updated = await env.DB.prepare(
    `SELECT p.*,
      COUNT(a.id) AS account_count,
      SUM(CASE WHEN a.is_active = 1 THEN 1 ELSE 0 END) AS active_account_count
     FROM custom_ai_providers p
     LEFT JOIN custom_ai_accounts a ON a.provider_slug = p.slug
     WHERE p.id = ?
     GROUP BY p.id`
  )
    .bind(id)
    .first();
  return jsonOk(sanitizeProvider(updated, updated?.account_count, updated?.active_account_count));
}

export async function handleDeleteCustomProvider(env, id) {
  await ensureCustomProviderTables(env);
  const existing = await env.DB.prepare(`SELECT id, slug FROM custom_ai_providers WHERE id = ?`).bind(id).first();
  if (!existing) return jsonError("Không tìm thấy provider tùy biến.", 404);

  await env.DB.prepare(`DELETE FROM custom_ai_accounts WHERE provider_slug = ?`).bind(existing.slug).run();
  await env.DB.prepare(`DELETE FROM custom_ai_providers WHERE id = ?`).bind(id).run();
  return jsonOk({ deleted: true, id: Number(id), slug: existing.slug });
}

export async function handleListCustomAccounts(env, slug) {
  await ensureCustomProviderTables(env);
  const cleanSlug = normSlug(slug);
  if (!cleanSlug) return jsonError("Slug không hợp lệ.", 400);
  const { results } = await env.DB.prepare(
    `SELECT id, provider_slug, label, key_hint, base_url, default_model, priority, is_active, note, created_at, updated_at
     FROM custom_ai_accounts
     WHERE provider_slug = ?
     ORDER BY priority ASC, id ASC`
  )
    .bind(cleanSlug)
    .all();
  return jsonOk((results || []).map(sanitizeAccount));
}

export async function handleCreateCustomAccount(env, slug, body = {}) {
  await ensureCustomProviderTables(env);
  const cleanSlug = normSlug(slug);
  const provider = await env.DB.prepare(`SELECT * FROM custom_ai_providers WHERE slug = ?`).bind(cleanSlug).first();
  if (!provider) return jsonError(`Không tìm thấy provider "${cleanSlug}".`, 404);

  const label = String(body.label || "").trim();
  const rawKey = String(body.api_key || "").trim();
  if (!label) return jsonError("Thiếu tên gợi nhớ tài khoản (label).", 400);
  if (!rawKey && provider.auth_type !== "none") {
    return jsonError("Thiếu API Key (api_key).", 400);
  }

  const key_encrypted = rawKey ? await encryptSecret(rawKey, env?.CF_TOKEN_ENCRYPTION_KEY) : "";
  const key_hint = rawKey ? maskToken(rawKey) : "(no-key)";
  const base_url = String(body.base_url || "").trim().replace(/\/+$/, "");
  const default_model = String(body.default_model || "").trim();
  const priority = Number.isFinite(Number(body.priority)) ? Math.round(Number(body.priority)) : 10;
  const is_active = body.is_active === false || Number(body.is_active) === 0 ? 0 : 1;
  const note = String(body.note || "").trim();

  const res = await env.DB.prepare(
    `INSERT INTO custom_ai_accounts
      (provider_slug, label, key_encrypted, key_hint, base_url, default_model, priority, is_active, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
  )
    .bind(cleanSlug, label, key_encrypted, key_hint, base_url, default_model, priority, is_active, note)
    .run();

  const created = await env.DB.prepare(
    `SELECT id, provider_slug, label, key_hint, base_url, default_model, priority, is_active, note, created_at, updated_at
     FROM custom_ai_accounts WHERE id = ?`
  )
    .bind(res.meta?.last_row_id)
    .first();
  return jsonOk(sanitizeAccount(created), 201);
}

export async function handleUpdateCustomAccount(env, slug, id, body = {}) {
  await ensureCustomProviderTables(env);
  const cleanSlug = normSlug(slug);
  const existing = await env.DB.prepare(
    `SELECT * FROM custom_ai_accounts WHERE id = ? AND provider_slug = ?`
  )
    .bind(id, cleanSlug)
    .first();
  if (!existing) return jsonError("Không tìm thấy tài khoản.", 404);

  const label = body.label !== undefined ? String(body.label || "").trim() : existing.label;
  if (!label) return jsonError("Tên gợi nhớ không được để trống.", 400);

  let key_encrypted = existing.key_encrypted;
  let key_hint = existing.key_hint;
  if (body.api_key !== undefined && String(body.api_key || "").trim() !== "") {
    const rawKey = String(body.api_key).trim();
    key_encrypted = await encryptSecret(rawKey, env?.CF_TOKEN_ENCRYPTION_KEY);
    key_hint = maskToken(rawKey);
  }

  const base_url = body.base_url !== undefined ? String(body.base_url || "").trim().replace(/\/+$/, "") : existing.base_url;
  const default_model = body.default_model !== undefined ? String(body.default_model || "").trim() : existing.default_model;
  const priority =
    body.priority !== undefined && Number.isFinite(Number(body.priority))
      ? Math.round(Number(body.priority))
      : existing.priority;
  const is_active =
    body.is_active !== undefined ? (body.is_active === false || Number(body.is_active) === 0 ? 0 : 1) : existing.is_active;
  const note = body.note !== undefined ? String(body.note || "").trim() : existing.note;

  await env.DB.prepare(
    `UPDATE custom_ai_accounts
     SET label = ?, key_encrypted = ?, key_hint = ?, base_url = ?, default_model = ?, priority = ?, is_active = ?, note = ?, updated_at = datetime('now')
     WHERE id = ? AND provider_slug = ?`
  )
    .bind(label, key_encrypted, key_hint, base_url, default_model, priority, is_active, note, id, cleanSlug)
    .run();

  const updated = await env.DB.prepare(
    `SELECT id, provider_slug, label, key_hint, base_url, default_model, priority, is_active, note, created_at, updated_at
     FROM custom_ai_accounts WHERE id = ?`
  )
    .bind(id)
    .first();
  return jsonOk(sanitizeAccount(updated));
}

export async function handleDeleteCustomAccount(env, slug, id) {
  await ensureCustomProviderTables(env);
  const cleanSlug = normSlug(slug);
  const res = await env.DB.prepare(`DELETE FROM custom_ai_accounts WHERE id = ? AND provider_slug = ?`)
    .bind(id, cleanSlug)
    .run();
  if (!res.meta?.changes) return jsonError("Không tìm thấy tài khoản.", 404);
  return jsonOk({ deleted: true, id: Number(id), provider_slug: cleanSlug });
}

export async function handleInternalListCustomProviders(request, env) {
  const authCheck = verifyInternalAuth(request, env);
  if (!authCheck.ok) {
    return jsonError("Unauthorized internal access", 401);
  }
  if (authCheck.usedLegacyKey) {
    logEvent("warn", "legacy_internal_key_used", { route: request.url });
  }

  await ensureCustomProviderTables(env);
  const { results: providers } = await env.DB.prepare(
    `SELECT * FROM custom_ai_providers WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`
  ).all();
  const { results: accounts } = await env.DB.prepare(
    `SELECT * FROM custom_ai_accounts WHERE is_active = 1 ORDER BY priority ASC, id ASC`
  ).all();

  const accBySlug = new Map();
  const encKey = String(env?.CF_TOKEN_ENCRYPTION_KEY || "").trim();
  for (const row of accounts || []) {
    let apiKey = "";
    if (row.key_encrypted) {
      try {
        apiKey = await decryptSecret(row.key_encrypted, encKey);
      } catch (err) {
        logEvent("error", "decrypt_secret_failed", {
          table: "custom_ai_accounts",
          account_id: row?.id,
          provider_slug: row?.provider_slug,
          error: String(err?.message || err),
        });
        continue;
      }
    }
    const list = accBySlug.get(row.provider_slug) || [];
    list.push({
      id: row.id,
      label: row.label,
      api_key: apiKey,
      key_hint: row.key_hint,
      base_url: String(row.base_url || ""),
      default_model: String(row.default_model || ""),
      priority: Number(row.priority ?? 10),
    });
    accBySlug.set(row.provider_slug, list);
  }

  const data = (providers || []).map((p) => ({
    ...sanitizeProvider(p),
    allowed_domains_list: String(p.allowed_domains || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    accounts: accBySlug.get(p.slug) || [],
  }));
  return jsonOk(data);
}
