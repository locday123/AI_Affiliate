-- Migration 0013: Quản lý nhiều tài khoản LLM (Requesty / OpenRouter, API key mã hóa AES-GCM) trong D1
CREATE TABLE IF NOT EXISTS llm_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'requesty',
  base_url TEXT NOT NULL DEFAULT 'https://router.us.requesty.ai/v1',
  default_model TEXT,
  key_encrypted TEXT NOT NULL,
  key_hint TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 10,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_llm_accounts_active_priority
  ON llm_accounts(is_active, priority ASC, id ASC);
