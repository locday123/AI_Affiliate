-- Thêm 2 cột định tuyến model 2 tầng cho AI Affiliate Studio
-- Nếu để trống (''), hệ thống tự fallback về default_model của tài khoản LLM.
ALTER TABLE ai_config ADD COLUMN script_model TEXT NOT NULL DEFAULT '';
ALTER TABLE ai_config ADD COLUMN smart_model TEXT NOT NULL DEFAULT '';
