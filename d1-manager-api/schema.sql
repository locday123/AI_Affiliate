PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL DEFAULT 'manual',
  external_id TEXT,
  source_url TEXT,
  title TEXT NOT NULL,
  price REAL DEFAULT 0,
  currency TEXT DEFAULT 'VND',
  sales_count INTEGER DEFAULT 0,
  rating REAL,
  description TEXT,
  highlights_json TEXT DEFAULT '[]',
  media_urls_json TEXT DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'new',
  captured_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);

CREATE INDEX IF NOT EXISTS idx_products_source ON products(source);

CREATE TABLE IF NOT EXISTS hashtags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tag TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'niche',
  niche TEXT,
  video_count INTEGER DEFAULT 0,
  views_count INTEGER DEFAULT 0,
  growth_score REAL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_hashtags_category ON hashtags(category);

CREATE INDEX IF NOT EXISTS idx_hashtags_score ON hashtags(growth_score DESC);

CREATE TABLE IF NOT EXISTS prompts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prompt_key TEXT NOT NULL,
  name TEXT NOT NULL,
  system_prompt TEXT NOT NULL,
  user_template TEXT NOT NULL,
  model_name TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
  temperature REAL NOT NULL DEFAULT 0.7,
  version INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(prompt_key, version)
);

CREATE INDEX IF NOT EXISTS idx_prompts_key_active ON prompts(prompt_key, is_active);

CREATE TABLE IF NOT EXISTS videos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  prompt_id INTEGER,
  prompt_version INTEGER,
  title_caption TEXT,
  hook_text TEXT,
  script_body TEXT,
  cta_text TEXT,
  selected_hashtags_json TEXT DEFAULT '[]',
  voice_name TEXT,
  audio_url TEXT,
  video_url TEXT,
  thumbnail_url TEXT,
  duration_sec INTEGER,
  status TEXT NOT NULL DEFAULT 'draft',
  error_message TEXT,
  scheduled_at TEXT,
  published_at TEXT,
  tiktok_publish_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (prompt_id) REFERENCES prompts(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_videos_status ON videos(status);

CREATE INDEX IF NOT EXISTS idx_videos_scheduled_at ON videos(scheduled_at);

CREATE INDEX IF NOT EXISTS idx_videos_product_id ON videos(product_id);

CREATE TABLE IF NOT EXISTS publish_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id INTEGER NOT NULL,
  attempt_no INTEGER NOT NULL DEFAULT 1,
  target_platform TEXT NOT NULL DEFAULT 'tiktok',
  status TEXT NOT NULL,
  request_payload_json TEXT,
  response_payload_json TEXT,
  error_detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_publish_logs_video_id ON publish_logs(video_id);
