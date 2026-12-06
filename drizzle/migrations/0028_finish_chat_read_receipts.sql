CREATE OR REPLACE FUNCTION public.mark_conversation_messages_read(p_request_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.connection_requests c WHERE c.id=p_request_id AND c.status='accepted' AND auth.uid() IN (c.sender_id,c.receiver_id) AND NOT public.is_blocked_pair(c.sender_id,c.receiver_id)) THEN RAISE EXCEPTION 'Conversa indisponível'; END IF;
UPDATE public.messages SET read_at=now() WHERE request_id=p_request_id AND sender_id<>auth.uid() AND read_at IS NULL;
END; $$;
REVOKE ALL ON FUNCTION public.mark_conversation_messages_read(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mark_conversation_messages_read(uuid) TO authenticated,service_role;