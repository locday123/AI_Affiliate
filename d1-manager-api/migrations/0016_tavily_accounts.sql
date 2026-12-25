-- Migration 0016: Quản lý nhiều tài khoản Tavily (API key mã hóa AES-GCM) trong D1
CREATE TABLE IF NOT EXISTS tavily_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL,
  search_depth TEXT NOT NULL DEFAULT 'basic',
  key_encrypted TEXT NOT NULL,
  key_hint TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 10,
  is_active INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tavily_accounts_active_priority
  ON tavily_accounts(is_active, priority ASC, id ASC);
