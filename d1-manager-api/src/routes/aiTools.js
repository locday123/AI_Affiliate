import { jsonError, jsonOk } from "../lib/response.js";

const ALLOWED_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const ALLOWED_MODES = new Set(["auto", "propose", "off"]);

async function ensureAiToolsTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ai_tools (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tool_name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      method TEXT NOT NULL DEFAULT 'POST',
      url TEXT NOT NULL,
      body_template TEXT NOT NULL DEFAULT '{}',
      params_schema_json TEXT NOT NULL DEFAULT '{}',
      headers_json TEXT NOT NULL DEFAULT '{}',
      mode TEXT NOT NULL DEFAULT 'auto',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();
}

function normToolName(v) {
  return String(v || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
}

export async function handleListAiTools(env) {
  try {
    await ensureAiToolsTable(env);
    const { results } = await env.DB.prepare("SELECT * FROM ai_tools ORDER BY id DESC").all();
    return jsonOk(results || []);
  } catch (err) {
    return jsonError(err?.message || "Lỗi đọc danh sách ai_tools.", 500);
  }
}

export async function handleUpsertAiTool(env, body = {}) {
  try {
    await ensureAiToolsTable(env);
    const toolName = normToolName(body?.tool_name);
    const description = String(body?.description || "").trim();
    const methodRaw = String(body?.method || "POST").trim().toUpperCase();
    const method = ALLOWED_METHODS.has(methodRaw) ? methodRaw : "POST";
    const url = String(body?.url || "").trim();
    const bodyTemplate =
      typeof body?.body_template === "string"
        ? body.body_template
        : JSON.stringify(body?.body_template || {});
    const paramsSchemaJson =
      typeof body?.params_schema_json === "string"
        ? body.params_schema_json
        : JSON.stringify(body?.params_schema || body?.params_schema_json || {});
    const headersJson =
      typeof body?.headers_json === "string"
        ? body.headers_json
        : JSON.stringify(body?.headers || body?.headers_json || {});
    const modeRaw = String(body?.mode || "auto").trim().toLowerCase();
    const mode = ALLOWED_MODES.has(modeRaw) ? modeRaw : "auto";
    const isActive = body?.is_active === undefined ? 1 : body.is_active ? 1 : 0;

    if (!toolName) return jsonError("Thiếu tool_name hợp lệ (chỉ a-z, 0-9, _).", 400);
    if (!description) return jsonError("Thiếu description cho tool.", 400);
    if (!url || !(url.startsWith("/api/") || url.startsWith("https://"))) {
      return jsonError("url phải bắt đầu bằng /api/ hoặc https://", 400);
    }

    await env.DB.prepare(
      `INSERT INTO ai_tools (tool_name, description, method, url, body_template, params_schema_json, headers_json, mode, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(tool_name) DO UPDATE SET
         description = excluded.description,
         method = excluded.method,
         url = excluded.url,
         body_template = excluded.body_template,
         params_schema_json = excluded.params_schema_json,
         headers_json = excluded.headers_json,
         mode = excluded.mode,
         is_active = excluded.is_active,
         updated_at = datetime('now')`
    )
      .bind(toolName, description, method, url, bodyTemplate, paramsSchemaJson, headersJson, mode, isActive)
      .run();

    const saved = await env.DB.prepare("SELECT * FROM ai_tools WHERE tool_name = ?").bind(toolName).first();
    return jsonOk(saved, 201);
  } catch (err) {
    return jsonError(err?.message || "Lỗi lưu ai_tool.", 500);
  }
}

export async function handleUpdateAiTool(env, id, body = {}) {
  try {
    await ensureAiToolsTable(env);
    const tid = Number(id);
    const existing = await env.DB.prepare("SELECT * FROM ai_tools WHERE id = ?").bind(tid).first();
    if (!existing) return jsonError(`Không tìm thấy ai_tool #${tid}`, 404);

    const methodRaw = String(body?.method || existing.method).trim().toUpperCase();
    const method = ALLOWED_METHODS.has(methodRaw) ? methodRaw : existing.method;
    const modeRaw = String(body?.mode || existing.mode).trim().toLowerCase();
    const mode = ALLOWED_MODES.has(modeRaw) ? modeRaw : existing.mode;
    const url = body?.url !== undefined ? String(body.url).trim() : existing.url;
    if (!url || !(url.startsWith("/api/") || url.startsWith("https://"))) {
      return jsonError("url phải bắt đầu bằng /api/ hoặc https://", 400);
    }

    const description = body?.description !== undefined ? String(body.description).trim() : existing.description;
    const bodyTemplate =
      body?.body_template !== undefined
        ? typeof body.body_template === "string"
          ? body.body_template
          : JSON.stringify(body.body_template)
        : existing.body_template;
    const paramsSchemaJson =
      body?.params_schema_json !== undefined
        ? String(body.params_schema_json)
        : body?.params_schema !== undefined
          ? JSON.stringify(body.params_schema)
          : existing.params_schema_json;
    const headersJson =
      body?.headers_json !== undefined
        ? String(body.headers_json)
        : body?.headers !== undefined
          ? JSON.stringify(body.headers)
          : existing.headers_json;
    const isActive = body?.is_active === undefined ? existing.is_active : body.is_active ? 1 : 0;

    await env.DB.prepare(
      `UPDATE ai_tools
       SET description = ?, method = ?, url = ?, body_template = ?, params_schema_json = ?, headers_json = ?, mode = ?, is_active = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(description, method, url, bodyTemplate, paramsSchemaJson, headersJson, mode, isActive, tid)
      .run();

    const updated = await env.DB.prepare("SELECT * FROM ai_tools WHERE id = ?").bind(tid).first();
    return jsonOk(updated);
  } catch (err) {
    return jsonError(err?.message || "Lỗi cập nhật ai_tool.", 500);
  }
}

export async function handleDeleteAiTool(env, id) {
  try {
    await ensureAiToolsTable(env);
    const tid = Number(id);
    await env.DB.prepare("DELETE FROM ai_tools WHERE id = ?").bind(tid).run();
    return jsonOk({ deleted: true, id: tid });
  } catch (err) {
    return jsonError(err?.message || "Lỗi xóa ai_tool.", 500);
  }
}
