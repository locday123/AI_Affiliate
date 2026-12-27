import { jsonError, jsonOk } from "../lib/response.js";

const ALLOWED_ACTORS = new Set(["ai", "user", "system"]);

export async function ensureDecisionLogsTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ai_decision_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor TEXT NOT NULL DEFAULT 'ai',
      action TEXT NOT NULL,
      target_type TEXT,
      target_id INTEGER,
      reason TEXT,
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_ai_decision_logs_created_at
      ON ai_decision_logs(created_at DESC, id DESC)`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_ai_decision_logs_target
      ON ai_decision_logs(target_type, target_id, id DESC)`
  ).run();
}

export async function recordDecisionLog(
  env,
  { actor = "ai", action = "", target_type = null, target_id = null, reason = "", meta = {} } = {}
) {
  const cleanAction = String(action || "").trim();
  if (!cleanAction) return null;
  const cleanActor = ALLOWED_ACTORS.has(String(actor || "").toLowerCase())
    ? String(actor).toLowerCase()
    : "ai";
  const metaJson =
    typeof meta === "string"
      ? meta
      : JSON.stringify(meta && typeof meta === "object" ? meta : {});

  try {
    await ensureDecisionLogsTable(env);
    await env.DB.prepare(
      `INSERT INTO ai_decision_logs (actor, action, target_type, target_id, reason, meta_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`
    )
      .bind(
        cleanActor,
        cleanAction,
        target_type ? String(target_type).trim() : null,
        target_id !== null && target_id !== undefined && target_id !== "" ? Number(target_id) : null,
        reason ? String(reason).trim().slice(0, 600) : null,
        metaJson
      )
      .run();
    return true;
  } catch {
    return false;
  }
}

export async function handleListDecisionLogs(env, url) {
  await ensureDecisionLogsTable(env);
  const targetType = String(url?.searchParams?.get("target_type") || "").trim();
  const targetId = url?.searchParams?.get("target_id");
  const actor = String(url?.searchParams?.get("actor") || "").trim().toLowerCase();
  const limitRaw = Number(url?.searchParams?.get("limit") || 100);
  const limit = Number.isFinite(limitRaw) ? Math.min(300, Math.max(1, Math.floor(limitRaw))) : 100;

  const wheres = [];
  const binds = [];
  if (targetType) {
    wheres.push("target_type = ?");
    binds.push(targetType);
  }
  if (targetId !== null && targetId !== undefined && targetId !== "") {
    wheres.push("target_id = ?");
    binds.push(Number(targetId));
  }
  if (actor && ALLOWED_ACTORS.has(actor)) {
    wheres.push("actor = ?");
    binds.push(actor);
  }

  const sql = `SELECT id, actor, action, target_type, target_id, reason, meta_json, created_at
               FROM ai_decision_logs
               ${wheres.length ? `WHERE ${wheres.join(" AND ")}` : ""}
               ORDER BY id DESC
               LIMIT ?`;
  binds.push(limit);

  const { results } = await env.DB.prepare(sql).bind(...binds).all();
  return jsonOk(results || []);
}

export async function handleCreateDecisionLog(env, body = {}) {
  const action = String(body?.action || "").trim();
  if (!action) {
    return jsonError("Thiếu trường action khi ghi nhật ký quyết định", 400);
  }
  const ok = await recordDecisionLog(env, {
    actor: body?.actor || "user",
    action,
    target_type: body?.target_type || null,
    target_id: body?.target_id ?? null,
    reason: body?.reason || "",
    meta: body?.meta || body?.meta_json || {},
  });
  return jsonOk({ ok: Boolean(ok) }, 201);
}
