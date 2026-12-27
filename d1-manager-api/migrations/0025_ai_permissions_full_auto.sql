-- Migration 0025: Bật full quyền 'auto' cho toàn bộ 26 tool trong bảng ai_permissions
-- (Người dùng vẫn có thể gạt từng quyền về 'propose' hoặc 'off' bất kỳ lúc nào trong tab Quyền AI)
UPDATE ai_permissions
SET mode = 'auto',
    max_per_day = NULL,
    updated_at = datetime('now');
