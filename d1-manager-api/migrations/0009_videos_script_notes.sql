-- Migration 0009: Bổ sung cột script_notes (Ghi chú cảnh quay, không gửi TTS) cho bảng videos
ALTER TABLE videos ADD COLUMN script_notes TEXT;
