-- Migration 0017: Cấu hình chi tiết cho Tavily Search & Extract (tự động điền sản phẩm)
CREATE TABLE IF NOT EXISTS tavily_config (
  id INTEGER PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  query_template TEXT NOT NULL DEFAULT 'Mua {title} tại Việt Nam',
  search_depth TEXT NOT NULL DEFAULT 'basic',
  topic TEXT NOT NULL DEFAULT 'general',
  max_results INTEGER NOT NULL DEFAULT 5,
  top_urls_count INTEGER NOT NULL DEFAULT 3,
  time_range TEXT NOT NULL DEFAULT '',
  include_domains TEXT NOT NULL DEFAULT '',
  exclude_domains TEXT NOT NULL DEFAULT '',
  extract_depth TEXT NOT NULL DEFAULT 'basic',
  include_images INTEGER NOT NULL DEFAULT 1,
  max_images INTEGER NOT NULL DEFAULT 12,
  include_answer INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO tavily_config (
  id, enabled, query_template, search_depth, topic, max_results, top_urls_count,
  time_range, include_domains, exclude_domains, extract_depth, include_images,
  max_images, include_answer
) VALUES (
  1, 1, 'Mua {title} tại Việt Nam', 'basic', 'general', 5, 3,
  '', '', '', 'basic', 1, 12, 0
);
