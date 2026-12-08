-- Keep conversation ordering in sync with the newest message.
create or replace function public.agape_touch_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.connection_requests
     set updated_at = new.created_at
   where id = new.request_id;
  return new;
end;
$$;

drop trigger if exists agape_touch_conversation_on_message on public.messages;
create trigger agape_touch_conversation_on_message
after insert on public.messages
for each row execute function public.agape_touch_conversation_on_message();
