-- Migration 0006: Thêm bảng video_images hỗ trợ 1 kịch bản/video có nhiều ảnh cảnh quay (storyboard)
CREATE TABLE IF NOT EXISTS video_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id INTEGER NOT NULL,
  image_url TEXT NOT NULL,
  scene_label TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_video_images_video
  ON video_images(video_id, sort_order ASC, id ASC);

-- Đồng bộ các ảnh bìa cũ từ videos.thumbnail_url (nếu chưa có trong video_images)
INSERT INTO video_images (video_id, image_url, scene_label, sort_order)
SELECT id, thumbnail_url, 'Cảnh 1', 0
FROM videos
WHERE thumbnail_url IS NOT NULL
  AND TRIM(thumbnail_url) != ''
  AND NOT EXISTS (
    SELECT 1 FROM video_images vi WHERE vi.video_id = videos.id
  );
