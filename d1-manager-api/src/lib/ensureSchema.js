let schemaEnsured = false;

export async function ensureSchema(env) {
  if (schemaEnsured || !env?.DB) return;

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ai_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      prompt_key TEXT NOT NULL DEFAULT 'script_hook_cta',
      cron_expr TEXT NOT NULL DEFAULT '0 */2 * * *',
      min_hot_score REAL NOT NULL DEFAULT 0,
      batch_size INTEGER NOT NULL DEFAULT 3,
      target_status TEXT NOT NULL DEFAULT 'pending_approval',
      is_active INTEGER NOT NULL DEFAULT 1,
      last_run_at TEXT,
      last_run_status TEXT,
      last_run_summary TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();

  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_ai_schedules_active
      ON ai_schedules(is_active, id DESC)`
  ).run();

  await env.DB.prepare(
    `INSERT OR IGNORE INTO ai_schedules (
      id, name, prompt_key, cron_expr, min_hot_score, batch_size, target_status, is_active, last_run_status, last_run_summary
    ) VALUES (
      1,
      'Tự động tạo kịch bản SP nổi bật mỗi 2 giờ',
      'script_hook_cta',
      '0 */2 * * *',
      0,
      3,
      'pending_approval',
      1,
      'idle',
      'Chờ lịch chạy tự động hoặc chạy thủ công'
    )`
  ).run();

  schemaEnsured = true;
}
