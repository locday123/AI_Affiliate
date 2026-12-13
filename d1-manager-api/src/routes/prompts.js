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
