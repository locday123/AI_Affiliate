-- Hỗ trợ đa provider giọng nói (elevenlabs | everai) trong bảng elevenlabs_accounts
ALTER TABLE elevenlabs_accounts ADD COLUMN provider TEXT NOT NULL DEFAULT 'elevenlabs';
