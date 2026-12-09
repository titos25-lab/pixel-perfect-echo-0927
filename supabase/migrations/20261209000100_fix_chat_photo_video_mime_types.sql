-- Allow common iPhone photo and video formats in private Ágape chats.
-- Keep the existing private bucket and participant-only RLS policies unchanged.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'agape-chat-media',
  'agape-chat-media',
  false,
  20971520,
  ARRAY[
    'image/jpeg','image/png','image/webp','image/heic','image/heif',
    'audio/webm','audio/mp4','audio/mpeg','audio/ogg','audio/wav','audio/x-wav','audio/x-m4a',
    'video/mp4','video/webm','video/quicktime','video/x-m4v'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
