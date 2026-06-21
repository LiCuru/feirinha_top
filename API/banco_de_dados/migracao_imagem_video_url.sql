-- migracao_imagem_video_url.sql
--
-- Adds the optional `video_url` column to `imagem`, enabling a YouTube video to
-- be stored as an image row (imagem_url = the YouTube thumbnail, video_url = the
-- link) so it appears in plantio/colheita/processamento carousels like a photo.
--
-- Idempotent: safe to run more than once.

ALTER TABLE imagem ADD COLUMN IF NOT EXISTS video_url TEXT;

COMMENT ON COLUMN imagem.video_url IS
  'Optional YouTube link. When set, the row is a video: imagem_url holds the YouTube thumbnail and the UI overlays a play button linking here. NULL for plain photos.';
