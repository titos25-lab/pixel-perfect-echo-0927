-- Ágape chat: private media bucket and participant-only message access.
-- Apply this migration in the Supabase SQL Editor or through the Supabase CLI.

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agape_messages_read_participants ON public.messages;
CREATE POLICY agape_messages_read_participants
ON public.messages FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.connection_requests r
    WHERE r.id = messages.request_id
      AND r.status = 'accepted'
      AND auth.uid() IN (r.sender_id, r.receiver_id)
  )
);

DROP POLICY IF EXISTS agape_messages_send_participants ON public.messages;
CREATE POLICY agape_messages_send_participants
ON public.messages FOR INSERT TO authenticated
WITH CHECK (
  sender_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.connection_requests r
    WHERE r.id = messages.request_id
      AND r.status = 'accepted'
      AND auth.uid() IN (r.sender_id, r.receiver_id)
  )
);

DROP POLICY IF EXISTS agape_messages_update_read_receipt ON public.messages;
CREATE POLICY agape_messages_update_read_receipt
ON public.messages FOR UPDATE TO authenticated
USING (
  sender_id <> auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.connection_requests r
    WHERE r.id = messages.request_id
      AND r.status = 'accepted'
      AND auth.uid() IN (r.sender_id, r.receiver_id)
  )
)
WITH CHECK (
  sender_id <> auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.connection_requests r
    WHERE r.id = messages.request_id
      AND r.status = 'accepted'
      AND auth.uid() IN (r.sender_id, r.receiver_id)
  )
);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'agape-chat-media',
  'agape-chat-media',
  false,
  20971520,
  ARRAY['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','audio/mpeg','audio/ogg','audio/wav','audio/x-m4a']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS agape_chat_media_upload_own ON storage.objects;
CREATE POLICY agape_chat_media_upload_own
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'agape-chat-media'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS agape_chat_media_read_participants ON storage.objects;
CREATE POLICY agape_chat_media_read_participants
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'agape-chat-media'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR EXISTS (
      SELECT 1
      FROM public.messages m
      JOIN public.connection_requests r ON r.id = m.request_id
      WHERE m.media_path = storage.objects.name
        AND r.status = 'accepted'
        AND auth.uid() IN (r.sender_id, r.receiver_id)
    )
  )
);

DROP POLICY IF EXISTS agape_chat_media_delete_own ON storage.objects;
CREATE POLICY agape_chat_media_delete_own
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'agape-chat-media'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;
END $$;
