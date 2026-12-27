-- Migration 0023: Chế độ Hybrid (Auto / Hybrid / Manual), khóa tay (manual_override / locked_by_user),
-- trạng thái từng bước sản xuất, điểm QA và bảng nhật ký quyết định chung (ai_decision_logs).

ALTER TABLE ai_config ADD COLUMN autopilot_mode TEXT NOT NULL DEFAULT 'hybrid';

ALTER TABLE products ADD COLUMN locked_by_user INTEGER NOT NULL DEFAULT 0;

ALTER TABLE videos ADD COLUMN manual_override INTEGER NOT NULL DEFAULT 0;
ALTER TABLE videos ADD COLUMN lock_owner TEXT;
ALTER TABLE videos ADD COLUMN locked_at TEXT;
ALTER TABLE videos ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE videos ADD COLUMN last_error TEXT;
ALTER TABLE videos ADD COLUMN qa_score INTEGER;
ALTER TABLE videos ADD COLUMN qa_notes TEXT;
ALTER TABLE videos ADD COLUMN script_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE videos ADD COLUMN image_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE videos ADD COLUMN audio_status TEXT NOT NULL DEFAULT 'pending';

CREATE TABLE IF NOT EXISTS ai_decision_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL DEFAULT 'ai',
  action TEXT NOT NULL,
  target_type TEXT,
  target_id INTEGER,
  reason TEXT,
  meta_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ai_decision_logs_created_at
  ON ai_decision_logs(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_ai_decision_logs_target
  ON ai_decision_logs(target_type, target_id, id DESC);
