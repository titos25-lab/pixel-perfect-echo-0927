-- Confirmação segura de leitura das mensagens do Ágape
create or replace function public.mark_conversation_messages_read(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if not exists (
    select 1 from public.connection_requests
    where id = p_request_id
      and status = 'accepted'
      and auth.uid() in (sender_id, receiver_id)
  ) then
    raise exception 'Conversation not available';
  end if;
  update public.messages
  set read_at = now()
  where request_id = p_request_id
    and sender_id <> auth.uid()
    and read_at is null;
end;
$$;
revoke all on function public.mark_conversation_messages_read(uuid) from public;
grant execute on function public.mark_conversation_messages_read(uuid) to authenticated;
