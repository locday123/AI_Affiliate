// File này được tự động tạo bởi scripts/build-migrations.mjs từ thư mục migrations/*.sql
// Không sửa thủ công — hãy thêm file .sql mới vào migrations/ rồi chạy npm run db:build
export const SQL_MIGRATIONS = [
  {
    "name": "0001_ai_schedules.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS ai_schedules (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  name TEXT NOT NULL,\n  prompt_key TEXT NOT NULL DEFAULT 'script_hook_cta',\n  cron_expr TEXT NOT NULL DEFAULT '0 */2 * * *',\n  min_hot_score REAL NOT NULL DEFAULT 0,\n  batch_size INTEGER NOT NULL DEFAULT 3,\n  target_status TEXT NOT NULL DEFAULT 'pending_approval',\n  is_active INTEGER NOT NULL DEFAULT 1,\n  last_run_at TEXT,\n  last_run_status TEXT,\n  last_run_summary TEXT,\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "CREATE INDEX IF NOT EXISTS idx_ai_schedules_active\n  ON ai_schedules(is_active, id DESC)",
      "INSERT OR IGNORE INTO ai_schedules (\n  id, name, prompt_key, cron_expr, min_hot_score, batch_size, target_status, is_active, last_run_status, last_run_summary\n) VALUES (\n  1,\n  'Tự động tạo kịch bản SP nổi bật mỗi 2 giờ',\n  'script_hook_cta',\n  '0 */2 * * *',\n  0,\n  3,\n  'pending_approval',\n  1,\n  'idle',\n  'Chờ lịch chạy tự động hoặc chạy thủ công'\n)"
    ]
  },
  {
    "name": "0002_videos_columns.sql",
    "statements": [
      "SELECT 1"
    ]
  },
  {
    "name": "0003_products_ai_enabled.sql",
    "statements": [
      "SELECT 1"
    ]
  },
  {
    "name": "0004_auto_24h_config.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS auto_24h_config (\n  id INTEGER PRIMARY KEY,\n  enabled INTEGER NOT NULL DEFAULT 1,\n  daily_video_limit INTEGER NOT NULL DEFAULT 6,\n  slots_text TEXT NOT NULL DEFAULT '08:30,11:30,14:30,17:30,20:00,21:30',\n  min_gap_minutes INTEGER NOT NULL DEFAULT 90,\n  prompt_id INTEGER,\n  model_name TEXT,\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "INSERT OR IGNORE INTO auto_24h_config (\n  id, enabled, daily_video_limit, slots_text, min_gap_minutes\n) VALUES (\n  1,\n  1,\n  6,\n  '08:30,11:30,14:30,17:30,20:00,21:30',\n  90\n)",
      "INSERT OR IGNORE INTO prompts (\n  id, prompt_key, name, model_name, version, system_prompt, user_template, is_active\n) VALUES (\n  1,\n  'script_hook_cta',\n  'Kịch bản Review ngắn 30s chuẩn chuyển đổi',\n  'google/gemini-4-hydrogen',\n  1,\n  'Bạn là chuyên gia viết kịch bản video ngắn TikTok/Shopee Video chuyển đổi cao, ngôn ngữ tự nhiên, đánh trúng nỗi đau người dùng trong 3 giây đầu.',\n  'Sản phẩm: {{title}}\\nNgành hàng: {{category}}\\nGiá bán: {{price}} VND\\nĐiểm nổi bật: {{highlights}}\\nHashtags gợi ý: {{hashtags}}\\nHãy trả về DUY NHẤT JSON hợp lệ gồm: title_caption, hook_text, script_body, cta_text, hashtags_used.',\n  1\n)"
    ]
  },
  {
    "name": "0005_product_images.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS product_images (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  product_id INTEGER NOT NULL,\n  image_url TEXT NOT NULL,\n  sort_order INTEGER NOT NULL DEFAULT 0,\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE\n)",
      "CREATE INDEX IF NOT EXISTS idx_product_images_product\n  ON product_images(product_id, sort_order ASC, id ASC)",
      "INSERT INTO product_images (product_id, image_url, sort_order)\nSELECT id, thumbnail_url, 0\nFROM products\nWHERE thumbnail_url IS NOT NULL\n  AND TRIM(thumbnail_url) != ''\n  AND NOT EXISTS (\n    SELECT 1 FROM product_images pi WHERE pi.product_id = products.id\n  )"
    ]
  },
  {
    "name": "0006_video_images.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS video_images (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  video_id INTEGER NOT NULL,\n  image_url TEXT NOT NULL,\n  scene_label TEXT,\n  sort_order INTEGER NOT NULL DEFAULT 0,\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE\n)",
      "CREATE INDEX IF NOT EXISTS idx_video_images_video\n  ON video_images(video_id, sort_order ASC, id ASC)",
      "INSERT INTO video_images (video_id, image_url, scene_label, sort_order)\nSELECT id, thumbnail_url, 'Cảnh 1', 0\nFROM videos\nWHERE thumbnail_url IS NOT NULL\n  AND TRIM(thumbnail_url) != ''\n  AND NOT EXISTS (\n    SELECT 1 FROM video_images vi WHERE vi.video_id = videos.id\n  )"
    ]
  },
  {
    "name": "0007_ai_usage_logs.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS ai_usage_logs (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  date_utc TEXT NOT NULL,\n  account_label TEXT NOT NULL,\n  model_id TEXT NOT NULL,\n  steps INTEGER NOT NULL DEFAULT 4,\n  neurons REAL NOT NULL DEFAULT 0,\n  status TEXT NOT NULL DEFAULT 'success',\n  video_id INTEGER,\n  created_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "CREATE INDEX IF NOT EXISTS idx_ai_usage_date_utc\n  ON ai_usage_logs(date_utc)",
      "CREATE INDEX IF NOT EXISTS idx_ai_usage_date_account\n  ON ai_usage_logs(date_utc, account_label)"
    ]
  },
  {
    "name": "0008_cf_accounts.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS cf_accounts (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  label TEXT NOT NULL,\n  account_id TEXT NOT NULL UNIQUE,\n  token_encrypted TEXT NOT NULL,\n  token_hint TEXT NOT NULL,\n  priority INTEGER NOT NULL DEFAULT 10,\n  is_active INTEGER NOT NULL DEFAULT 1,\n  is_main_binding INTEGER NOT NULL DEFAULT 0,\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "CREATE INDEX IF NOT EXISTS idx_cf_accounts_active_priority\n  ON cf_accounts(is_active, priority ASC, id ASC)"
    ]
  },
  {
    "name": "0009_videos_script_notes.sql",
    "statements": [
      "ALTER TABLE videos ADD COLUMN script_notes TEXT"
    ]
  },
  {
    "name": "0010_ai_config.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS ai_config (\n  id INTEGER PRIMARY KEY,\n  provider TEXT NOT NULL DEFAULT 'requesty',\n  base_url TEXT NOT NULL DEFAULT 'https://router.us.requesty.ai/v1',\n  default_model TEXT NOT NULL DEFAULT 'google/gemini-4-hydrogen',\n  image_enhance_model TEXT NOT NULL DEFAULT 'google/gemini-3.1-flash-lite',\n  image_model TEXT NOT NULL DEFAULT '@cf/black-forest-labs/flux-1-schnell',\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "INSERT OR IGNORE INTO ai_config (\n  id,\n  provider,\n  base_url,\n  default_model,\n  image_enhance_model,\n  image_model\n) VALUES (\n  1,\n  'requesty',\n  'https://router.us.requesty.ai/v1',\n  'google/gemini-4-hydrogen',\n  'google/gemini-3.1-flash-lite',\n  '@cf/black-forest-labs/flux-1-schnell'\n)"
    ]
  },
  {
    "name": "0011_ai_config_api_keys.sql",
    "statements": [
      "ALTER TABLE ai_config ADD COLUMN requesty_key_encrypted TEXT",
      "ALTER TABLE ai_config ADD COLUMN requesty_key_hint TEXT",
      "ALTER TABLE ai_config ADD COLUMN openrouter_key_encrypted TEXT",
      "ALTER TABLE ai_config ADD COLUMN openrouter_key_hint TEXT"
    ]
  },
  {
    "name": "0012_elevenlabs_accounts.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS elevenlabs_accounts (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  label TEXT NOT NULL,\n  voice_id TEXT NOT NULL,\n  model_id TEXT NOT NULL DEFAULT 'eleven_multilingual_v2',\n  key_encrypted TEXT NOT NULL,\n  key_hint TEXT NOT NULL,\n  priority INTEGER NOT NULL DEFAULT 10,\n  is_active INTEGER NOT NULL DEFAULT 1,\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "CREATE INDEX IF NOT EXISTS idx_elevenlabs_accounts_active_priority\n  ON elevenlabs_accounts(is_active, priority ASC, id ASC)"
    ]
  },
  {
    "name": "0013_llm_accounts.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS llm_accounts (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  label TEXT NOT NULL,\n  provider TEXT NOT NULL DEFAULT 'requesty',\n  base_url TEXT NOT NULL DEFAULT 'https://router.us.requesty.ai/v1',\n  default_model TEXT,\n  key_encrypted TEXT NOT NULL,\n  key_hint TEXT NOT NULL,\n  priority INTEGER NOT NULL DEFAULT 10,\n  is_active INTEGER NOT NULL DEFAULT 1,\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "CREATE INDEX IF NOT EXISTS idx_llm_accounts_active_priority\n  ON llm_accounts(is_active, priority ASC, id ASC)"
    ]
  },
  {
    "name": "0014_videos_audio.sql",
    "statements": [
      "ALTER TABLE videos ADD COLUMN audio_url TEXT",
      "ALTER TABLE videos ADD COLUMN audio_public_id TEXT"
    ]
  },
  {
    "name": "0015_tts_provider.sql",
    "statements": [
      "ALTER TABLE elevenlabs_accounts ADD COLUMN provider TEXT NOT NULL DEFAULT 'elevenlabs'"
    ]
  },
  {
    "name": "0016_tavily_accounts.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS tavily_accounts (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  label TEXT NOT NULL,\n  search_depth TEXT NOT NULL DEFAULT 'basic',\n  key_encrypted TEXT NOT NULL,\n  key_hint TEXT NOT NULL,\n  priority INTEGER NOT NULL DEFAULT 10,\n  is_active INTEGER NOT NULL DEFAULT 1,\n  note TEXT NOT NULL DEFAULT '',\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "CREATE INDEX IF NOT EXISTS idx_tavily_accounts_active_priority\n  ON tavily_accounts(is_active, priority ASC, id ASC)"
    ]
  },
  {
    "name": "0017_tavily_config.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS tavily_config (\n  id INTEGER PRIMARY KEY,\n  enabled INTEGER NOT NULL DEFAULT 1,\n  query_template TEXT NOT NULL DEFAULT 'Mua {title} tại Việt Nam',\n  search_depth TEXT NOT NULL DEFAULT 'basic',\n  topic TEXT NOT NULL DEFAULT 'general',\n  max_results INTEGER NOT NULL DEFAULT 5,\n  top_urls_count INTEGER NOT NULL DEFAULT 3,\n  time_range TEXT NOT NULL DEFAULT '',\n  include_domains TEXT NOT NULL DEFAULT '',\n  exclude_domains TEXT NOT NULL DEFAULT '',\n  extract_depth TEXT NOT NULL DEFAULT 'basic',\n  include_images INTEGER NOT NULL DEFAULT 1,\n  max_images INTEGER NOT NULL DEFAULT 12,\n  include_answer INTEGER NOT NULL DEFAULT 0,\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "INSERT OR IGNORE INTO tavily_config (\n  id, enabled, query_template, search_depth, topic, max_results, top_urls_count,\n  time_range, include_domains, exclude_domains, extract_depth, include_images,\n  max_images, include_answer\n) VALUES (\n  1, 1, 'Mua {title} tại Việt Nam', 'basic', 'general', 5, 3,\n  '', '', '', 'basic', 1, 12, 0\n)"
    ]
  },
  {
    "name": "0018_tavily_config_country.sql",
    "statements": [
      "ALTER TABLE tavily_config ADD COLUMN country TEXT NOT NULL DEFAULT 'vietnam'"
    ]
  },
  {
    "name": "0019_tavily_default_query.sql",
    "statements": [
      "UPDATE tavily_config\nSET query_template = '{title}', updated_at = datetime('now')\nWHERE id = 1 AND query_template = 'Mua {title} tại Việt Nam'"
    ]
  },
  {
    "name": "0020_ai_learnings.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS ai_learnings (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  scope TEXT NOT NULL DEFAULT 'global',\n  product_id INTEGER,\n  rule_text TEXT NOT NULL,\n  source TEXT NOT NULL DEFAULT 'manual',\n  status TEXT NOT NULL DEFAULT 'pending',\n  confidence TEXT NOT NULL DEFAULT 'medium',\n  note TEXT NOT NULL DEFAULT '',\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "CREATE INDEX IF NOT EXISTS idx_ai_learnings_status_scope\n  ON ai_learnings(status, scope, id DESC)",
      "INSERT INTO prompts (prompt_key, name, model_name, version, system_prompt, user_template, is_active)\nSELECT\n  'product_enrich',\n  'Bóc tách thông tin sản phẩm (Tavily Enrich)',\n  'google/gemini-3.1-flash-lite',\n  1,\n  'Bạn là trợ lý trích xuất dữ liệu sản phẩm thương mại điện tử tại Việt Nam. Chỉ trả về đúng 1 JSON object hợp lệ dựa trên dữ liệu đã trích xuất. Không bịa số liệu nếu không có trong dữ liệu.',\n  'Tôi vừa thêm sản phẩm mới: \"{{title}}\".\nTừ kết quả tìm kiếm Tavily với từ khóa \"{{query}}\" và nội dung trích xuất từ các website sau:\n{{top_urls}}\n{{tavily_answer}}\n\n--- DỮ LIỆU TỪ TAVILY ---\n{{context}}\n--- HẾT ---\n\nYêu cầu:\n- Chỉ trả về duy nhất 1 JSON object hợp lệ (không thêm văn bản ngoài JSON).\n- Nếu không thấy số liệu thì để chuỗi rỗng \"\" hoặc 0.\n- \"price\" và \"original_price\" là số nguyên VNĐ (ví dụ 28990000).\n- \"description\" viết gọn gàng, thực tế, dễ đọc (khoảng 3-6 dòng): nêu tóm tắt điểm nổi bật, thông số chính, mức giá tham khảo tại VN và lưu ý nếu có.\n\nCấu trúc JSON:\n{\n  \"shop_name\": \"Tên cửa hàng/hãng/website chính\",\n  \"category\": \"Danh mục sản phẩm ngắn gọn\",\n  \"price\": 0,\n  \"original_price\": 0,\n  \"rating\": 0,\n  \"review_count\": 0,\n  \"source_url\": \"URL phù hợp nhất trong các URL trên\",\n  \"description\": \"Mô tả chi tiết & thông số chính sản phẩm\"\n}',\n  1\nWHERE NOT EXISTS (\n  SELECT 1 FROM prompts WHERE prompt_key = 'product_enrich'\n)"
    ]
  },
  {
    "name": "0021_ai_learnings_update_count.sql",
    "statements": [
      "ALTER TABLE ai_learnings ADD COLUMN update_count INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE ai_learnings ADD COLUMN history_json TEXT NOT NULL DEFAULT '[]'"
    ]
  },
  {
    "name": "0022_ai_config_model_routing.sql",
    "statements": [
      "ALTER TABLE ai_config ADD COLUMN script_model TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE ai_config ADD COLUMN smart_model TEXT NOT NULL DEFAULT ''"
    ]
  },
  {
    "name": "0023_hybrid_control.sql",
    "statements": [
      "ALTER TABLE ai_config ADD COLUMN autopilot_mode TEXT NOT NULL DEFAULT 'hybrid'",
      "ALTER TABLE products ADD COLUMN locked_by_user INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE videos ADD COLUMN manual_override INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE videos ADD COLUMN lock_owner TEXT",
      "ALTER TABLE videos ADD COLUMN locked_at TEXT",
      "ALTER TABLE videos ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE videos ADD COLUMN last_error TEXT",
      "ALTER TABLE videos ADD COLUMN qa_score INTEGER",
      "ALTER TABLE videos ADD COLUMN qa_notes TEXT",
      "ALTER TABLE videos ADD COLUMN script_status TEXT NOT NULL DEFAULT 'pending'",
      "ALTER TABLE videos ADD COLUMN image_status TEXT NOT NULL DEFAULT 'pending'",
      "ALTER TABLE videos ADD COLUMN audio_status TEXT NOT NULL DEFAULT 'pending'",
      "CREATE TABLE IF NOT EXISTS ai_decision_logs (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  actor TEXT NOT NULL DEFAULT 'ai',\n  action TEXT NOT NULL,\n  target_type TEXT,\n  target_id INTEGER,\n  reason TEXT,\n  meta_json TEXT NOT NULL DEFAULT '{}',\n  created_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "CREATE INDEX IF NOT EXISTS idx_ai_decision_logs_created_at\n  ON ai_decision_logs(created_at DESC, id DESC)",
      "CREATE INDEX IF NOT EXISTS idx_ai_decision_logs_target\n  ON ai_decision_logs(target_type, target_id, id DESC)"
    ]
  },
  {
    "name": "0024_ai_permissions.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS ai_permissions (\n  tool_name TEXT PRIMARY KEY,\n  label TEXT NOT NULL,\n  category TEXT NOT NULL DEFAULT 'general',\n  mode TEXT NOT NULL DEFAULT 'propose',\n  max_per_day INTEGER,\n  description TEXT,\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "INSERT OR IGNORE INTO ai_permissions (tool_name, label, category, mode, max_per_day, description) VALUES\n  \n  ('list_products',        'Đọc danh sách sản phẩm',        'Đọc dữ liệu',     'auto',    NULL, 'Xem danh sách sản phẩm trong D1'),\n  ('list_videos',          'Đọc danh sách video/kịch bản',  'Đọc dữ liệu',     'auto',    NULL, 'Xem danh sách kịch bản và trạng thái video'),\n  ('list_prompts',         'Đọc danh sách Prompts',         'Đọc dữ liệu',     'auto',    NULL, 'Xem toàn bộ prompt_key và bản active'),\n  ('get_active_prompt',    'Đọc Prompt đang bật',           'Đọc dữ liệu',     'auto',    NULL, 'Xem nội dung System Prompt đang active'),\n  ('get_prompt_versions',  'Đọc lịch sử Prompt',            'Đọc dữ liệu',     'auto',    NULL, 'Xem các phiên bản v1, v2... để so sánh hoặc rollback'),\n  ('list_rules',           'Đọc quy tắc tự học',            'Đọc dữ liệu',     'auto',    NULL, 'Xem danh sách ai_learnings'),\n  ('get_rule',             'Đọc chi tiết 1 quy tắc',        'Đọc dữ liệu',     'auto',    NULL, 'Xem nội dung đầy đủ và lịch sử sửa của 1 quy tắc'),\n  ('get_tavily_config',    'Đọc cấu hình Tavily',           'Đọc dữ liệu',     'auto',    NULL, 'Xem tham số Tavily Search & Extract hiện tại'),\n  ('get_decision_logs',    'Đọc nhật ký quyết định',        'Đọc dữ liệu',     'auto',    NULL, 'Xem lịch sử hành động chung của AI và Người dùng'),\n\n  \n  ('create_product',       'Thêm sản phẩm mới',             'Sản phẩm',        'propose', 20,   'Tạo bản ghi sản phẩm mới trong bảng products'),\n  ('update_product',       'Cập nhật thông tin sản phẩm',   'Sản phẩm',        'propose', 30,   'Sửa giá, mô tả, danh mục (bỏ qua SP đang locked_by_user)'),\n  ('toggle_product_ai',    'Bật/tắt tự động AI cho SP',     'Sản phẩm',        'propose', 30,   'Bật hoặc tắt cờ ai_enabled trên sản phẩm'),\n  ('delete_product',       'Xóa sản phẩm',                  'Sản phẩm',        'off',     0,    'Xóa vĩnh viễn sản phẩm khỏi D1'),\n\n  \n  ('run_video_qa',         'Chấm điểm QA video',            'Video & QA',      'auto',    50,   'Chấm điểm và bắt cụm từ rủi ro qua /api/ai/qa-video'),\n  ('generate_script',      'Chạy sinh kịch bản',            'Video & QA',      'propose', 20,   'Gọi AI Worker tạo kịch bản cho video'),\n  ('generate_image',       'Chạy sinh ảnh cảnh quay',       'Video & QA',      'propose', 20,   'Gọi Cloudflare Workers AI sinh ảnh'),\n  ('generate_voice',       'Chạy sinh giọng đọc MP3',       'Video & QA',      'propose', 20,   'Gọi TTS tạo audio lời thoại'),\n  ('enrich_product',       'Chạy Tavily Enrich',            'Video & QA',      'propose', 20,   'Tìm thông tin và ảnh gốc cho sản phẩm'),\n  ('delete_video',         'Xóa video/kịch bản',            'Video & QA',      'off',     0,    'Xóa vĩnh viễn video khỏi D1'),\n\n  \n  ('publish_prompt',       'Xuất bản Prompt v+1',           'Prompt & Quy tắc','propose', 5,    'Tạo phiên bản prompt mới và bật active'),\n  ('activate_prompt',      'Rollback Prompt cũ',            'Prompt & Quy tắc','propose', 5,    'Kích hoạt lại phiên bản prompt trước đó'),\n  ('create_rule',          'Tạo quy tắc tự học',            'Prompt & Quy tắc','propose', 15,   'Thêm quy tắc mới vào ai_learnings'),\n  ('update_rule',          'Cập nhật quy tắc tự học',       'Prompt & Quy tắc','propose', 15,   'Gộp/cập nhật nội dung quy tắc đã có'),\n  ('reject_rule',          'Từ chối quy tắc tự học',        'Prompt & Quy tắc','propose', 15,   'Đánh dấu rejected cho quy tắc trùng/mâu thuẫn'),\n\n  \n  ('update_tavily_config', 'Cập nhật cấu hình Tavily',      'Hệ thống',        'propose', 5,    'Sửa tham số tìm kiếm/extract Tavily'),\n  ('set_autopilot_mode',   'Đổi chế độ Auto/Hybrid/Manual', 'Hệ thống',        'propose', 10,   'Thay đổi ai_config.autopilot_mode')"
    ]
  },
  {
    "name": "0025_ai_permissions_full_auto.sql",
    "statements": [
      "UPDATE ai_permissions\nSET mode = 'auto',\n    max_per_day = NULL,\n    updated_at = datetime('now')"
    ]
  },
  {
    "name": "0026_product_images_source.sql",
    "statements": [
      "ALTER TABLE product_images ADD COLUMN source TEXT NOT NULL DEFAULT 'raw'"
    ]
  },
  {
    "name": "0027_ai_tools.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS ai_tools (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  tool_name TEXT NOT NULL UNIQUE,\n  description TEXT NOT NULL,\n  method TEXT NOT NULL DEFAULT 'POST',\n  url TEXT NOT NULL,\n  body_template TEXT NOT NULL DEFAULT '{}',\n  params_schema_json TEXT NOT NULL DEFAULT '{}',\n  headers_json TEXT NOT NULL DEFAULT '{}',\n  mode TEXT NOT NULL DEFAULT 'auto',\n  is_active INTEGER NOT NULL DEFAULT 1,\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)"
    ]
  },
  {
    "name": "0028_ai_few_shot_examples.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS ai_few_shot_examples (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  category TEXT NOT NULL DEFAULT 'general',\n  title TEXT NOT NULL,\n  hook_text TEXT NOT NULL,\n  script_body TEXT NOT NULL,\n  cta_text TEXT DEFAULT '',\n  performance_note TEXT DEFAULT '',\n  rating INTEGER NOT NULL DEFAULT 5,\n  is_active INTEGER NOT NULL DEFAULT 1,\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "CREATE INDEX IF NOT EXISTS idx_ai_few_shot_active_cat\n  ON ai_few_shot_examples (is_active, category, rating DESC)"
    ]
  },
  {
    "name": "0029_custom_ai_providers.sql",
    "statements": [
      "CREATE TABLE IF NOT EXISTS custom_ai_providers (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  slug TEXT NOT NULL UNIQUE,\n  display_name TEXT NOT NULL,\n  category TEXT NOT NULL DEFAULT 'other',\n  base_url TEXT NOT NULL DEFAULT '',\n  allowed_domains TEXT NOT NULL DEFAULT '',\n  auth_type TEXT NOT NULL DEFAULT 'bearer',\n  auth_header TEXT NOT NULL DEFAULT 'Authorization',\n  is_active INTEGER NOT NULL DEFAULT 1,\n  sort_order INTEGER NOT NULL DEFAULT 100,\n  note TEXT NOT NULL DEFAULT '',\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "CREATE INDEX IF NOT EXISTS idx_custom_ai_providers_active_sort\n  ON custom_ai_providers(is_active, sort_order ASC, id ASC)",
      "CREATE TABLE IF NOT EXISTS custom_ai_accounts (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  provider_slug TEXT NOT NULL,\n  label TEXT NOT NULL,\n  key_encrypted TEXT NOT NULL,\n  key_hint TEXT NOT NULL,\n  base_url TEXT NOT NULL DEFAULT '',\n  default_model TEXT NOT NULL DEFAULT '',\n  priority INTEGER NOT NULL DEFAULT 10,\n  is_active INTEGER NOT NULL DEFAULT 1,\n  note TEXT NOT NULL DEFAULT '',\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  updated_at TEXT NOT NULL DEFAULT (datetime('now'))\n)",
      "CREATE INDEX IF NOT EXISTS idx_custom_ai_accounts_slug_active_priority\n  ON custom_ai_accounts(provider_slug, is_active, priority ASC, id ASC)"
    ]
  }
];
