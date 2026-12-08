-- Ágape: mensagens directas sem pedido prévio e contadores de mensagens por ler.
-- A conversa é criada como aceite quando o primeiro membro envia uma mensagem.
create or replace function public.agape_start_direct_conversation(p_receiver_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_id uuid := auth.uid();
  conversation_id uuid;
  clean_body text := trim(coalesce(p_body, ''));
begin
  if actor_id is null then
    raise exception 'Authentication required';
  end if;
  if p_receiver_id is null or p_receiver_id = actor_id then
    raise exception 'Invalid recipient';
  end if;
  if char_length(clean_body) < 1 or char_length(clean_body) > 4000 then
    raise exception 'Message must contain between 1 and 4000 characters';
  end if;

  select id into conversation_id
  from public.connection_requests
  where (sender_id = actor_id and receiver_id = p_receiver_id)
     or (sender_id = p_receiver_id and receiver_id = actor_id)
  order by case when status = 'accepted' then 0 when status = 'pending' then 1 else 2 end,
           updated_at desc nulls last, created_at desc
  limit 1
  for update;

  if conversation_id is null then
    insert into public.connection_requests(sender_id, receiver_id, initial_message, status)
    values (actor_id, p_receiver_id, clean_body, 'accepted')
    returning id into conversation_id;
  else
    if exists (select 1 from public.connection_requests where id = conversation_id and status = 'declined') then
      raise exception 'This conversation is unavailable';
    end if;
    update public.connection_requests
      set status = 'accepted', updated_at = now()
      where id = conversation_id;
  end if;

  insert into public.messages(request_id, sender_id, body)
  values (conversation_id, actor_id, clean_body);

  return conversation_id;
end;
$$;

revoke all on function public.agape_start_direct_conversation(uuid, text) from public, anon;
grant execute on function public.agape_start_direct_conversation(uuid, text) to authenticated;

-- Remover os triggers antigos para evitar notificações duplicadas de pedido.
drop trigger if exists agape_connection_insert_notification on public.connection_requests;
drop trigger if exists agape_connection_update_notification on public.connection_requests;

-- Pedidos directos já nascem aceites e não devem gerar uma notificação de pedido.
create or replace function public.agape_notify_connection()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      perform public.agape_notify(
        new.receiver_id, new.sender_id, 'connection',
        'Novo pedido de conexão', 'Alguém quer conhecer-te no Ágape.', '/mensagens'
      );
    end if;
  elsif tg_op = 'UPDATE' then
    if old.status is distinct from new.status and new.status = 'accepted' and old.status = 'pending' then
      perform public.agape_notify(
        new.sender_id, new.receiver_id, 'connection',
        'Conexão aceite', 'O teu pedido foi aceite. Já podem conversar.', '/mensagens'
      );
    end if;
  end if;
  return new;
end;
$$;

-- Mensagens novas são sinalizadas no separador Mensagens, não na caixa de Notificações.
drop trigger if exists agape_message_notification on public.messages;

-- Garantir actualização em tempo real dos contadores de mensagens.
do $$
begin
  if exists(select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
