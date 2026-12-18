CREATE TABLE IF NOT EXISTS cf_accounts (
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
);

CREATE INDEX IF NOT EXISTS idx_cf_accounts_active_priority
  ON cf_accounts(is_active, priority ASC, id ASC);
