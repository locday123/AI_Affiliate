import { jsonError, jsonOk } from "../lib/response.js";

const ALLOWED_SCOPES = new Set(["global", "orchestrator", "script", "enrich", "image", "voice"]);
const ALLOWED_STATUSES = new Set(["pending", "active", "rejected"]);
const ALLOWED_SOURCES = new Set(["manual", "auto"]);
const ALLOWED_CONF = new Set(["high", "medium", "low"]);

function normScope(v) {
  const s = String(v || "global").trim().toLowerCase();
  return ALLOWED_SCOPES.has(s) ? s : "global";
}
function normStatus(v) {
  const s = String(v || "pending").trim().toLowerCase();
  return ALLOWED_STATUSES.has(s) ? s : "pending";
}
function normSource(v) {
  const s = String(v || "manual").trim().toLowerCase();
  return ALLOWED_SOURCES.has(s) ? s : "manual";
}
function normRuleKey(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normConf(v) {
  const s = String(v || "medium").trim().toLowerCase();
  return ALLOWED_CONF.has(s) ? s : "medium";
}

function appendRuleHistory(rawHistoryJson, prevText, nextText, note) {
  let list = [];
  try {
    const parsed = JSON.parse(rawHistoryJson || "[]");
    if (Array.isArray(parsed)) list = parsed;
  } catch {}
  list.unshift({
    at: new Date().toISOString(),
    prev_text: String(prevText || ""),
    next_text: String(nextText || ""),
    note: String(note || ""),
  });
  return JSON.stringify(list.slice(0, 10));
}

export async function ensureAiLearningsTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ai_learnings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scope TEXT NOT NULL DEFAULT 'global',
      product_id INTEGER,
      rule_text TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual',
      status TEXT NOT NULL DEFAULT 'pending',
      confidence TEXT NOT NULL DEFAULT 'medium',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_ai_learnings_status_scope
      ON ai_learnings(status, scope, id DESC)`
  ).run();
  try {
    const { results } = await env.DB.prepare("PRAGMA table_info(ai_learnings)").all();
    const cols = new Set((results || []).map((c) => c.name));
    if (!cols.has("update_count")) {
      await env.DB.prepare("ALTER TABLE ai_learnings ADD COLUMN update_count INTEGER NOT NULL DEFAULT 0").run();
    }
    if (!cols.has("history_json")) {
      await env.DB.prepare("ALTER TABLE ai_learnings ADD COLUMN history_json TEXT NOT NULL DEFAULT '[]'").run();
    }
  } catch {
    // Bỏ qua nếu cột vừa được tạo đồng thời
  }
}

export async function handleListAiLearnings(env, url) {
  await ensureAiLearningsTable(env);
  const scope = String(url?.searchParams?.get("scope") || "").trim().toLowerCase();
  const status = String(url?.searchParams?.get("status") || "").trim().toLowerCase();
  const productIdRaw = url?.searchParams?.get("product_id");

  const wheres = [];
  const binds = [];
  if (scope && ALLOWED_SCOPES.has(scope)) {
    wheres.push("scope = ?");
    binds.push(scope);
  }
  if (status && ALLOWED_STATUSES.has(status)) {
    wheres.push("status = ?");
    binds.push(status);
  }
  if (productIdRaw !== null && productIdRaw !== "" && Number(productIdRaw) > 0) {
    wheres.push("product_id = ?");
    binds.push(Number(productIdRaw));
  }

  const sql = `SELECT * FROM ai_learnings${wheres.length ? ` WHERE ${wheres.join(" AND ")}` : ""} ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END, id DESC LIMIT 200`;
  const { results } = await env.DB.prepare(sql).bind(...binds).all();
  return jsonOk(results || []);
}

export async function handleListActiveAiLearnings(env, url) {
  await ensureAiLearningsTable(env);
  const scope = String(url?.searchParams?.get("scope") || "").trim().toLowerCase();
  const productId = Number(url?.searchParams?.get("product_id") || 0);

  const wheres = ["status = 'active'"];
  const binds = [];

  if (scope && ALLOWED_SCOPES.has(scope) && scope !== "global") {
    wheres.push("(scope = 'global' OR scope = ?)");
    binds.push(scope);
  }
  if (productId > 0) {
    wheres.push("(product_id IS NULL OR product_id = ?)");
    binds.push(productId);
  } else {
    wheres.push("product_id IS NULL");
  }

  const { results } = await env.DB.prepare(
    `SELECT id, scope, product_id, rule_text, confidence, source
     FROM ai_learnings
     WHERE ${wheres.join(" AND ")}
     ORDER BY CASE WHEN product_id IS NOT NULL THEN 0 ELSE 1 END, id DESC
     LIMIT 40`
  ).bind(...binds).all();

  return jsonOk(results || []);
}

export async function handleCreateAiLearning(env, body = {}) {
  await ensureAiLearningsTable(env);
  const rule_text = String(body.rule_text || "").trim();
  if (!rule_text) return jsonError("Thiếu nội dung quy tắc (rule_text).", 400);

  const scope = normScope(body.scope);
  const product_id = body.product_id ? Number(body.product_id) || null : null;
  const source = normSource(body.source);
  const status = normStatus(body.status || (source === "manual" ? "active" : "pending"));
  const confidence = normConf(body.confidence);
  const note = String(body.note || "").trim();

  // Chống tạo trùng: nếu trùng nội dung chuẩn hóa cùng scope thì cập nhật bản ghi cũ
  const { results: sameScope } = await env.DB.prepare(
    `SELECT * FROM ai_learnings WHERE scope = ? AND status != 'rejected' ORDER BY id DESC LIMIT 100`
  )
    .bind(scope)
    .all();
  const targetKey = normRuleKey(rule_text);
  const existing = (sameScope || []).find((r) => normRuleKey(r.rule_text) === targetKey);
  if (existing) {
    const nextCount = Number(existing.update_count || 0) + 1;
    const nextHist = appendRuleHistory(existing.history_json, existing.rule_text, rule_text, note || "Gộp trùng khi thêm mới");
    await env.DB.prepare(
      `UPDATE ai_learnings
       SET rule_text = ?, note = ?, confidence = ?, update_count = ?, history_json = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(rule_text, note || String(existing.note || ""), confidence, nextCount, nextHist, existing.id)
      .run();
    const updated = await env.DB.prepare("SELECT * FROM ai_learnings WHERE id = ?")
      .bind(existing.id)
      .first();
    return jsonOk({ ...updated, merged: true }, 200);
  }

  const res = await env.DB.prepare(
    `INSERT INTO ai_learnings (scope, product_id, rule_text, source, status, confidence, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
  )
    .bind(scope, product_id, rule_text, source, status, confidence, note)
    .run();

  const created = await env.DB.prepare("SELECT * FROM ai_learnings WHERE id = ?")
    .bind(res.meta?.last_row_id)
    .first();
  return jsonOk(created, 201);
}

export async function handleUpdateAiLearning(env, idParam, body = {}) {
  await ensureAiLearningsTable(env);
  const id = Number(idParam);
  if (!id) return jsonError("ID quy tắc không hợp lệ.", 400);

  const current = await env.DB.prepare("SELECT * FROM ai_learnings WHERE id = ?").bind(id).first();
  if (!current) return jsonError(`Không tìm thấy quy tắc #${id}.`, 404);

  const rule_text = body.rule_text !== undefined ? String(body.rule_text).trim() || current.rule_text : current.rule_text;
  const scope = body.scope !== undefined ? normScope(body.scope) : current.scope;
  const product_id = body.product_id !== undefined ? (body.product_id ? Number(body.product_id) || null : null) : current.product_id;
  const status = body.status !== undefined ? normStatus(body.status) : current.status;
  const confidence = body.confidence !== undefined ? normConf(body.confidence) : current.confidence;
  const note = body.note !== undefined ? String(body.note).trim() : String(current.note || "");

  const textChanged = rule_text !== String(current.rule_text || "");
  const nextCount = textChanged ? Number(current.update_count || 0) + 1 : Number(current.update_count || 0);
  const nextHist = textChanged
    ? appendRuleHistory(current.history_json, current.rule_text, rule_text, note || "Cập nhật/gộp quy tắc")
    : String(current.history_json || "[]");

  await env.DB.prepare(
    `UPDATE ai_learnings
     SET scope = ?, product_id = ?, rule_text = ?, status = ?, confidence = ?, note = ?, update_count = ?, history_json = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(scope, product_id, rule_text, status, confidence, note, nextCount, nextHist, id)
    .run();

  const updated = await env.DB.prepare("SELECT * FROM ai_learnings WHERE id = ?").bind(id).first();
  return jsonOk(updated);
}

export async function handleDeleteAiLearning(env, idParam) {
  await ensureAiLearningsTable(env);
  const id = Number(idParam);
  if (!id) return jsonError("ID quy tắc không hợp lệ.", 400);
  await env.DB.prepare("DELETE FROM ai_learnings WHERE id = ?").bind(id).run();
  return jsonOk({ deleted: true, id });
}
