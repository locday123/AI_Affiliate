-- Bảng định nghĩa nhà cung cấp AI / dịch vụ API tùy biến do người dùng tự thêm trên UI
CREATE TABLE IF NOT EXISTS custom_ai_providers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  base_url TEXT NOT NULL DEFAULT '',
  allowed_domains TEXT NOT NULL DEFAULT '',
  auth_type TEXT NOT NULL DEFAULT 'bearer',
  auth_header TEXT NOT NULL DEFAULT 'Authorization',
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 100,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_custom_ai_providers_active_sort
  ON custom_ai_providers(is_active, sort_order ASC, id ASC);

-- Bảng đa tài khoản (API Key mã hóa AES-GCM) cho các nhà cung cấp tùy biến
CREATE TABLE IF NOT EXISTS custom_ai_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_slug TEXT NOT NULL,
  label TEXT NOT NULL,
  key_encrypted TEXT NOT NULL,
  key_hint TEXT NOT NULL,
  base_url TEXT NOT NULL DEFAULT '',
  default_model TEXT NOT NULL DEFAULT '',
  priority INTEGER NOT NULL DEFAULT 10,
  is_active INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_custom_ai_accounts_slug_active_priority
  ON custom_ai_accounts(provider_slug, is_active, priority ASC, id ASC);
