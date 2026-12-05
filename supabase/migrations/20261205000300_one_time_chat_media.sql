-- Ágape: one-time media messages (photo/audio) in private chats.
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS view_once boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS viewed_at timestamptz;

CREATE INDEX IF NOT EXISTS messages_one_time_unopened_idx
  ON public.messages(request_id, created_at)
  WHERE view_once = true AND viewed_at IS NULL;

-- Atomically consume a one-time attachment. Only the conversation recipient can open it.
CREATE OR REPLACE FUNCTION public.consume_one_time_message(p_message_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  changed integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.messages m
  SET viewed_at = now()
  FROM public.connection_requests r
  WHERE m.id = p_message_id
    AND m.request_id = r.id
    AND r.status = 'accepted'
    AND m.view_once = true
    AND m.viewed_at IS NULL
    AND m.media_path IS NOT NULL
    AND auth.uid() = CASE
      WHEN m.sender_id = r.sender_id THEN r.receiver_id
      ELSE r.sender_id
    END;

  GET DIAGNOSTICS changed = ROW_COUNT;
  RETURN changed = 1;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_one_time_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_one_time_message(uuid) TO authenticated;

-- Remove older permissive read policies so a consumed one-time file cannot
-- be signed again by either participant.
DROP POLICY IF EXISTS "Chat members read conversation media" ON storage.objects;
DROP POLICY IF EXISTS agape_chat_media_read_participants ON storage.objects;
CREATE POLICY agape_chat_media_read_participants
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'agape-chat-media'
  AND EXISTS (
    SELECT 1
    FROM public.messages m
    JOIN public.connection_requests r ON r.id = m.request_id
    WHERE m.media_path = storage.objects.name
      AND r.status = 'accepted'
      AND auth.uid() IN (r.sender_id, r.receiver_id)
      AND (
        m.view_once = false
        OR (
          m.view_once = true
          AND m.viewed_at IS NULL
          AND auth.uid() = CASE
            WHEN m.sender_id = r.sender_id THEN r.receiver_id
            ELSE r.sender_id
          END
        )
      )
  )
);
