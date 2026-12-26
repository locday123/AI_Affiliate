-- Migration 0018: Thêm cột country (mặc định 'vietnam') cho bảng tavily_config
ALTER TABLE tavily_config ADD COLUMN country TEXT NOT NULL DEFAULT 'vietnam';
