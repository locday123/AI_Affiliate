-- Migration 0002: Đảm bảo bảng videos có đủ các cột kịch bản & hashtags_used
-- Lưu ý: SQLite/D1 không hỗ trợ ALTER TABLE ADD COLUMN IF NOT EXISTS trực tiếp trong mọi phiên bản,
-- Worker đã có ensureSchema() tự kiểm tra PRAGMA table_info(videos) và bổ sung cột còn thiếu.
SELECT 1;
