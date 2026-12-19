-- Migration 0011: Thêm cột lưu API key mã hóa AES-GCM cho Requesty và OpenRouter trong bảng ai_config
ALTER TABLE ai_config ADD COLUMN requesty_key_encrypted TEXT;
ALTER TABLE ai_config ADD COLUMN requesty_key_hint TEXT;
ALTER TABLE ai_config ADD COLUMN openrouter_key_encrypted TEXT;
ALTER TABLE ai_config ADD COLUMN openrouter_key_hint TEXT;
