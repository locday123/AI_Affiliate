-- Bộ nhớ ví dụ vàng (Few-Shot Examples) theo danh mục sản phẩm
CREATE TABLE IF NOT EXISTS ai_few_shot_examples (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL DEFAULT 'general',
  title TEXT NOT NULL,
  hook_text TEXT NOT NULL,
  script_body TEXT NOT NULL,
  cta_text TEXT DEFAULT '',
  performance_note TEXT DEFAULT '',
  rating INTEGER NOT NULL DEFAULT 5,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ai_few_shot_active_cat
  ON ai_few_shot_examples (is_active, category, rating DESC);
