CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date_utc TEXT NOT NULL,
  account_label TEXT NOT NULL,
  model_id TEXT NOT NULL,
  steps INTEGER NOT NULL DEFAULT 4,
  neurons REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'success',
  video_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_date_utc
  ON ai_usage_logs(date_utc);

CREATE INDEX IF NOT EXISTS idx_ai_usage_date_account
  ON ai_usage_logs(date_utc, account_label);
