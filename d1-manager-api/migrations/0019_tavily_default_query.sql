-- Migration 0019: Đổi query_template mặc định sang '{title}' khi đã dùng country='vietnam'
UPDATE tavily_config
SET query_template = '{title}', updated_at = datetime('now')
WHERE id = 1 AND query_template = 'Mua {title} tại Việt Nam';
