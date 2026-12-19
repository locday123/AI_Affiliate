-- Lưu URL audio MP3 (ElevenLabs -> Cloudinary) cho từng kịch bản/video
ALTER TABLE videos ADD COLUMN audio_url TEXT;
ALTER TABLE videos ADD COLUMN audio_public_id TEXT;
