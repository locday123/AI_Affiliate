-- =====================================================================
-- Schema hoàn chỉnh cho database D1: ai_affiliate (v13)
-- Bao gồm 10 bảng: products, product_snapshots, hashtags, product_hashtags,
-- prompts, videos, publish_logs, ai_schedules, auto_24h_config, product_images
-- =====================================================================

PRAGMA foreign_keys = ON;

-- 1. Bảng sản phẩm (lưu thông tin hiện tại + chỉ số đánh giá độ hot crawl từ Shopee/TikTok)
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL DEFAULT 'manual',
  external_id TEXT,
  shop_id TEXT,
  shop_name TEXT,
  shop_is_mall INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  category TEXT,
  source_url TEXT,
  thumbnail_url TEXT,
  price INTEGER NOT NULL DEFAULT 0,
  original_price INTEGER NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0,
  commission_rate REAL NOT NULL DEFAULT 0,
  has_free_sample INTEGER NOT NULL DEFAULT 0,
  sales_count INTEGER NOT NULL DEFAULT 0,
  sales_7d INTEGER NOT NULL DEFAULT 0,
  sales_30d INTEGER NOT NULL DEFAULT 0,
  rating REAL NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  creator_video_count INTEGER NOT NULL DEFAULT 0,
  hot_score REAL NOT NULL DEFAULT 0,
  ai_enabled INTEGER NOT NULL DEFAULT 0,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  last_crawled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_products_source_external
  ON products(source, external_id)
  WHERE external_id IS NOT NULL AND external_id != '';

CREATE INDEX IF NOT EXISTS idx_products_hot_status
  ON products(status, hot_score DESC);

-- 2. Bảng lịch sử crawl sản phẩm (theo dõi biến động giá, tồn kho, hoa hồng, lượt bán theo ngày)
CREATE TABLE IF NOT EXISTS product_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0,
  commission_rate REAL NOT NULL DEFAULT 0,
  sales_count INTEGER NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  crawled_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_snapshots_product_time
  ON product_snapshots(product_id, crawled_at DESC);

-- 3. Bảng kho Hashtag dùng chung
CREATE TABLE IF NOT EXISTS hashtags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tag TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'niche',
  niche TEXT,
  growth_score REAL NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. Bảng nối Sản phẩm <-> Hashtags (giúp hashtag đi chung mặc định theo từng sản phẩm)
CREATE TABLE IF NOT EXISTS product_hashtags (
  product_id INTEGER NOT NULL,
  hashtag_id INTEGER NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (product_id, hashtag_id),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (hashtag_id) REFERENCES hashtags(id) ON DELETE CASCADE
);

-- 5. Bảng cấu hình Prompt AI
CREATE TABLE IF NOT EXISTS prompts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prompt_key TEXT NOT NULL,
  name TEXT NOT NULL,
  model_name TEXT NOT NULL DEFAULT 'google/gemini-3.1-flash-lite',
  version INTEGER NOT NULL DEFAULT 1,
  system_prompt TEXT NOT NULL,
  user_template TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_prompts_key_active
  ON prompts(prompt_key, is_active, version DESC);

-- 6. Bảng kịch bản & video affiliate
CREATE TABLE IF NOT EXISTS videos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  prompt_id INTEGER,
  title_caption TEXT,
  hook_text TEXT,
  script_body TEXT,
  cta_text TEXT,
  hashtags_used TEXT,
  video_url TEXT,
  thumbnail_url TEXT,
  affiliate_link TEXT,
  scheduled_at TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (prompt_id) REFERENCES prompts(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_videos_product_status
  ON videos(product_id, status);

-- 7. Bảng nhật ký đăng bài đa nền tảng
CREATE TABLE IF NOT EXISTS publish_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id INTEGER NOT NULL,
  target_platform TEXT NOT NULL DEFAULT 'tiktok',
  platform_post_id TEXT,
  attempt_no INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'success',
  error_detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_publish_logs_video
  ON publish_logs(video_id, created_at DESC);

-- 8. Bảng lịch tự động sinh kịch bản AI theo định kỳ
CREATE TABLE IF NOT EXISTS ai_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  prompt_key TEXT NOT NULL DEFAULT 'script_hook_cta',
  cron_expr TEXT NOT NULL DEFAULT '0 */2 * * *',
  min_hot_score REAL NOT NULL DEFAULT 0,
  batch_size INTEGER NOT NULL DEFAULT 3,
  target_status TEXT NOT NULL DEFAULT 'pending_approval',
  is_active INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT,
  last_run_status TEXT,
  last_run_summary TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ai_schedules_active
  ON ai_schedules(is_active, id DESC);

-- 9. Bảng cấu hình tự động lên lịch 24h
CREATE TABLE IF NOT EXISTS auto_24h_config (
  id INTEGER PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  daily_video_limit INTEGER NOT NULL DEFAULT 6,
  slots_text TEXT NOT NULL DEFAULT '08:30,11:30,14:30,17:30,20:00,21:30',
  min_gap_minutes INTEGER NOT NULL DEFAULT 90,
  prompt_id INTEGER,
  model_name TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO auto_24h_config (
  id, enabled, daily_video_limit, slots_text, min_gap_minutes
) VALUES (
  1,
  1,
  6,
  '08:30,11:30,14:30,17:30,20:00,21:30',
  90
);

-- 10. Bảng gallery nhiều ảnh cho mỗi sản phẩm
CREATE TABLE IF NOT EXISTS product_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  image_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_product_images_product
  ON product_images(product_id, sort_order ASC, id ASC);


CREATE TABLE IF NOT EXISTS video_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id INTEGER NOT NULL,
  image_url TEXT NOT NULL,
  scene_label TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_video_images_video
  ON video_images(video_id, sort_order ASC, id ASC);

-- 12. Bảng theo dõi Neurons Cloudflare Workers AI theo ngày UTC và tài khoản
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

-- 13. Bảng quản lý nhiều tài khoản Cloudflare Workers AI (token mã hóa AES-GCM)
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
