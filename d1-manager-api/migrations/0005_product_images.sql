-- Migration 0005: Thêm bảng product_images hỗ trợ 1 sản phẩm có nhiều ảnh
CREATE TABLE IF NOT EXISTS product_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  image_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_product_images_product
  ON product_images(product_id, sort_order ASC, id ASC);

-- Đồng bộ các ảnh bìa cũ từ products.thumbnail_url (nếu chưa có trong product_images)
INSERT INTO product_images (product_id, image_url, sort_order)
SELECT id, thumbnail_url, 0
FROM products
WHERE thumbnail_url IS NOT NULL
  AND TRIM(thumbnail_url) != ''
  AND NOT EXISTS (
    SELECT 1 FROM product_images pi WHERE pi.product_id = products.id
  );
