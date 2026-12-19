-- Cấu hình model AI dùng chung cho tất cả các route (không cần sửa env vars)
CREATE TABLE IF NOT EXISTS ai_config (
  id INTEGER PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'requesty',
  base_url TEXT NOT NULL DEFAULT 'https://router.us.requesty.ai/v1',
  default_model TEXT NOT NULL DEFAULT 'google/gemini-4-hydrogen',
  image_enhance_model TEXT NOT NULL DEFAULT 'google/gemini-3.1-flash-lite',
  image_model TEXT NOT NULL DEFAULT '@cf/black-forest-labs/flux-1-schnell',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO ai_config (
  id,
  provider,
  base_url,
  default_model,
  image_enhance_model,
  image_model
) VALUES (
  1,
  'requesty',
  'https://router.us.requesty.ai/v1',
  'google/gemini-4-hydrogen',
  'google/gemini-3.1-flash-lite',
  '@cf/black-forest-labs/flux-1-schnell'
);
