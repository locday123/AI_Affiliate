-- Phân tách ảnh gốc ('raw') và ảnh AI của sản phẩm ('ai') trong bảng product_images
ALTER TABLE product_images ADD COLUMN source TEXT NOT NULL DEFAULT 'raw';
