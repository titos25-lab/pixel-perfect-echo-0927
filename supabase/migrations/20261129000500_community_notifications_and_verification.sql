-- Estruturas de comunidade, notificações e verificação do Ágape.
-- Aplicar no Supabase SQL Editor antes de utilizar estas funcionalidades.

-- Seguir membros e guardar favoritos.
create table if not exists public.member_follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references auth.users(id) on delete cascade,
  followed_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint member_follows_not_self check (follower_id <> followed_id),
  constraint member_follows_unique unique (follower_id, followed_id)
);
create table if not exists public.member_favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint member_favorites_not_self check (user_id <> member_id),
  constraint member_favorites_unique unique (user_id, member_id)
);
alter table public.member_follows enable row level security;
alter table public.member_favorites enable row level security;
drop policy if exists "Members can read follows" on public.member_follows;
create policy "Members can read follows" on public.member_follows for select to authenticated using (true);
drop policy if exists "Members can follow as themselves" on public.member_follows;
create policy "Members can follow as themselves" on public.member_follows for insert to authenticated with check (auth.uid() = follower_id and follower_id <> followed_id);
drop policy if exists "Members can unfollow as themselves" on public.member_follows;
create policy "Members can unfollow as themselves" on public.member_follows for delete to authenticated using (auth.uid() = follower_id);
drop policy if exists "Members can read own favorites" on public.member_favorites;
create policy "Members can read own favorites" on public.member_favorites for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Members can save own favorites" on public.member_favorites;
create policy "Members can save own favorites" on public.member_favorites for insert to authenticated with check (auth.uid() = user_id and user_id <> member_id);
drop policy if exists "Members can remove own favorites" on public.member_favorites;
create policy "Members can remove own favorites" on public.member_favorites for delete to authenticated using (auth.uid() = user_id);
create index if not exists member_follows_followed_idx on public.member_follows(followed_id);
create index if not exists member_favorites_member_idx on public.member_favorites(member_id);

-- Caixa de notificações privada por destinatário.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  kind text not null,
  title text not null,
  body text not null default '',
  target_url text not null default '/notificacoes',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.notifications enable row level security;
