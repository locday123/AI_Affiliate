-- Dữ liệu mẫu khởi tạo cho ai_affiliate (v13)
INSERT OR IGNORE INTO hashtags (id, tag, category, niche, growth_score, is_active) VALUES
  (1, '#xuhuong', 'trend', 'Chung', 9.5, 1),
  (2, '#tiktokmademebuyit', 'conversion', 'Chung', 9.2, 1),
  (3, '#giadungthongminh', 'niche', 'Gia dụng', 8.8, 1),
  (4, '#reviewcongnghe', 'niche', 'Công nghệ', 8.6, 1),
  (5, '#dealhotshopee', 'conversion', 'Chung', 8.4, 1);

INSERT OR IGNORE INTO prompts (id, prompt_key, name, model_name, version, system_prompt, user_template, is_active) VALUES
  (
    1,
    'script_hook_cta',
    'Kịch bản Review ngắn 30s chuẩn chuyển đổi',
    'google/gemini-3.1-flash-lite',
    1,
    'Bạn là chuyên gia viết kịch bản video ngắn TikTok/Shopee Video chuyển đổi cao, ngôn ngữ tự nhiên, đánh trúng nỗi đau người dùng trong 3 giây đầu.',
    'Sản phẩm: {{title}}
Giá bán: {{price}} VND
Điểm nổi bật: {{highlights}}
Hashtags gợi ý: {{hashtags}}
Hãy viết JSON gồm: title_caption, hook_text, script_body, cta_text.',
    1
  );

INSERT OR IGNORE INTO ai_schedules (id, name, prompt_key, cron_expr, min_hot_score, batch_size, target_status, is_active, last_run_status, last_run_summary) VALUES
  (1, 'Tự động tạo kịch bản SP nổi bật mỗi 2 giờ', 'script_hook_cta', '0 */2 * * *', 0, 3, 'pending_approval', 1, 'idle', 'Chờ lịch chạy tự động hoặc chạy thủ công');
