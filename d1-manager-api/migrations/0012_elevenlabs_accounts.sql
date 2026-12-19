-- Migration 0012: Quản lý nhiều tài khoản ElevenLabs (API key mã hóa AES-GCM) trong D1
CREATE TABLE IF NOT EXISTS elevenlabs_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL,
  voice_id TEXT NOT NULL,
  model_id TEXT NOT NULL DEFAULT 'eleven_multilingual_v2',
  key_encrypted TEXT NOT NULL,
  key_hint TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 10,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_elevenlabs_accounts_active_priority
  ON elevenlabs_accounts(is_active, priority ASC, id ASC);
