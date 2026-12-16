-- Migration 0003: Thêm cờ ai_enabled cho bảng products (0 = tắt AI, 1 = bật AI)
-- Worker có ensureSchema() tự động thêm cột nếu chưa tồn tại.
SELECT 1;
