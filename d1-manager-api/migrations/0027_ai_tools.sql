-- Bảng đăng ký endpoint động cho AI Orchestrator (không cần sửa code hay redeploy khi thêm API mới)
CREATE TABLE IF NOT EXISTS ai_tools (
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
);
