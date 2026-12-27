import { jsonError, jsonOk } from "../lib/response.js";

/**
 * Route chuyên biệt lấy prompt đang active theo prompt_key cho pipeline AI
 */
export async function handleActivePromptByKey(env, promptKey) {
  const row = await env.DB.prepare(
    `SELECT * FROM prompts
     WHERE prompt_key = ? AND is_active = 1
     ORDER BY version DESC, id DESC
     LIMIT 1`
  )
    .bind(promptKey)
    .first();

  if (!row) {
    return jsonError(`Không tìm thấy prompt active cho key: ${promptKey}`, 404);
  }
  return jsonOk(row);
}

/**
 * GET /api/prompts/grouped
 * Trả về danh sách động toàn bộ prompt_key có trong D1 kèm bản active & lịch sử phiên bản.
 * Khi thêm 1 công việc/prompt_key mới vào D1 (VD: video_product_reel), AI & UI tự thấy ngay.
 */
export async function handleListPromptsGrouped(env) {
  const { results } = await env.DB.prepare(
    `SELECT * FROM prompts ORDER BY prompt_key ASC, version DESC, id DESC`
  ).all();

  const rows = Array.isArray(results) ? results : [];
  const map = new Map();

  for (const row of rows) {
    const key = String(row.prompt_key || "").trim();
    if (!key) continue;
    if (!map.has(key)) {
      map.set(key, {
        prompt_key: key,
        active: null,
        latest_version: 0,
        versions: [],
      });
    }
    const g = map.get(key);
    g.versions.push(row);
    const ver = Number(row.version || 0);
    if (ver > g.latest_version) g.latest_version = ver;
    if (!g.active && Number(row.is_active ?? 0) === 1) {
      g.active = row;
    }
  }

  const groups = Array.from(map.values()).map((g) => ({
    ...g,
    active: g.active || g.versions[0] || null,
    version_count: g.versions.length,
  }));

  return jsonOk(groups);
}

/**
 * POST /api/prompts/publish
 * Xuất bản phiên bản mới (vN+1) cho 1 prompt_key: tự tắt các bản cũ cùng key & bật bản mới.
 */
export async function handlePublishPromptVersion(env, body = {}) {
  const promptKey = String(body?.prompt_key || "").trim();
  const systemPrompt = String(body?.system_prompt || "").trim();
  if (!promptKey || !systemPrompt) {
    return jsonError("Thiếu prompt_key hoặc system_prompt.", 400);
  }

  const latest = await env.DB.prepare(
    `SELECT * FROM prompts WHERE prompt_key = ? ORDER BY version DESC, id DESC LIMIT 1`
  )
    .bind(promptKey)
    .first();

  const active = await env.DB.prepare(
    `SELECT * FROM prompts WHERE prompt_key = ? AND is_active = 1 ORDER BY version DESC, id DESC LIMIT 1`
  )
    .bind(promptKey)
    .first();

  const base = active || latest || {};
  const nextVersion = Number(latest?.version || 0) + 1;
  const name = String(body?.name || base.name || promptKey).trim();
  const modelName = String(body?.model_name || base.model_name || "").trim();
  const userTemplate =
    body?.user_template !== undefined
      ? String(body.user_template)
      : String(base.user_template || "");

  await env.DB.prepare(`UPDATE prompts SET is_active = 0 WHERE prompt_key = ?`)
    .bind(promptKey)
    .run();

  const insertRes = await env.DB.prepare(
    `INSERT INTO prompts (prompt_key, name, system_prompt, user_template, model_name, version, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1)`
  )
    .bind(promptKey, name, systemPrompt, userTemplate, modelName, nextVersion)
    .run();

  const newId = insertRes?.meta?.last_row_id;
  const created = newId
    ? await env.DB.prepare(`SELECT * FROM prompts WHERE id = ?`).bind(newId).first()
    : await env.DB.prepare(
        `SELECT * FROM prompts WHERE prompt_key = ? ORDER BY version DESC, id DESC LIMIT 1`
      )
        .bind(promptKey)
        .first();

  return jsonOk({
    prompt: created,
    previous_version: active ? Number(active.version || 0) : null,
    version: nextVersion,
  });
}

/**
 * POST /api/prompts/activate/:id
 * Rollback 1-click về bất kỳ phiên bản prompt nào theo ID (tắt các bản khác cùng prompt_key).
 */
export async function handleActivatePromptVersion(env, id) {
  const numericId = Number(id);
  if (!Number.isFinite(numericId) || numericId <= 0) {
    return jsonError("ID prompt không hợp lệ.", 400);
  }

  const target = await env.DB.prepare(`SELECT * FROM prompts WHERE id = ?`)
    .bind(numericId)
    .first();
  if (!target) {
    return jsonError(`Không tìm thấy prompt #${numericId}.`, 404);
  }

  await env.DB.prepare(`UPDATE prompts SET is_active = 0 WHERE prompt_key = ?`)
    .bind(target.prompt_key)
    .run();
  await env.DB.prepare(`UPDATE prompts SET is_active = 1 WHERE id = ?`)
    .bind(numericId)
    .run();

  const updated = await env.DB.prepare(`SELECT * FROM prompts WHERE id = ?`)
    .bind(numericId)
    .first();
  return jsonOk(updated);
}