drop policy if exists "Members can read own notifications" on public.notifications;
create policy "Members can read own notifications" on public.notifications for select to authenticated using (auth.uid() = recipient_id);
drop policy if exists "Members can mark own notifications read" on public.notifications;
create policy "Members can mark own notifications read" on public.notifications for update to authenticated using (auth.uid() = recipient_id) with check (auth.uid() = recipient_id);
create index if not exists notifications_recipient_created_idx on public.notifications(recipient_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications(recipient_id) where is_read = false;

create or replace function public.create_agape_notification(
  _recipient uuid, _actor uuid, _kind text, _title text, _body text, _target text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if _recipient is not null and (_actor is null or _recipient <> _actor) then
    insert into public.notifications(recipient_id, actor_id, kind, title, body, target_url)
    values (_recipient, _actor, _kind, _title, coalesce(_body, ''), coalesce(_target, '/notificacoes'));
  end if;
end;
$$;
revoke all on function public.create_agape_notification(uuid,uuid,text,text,text,text) from public, anon, authenticated;

create or replace function public.notify_agape_post_like()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner_id uuid;
begin
  select author_id into owner_id from public.posts where id = new.post_id;
  perform public.create_agape_notification(owner_id, new.user_id, 'like', 'Gostou da tua publicação', 'Alguém reagiu à tua publicação.', '/feed');
  return new;
end; $$;
drop trigger if exists agape_post_like_notification on public.post_likes;
create trigger agape_post_like_notification after insert on public.post_likes for each row execute function public.notify_agape_post_like();

create or replace function public.notify_agape_post_reaction()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner_id uuid;
begin
  select author_id into owner_id from public.posts where id = new.post_id;
  perform public.create_agape_notification(owner_id, new.user_id, 'reaction', 'Reagiu à tua publicação', 'Alguém deixou uma reacção na tua publicação.', '/feed');
  return new;
end; $$;
drop trigger if exists agape_post_reaction_notification on public.post_reactions;
create trigger agape_post_reaction_notification after insert on public.post_reactions for each row execute function public.notify_agape_post_reaction();

create or replace function public.notify_agape_post_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner_id uuid;
begin
  select author_id into owner_id from public.posts where id = new.post_id;
  perform public.create_agape_notification(owner_id, new.author_id, 'comment', 'Comentou a tua publicação', left(new.body, 180), '/feed');
  return new;
end; $$;
drop trigger if exists agape_post_comment_notification on public.post_comments;
create trigger agape_post_comment_notification after insert on public.post_comments for each row execute function public.notify_agape_post_comment();

create or replace function public.notify_agape_follow()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.create_agape_notification(new.followed_id, new.follower_id, 'follow', 'Novo seguidor', 'Alguém começou a seguir o teu perfil.', '/conexoes');
  return new;
end; $$;
drop trigger if exists agape_follow_notification on public.member_follows;
create trigger agape_follow_notification after insert on public.member_follows for each row execute function public.notify_agape_follow();

create or replace function public.notify_agape_connection()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.create_agape_notification(new.receiver_id, new.sender_id, 'connection', 'Novo pedido de conexão', 'Alguém gostaria de te conhecer.', '/conexoes');
  elsif new.status = 'accepted' and old.status is distinct from new.status then
    perform public.create_agape_notification(new.sender_id, new.receiver_id, 'connection', 'O teu pedido foi aceite', 'Já podem conversar no Ágape.', '/mensagens');
  end if;
  return new;
end; $$;
drop trigger if exists agape_connection_insert_notification on public.connection_requests;
create trigger agape_connection_insert_notification after insert on public.connection_requests for each row execute function public.notify_agape_connection();
drop trigger if exists agape_connection_update_notification on public.connection_requests;
create trigger agape_connection_update_notification after update of status on public.connection_requests for each row execute function public.notify_agape_connection();

create or replace function public.notify_agape_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare recipient uuid;
begin
  select case when sender_id = new.sender_id then receiver_id else sender_id end
    into recipient
    from public.connection_requests where id = new.request_id and status = 'accepted';
  perform public.create_agape_notification(recipient, new.sender_id, 'message', 'Nova mensagem', left(coalesce(new.body, 'Enviou um anexo.'), 120), '/mensagens');
  return new;
end; $$;
drop trigger if exists agape_message_notification on public.messages;
create trigger agape_message_notification after insert on public.messages for each row execute function public.notify_agape_message();

-- Pedidos de verificação: a aprovação continua a exigir revisão humana por um administrador.
create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  reason text not null default '' check (char_length(reason) <= 500),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);
create unique index if not exists verification_one_pending_per_user
  on public.verification_requests(user_id) where status = 'pending';
alter table public.verification_requests enable row level security;
drop policy if exists "Members can read own verification requests" on public.verification_requests;
create policy "Members can read own verification requests" on public.verification_requests for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Members can create own verification requests" on public.verification_requests;
create policy "Members can create own verification requests" on public.verification_requests for insert to authenticated with check (auth.uid() = user_id and status = 'pending');

-- Activar eventos INSERT em tempo real para a caixa de notificações, se a publicação existir.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
     ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- Ao aprovar/rejeitar um pedido, actualizar o selo público e avisar o membro.
create or replace function public.apply_agape_verification_review()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('approved','rejected') then
    update public.member_profiles
      set is_verified = (new.status = 'approved')
      where user_id = new.user_id;
    perform public.create_agape_notification(
      new.user_id, new.reviewed_by, 'verification',
      case when new.status = 'approved' then 'Perfil verificado' else 'Verificação não aprovada' end,
      case when new.status = 'approved' then 'O teu perfil recebeu o selo de verificação.' else 'O teu pedido de verificação foi analisado. Podes consultar a equipa para mais informações.' end,
      '/verificacao'
    );
    new.reviewed_at := coalesce(new.reviewed_at, now());
  end if;
  return new;
end; $$;
drop trigger if exists agape_verification_review on public.verification_requests;
create trigger agape_verification_review before update of status on public.verification_requests
for each row execute function public.apply_agape_verification_review();
