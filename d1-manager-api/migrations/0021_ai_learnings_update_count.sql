-- Migration 0021: Theo dõi số lần cập nhật (update_count) và lịch sử thay đổi (history_json) của ai_learnings
ALTER TABLE ai_learnings ADD COLUMN update_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ai_learnings ADD COLUMN history_json TEXT NOT NULL DEFAULT '[]';
