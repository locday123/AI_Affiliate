-- Migration 0004: Đưa bảng auto_24h_config và dữ liệu mặc định từ ensureSchema() sang migration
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

INSERT OR IGNORE INTO prompts (
  id, prompt_key, name, model_name, version, system_prompt, user_template, is_active
) VALUES (
  1,
  'script_hook_cta',
  'Kịch bản Review ngắn 30s chuẩn chuyển đổi',
  'google/gemini-3.1-flash-lite',
  1,
  'Bạn là chuyên gia viết kịch bản video ngắn TikTok/Shopee Video chuyển đổi cao, ngôn ngữ tự nhiên, đánh trúng nỗi đau người dùng trong 3 giây đầu.',
  'Sản phẩm: {{title}}\nNgành hàng: {{category}}\nGiá bán: {{price}} VND\nĐiểm nổi bật: {{highlights}}\nHashtags gợi ý: {{hashtags}}\nHãy trả về DUY NHẤT JSON hợp lệ gồm: title_caption, hook_text, script_body, cta_text, hashtags_used.',
  1
);
