-- Ágape: consolidate duplicate accepted conversations for the same pair.
-- Keep the conversation with the newest activity and move its messages before removing duplicates.
CREATE TEMP TABLE agape_accepted_conversation_dedup ON COMMIT DROP AS
SELECT
  id,
  first_value(id) OVER (
    PARTITION BY LEAST(sender_id, receiver_id), GREATEST(sender_id, receiver_id)
    ORDER BY
      COALESCE(
        (SELECT max(m.created_at) FROM public.messages m WHERE m.request_id = c.id),
        c.updated_at,
        c.created_at
      ) DESC,
      c.created_at DESC,
      c.id
  ) AS canonical_id
FROM public.connection_requests c
WHERE status = 'accepted';

UPDATE public.messages m
SET request_id = d.canonical_id
FROM agape_accepted_conversation_dedup d
WHERE m.request_id = d.id
  AND d.id <> d.canonical_id;

DELETE FROM public.connection_requests c
USING agape_accepted_conversation_dedup d
WHERE c.id = d.id
  AND d.id <> d.canonical_id;

-- Prevent duplicate accepted chats for the same two members, regardless of direction.
CREATE UNIQUE INDEX IF NOT EXISTS connection_requests_one_accepted_per_pair_idx
ON public.connection_requests (
  LEAST(sender_id, receiver_id),
  GREATEST(sender_id, receiver_id)
)
WHERE status = 'accepted';

-- Ensure the existing private chat bucket accepts common browser and iPhone formats.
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

-- Reassert the existing owner-folder upload rule without making the bucket public.
DROP POLICY IF EXISTS agape_chat_media_upload_own ON storage.objects;
CREATE POLICY agape_chat_media_upload_own
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'agape-chat-media'
  AND (storage.foldername(name))[1] = auth.uid()::text
);
