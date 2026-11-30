-- Social graph, notifications, profile verification and chat media for Agape
create table if not exists public.member_follows (
 id uuid primary key default gen_random_uuid(),
 follower_id uuid not null references auth.users(id) on delete cascade,
 followed_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 unique(follower_id,followed_id),
 check(follower_id<>followed_id)
);
create table if not exists public.member_favorites (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 member_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 unique(user_id,member_id),
 check(user_id<>member_id)
);
create table if not exists public.notifications (
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid not null references auth.users(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete cascade,
 kind text not null check(kind in ('follow','connection','message','comment','reaction','favorite','system')),
 title text not null,
 body text not null default '',
 target_url text not null default '/feed',
 is_read boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.verification_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 full_name text not null,
 reason text not null default '',
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.member_follows enable row level security;
alter table public.member_favorites enable row level security;
alter table public.notifications enable row level security;
alter table public.verification_requests enable row level security;
drop policy if exists "Members read follows" on public.member_follows;
create policy "Members read follows" on public.member_follows for select to authenticated using(true);
drop policy if exists "Members follow themselves" on public.member_follows;
create policy "Members follow themselves" on public.member_follows for insert to authenticated with check(auth.uid()=follower_id);
drop policy if exists "Members unfollow themselves" on public.member_follows;
create policy "Members unfollow themselves" on public.member_follows for delete to authenticated using(auth.uid()=follower_id);
drop policy if exists "Members manage own favorites" on public.member_favorites;
create policy "Members read own favorites" on public.member_favorites for select to authenticated using(auth.uid()=user_id);
drop policy if exists "Members add own favorites" on public.member_favorites;
create policy "Members add own favorites" on public.member_favorites for insert to authenticated with check(auth.uid()=user_id);
drop policy if exists "Members remove own favorites" on public.member_favorites;
create policy "Members remove own favorites" on public.member_favorites for delete to authenticated using(auth.uid()=user_id);
drop policy if exists "Members read own notifications" on public.notifications;
create policy "Members read own notifications" on public.notifications for select to authenticated using(auth.uid()=recipient_id);
drop policy if exists "Members update own notifications" on public.notifications;
create policy "Members update own notifications" on public.notifications for update to authenticated using(auth.uid()=recipient_id) with check(auth.uid()=recipient_id);
drop policy if exists "Members submit verification request" on public.verification_requests;
create policy "Members submit verification request" on public.verification_requests for insert to authenticated with check(auth.uid()=user_id and status='pending');
drop policy if exists "Members read own verification requests" on public.verification_requests;
create policy "Members read own verification requests" on public.verification_requests for select to authenticated using(auth.uid()=user_id or public.has_role(_user_id => auth.uid(), _role => 'admin'::public.app_role));
drop policy if exists "Admins review verification requests" on public.verification_requests;
create policy "Admins review verification requests" on public.verification_requests for update to authenticated using(public.has_role(_user_id => auth.uid(), _role => 'admin'::public.app_role)) with check(public.has_role(_user_id => auth.uid(), _role => 'admin'::public.app_role));
create index if not exists notifications_recipient_created_idx on public.notifications(recipient_id,created_at desc);
create index if not exists follows_followed_idx on public.member_follows(followed_id);
create index if not exists verification_user_created_idx on public.verification_requests(user_id,created_at desc);
alter table public.messages add column if not exists media_path text;
alter table public.messages add column if not exists media_type text check(media_type is null or media_type in ('image','audio'));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('agape-chat-media','agape-chat-media',false,20971520,array['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','audio/mpeg','audio/ogg','audio/wav','audio/x-m4a'])
on conflict(id) do update set public=false,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Chat members read conversation media" on storage.objects;
create policy "Chat members read conversation media" on storage.objects for select to authenticated using(bucket_id='agape-chat-media' and exists(select 1 from public.messages m join public.connection_requests c on c.id=m.request_id where m.media_path=name and auth.uid() in(c.sender_id,c.receiver_id) and c.status='accepted'));
drop policy if exists "Chat members upload own media" on storage.objects;
create policy "Chat members upload own media" on storage.objects for insert to authenticated with check(bucket_id='agape-chat-media' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Chat members delete own media" on storage.objects;
create policy "Chat members delete own media" on storage.objects for delete to authenticated using(bucket_id='agape-chat-media' and (storage.foldername(name))[1]=auth.uid()::text);
create or replace function public.agape_notify(p_recipient uuid,p_actor uuid,p_kind text,p_title text,p_body text,p_target text)
returns void language plpgsql security definer set search_path=public as $$
begin
 if p_recipient is not null and p_actor is distinct from p_recipient then
  insert into public.notifications(recipient_id,actor_id,kind,title,body,target_url)
  values(p_recipient,p_actor,p_kind,p_title,p_body,p_target);
 end if;
end; $$;
create or replace function public.agape_notify_follow() returns trigger language plpgsql security definer set search_path=public as $$
declare actor_name text;
begin
 select display_name into actor_name from public.member_profiles where user_id=new.follower_id;
 perform public.agape_notify(new.followed_id,new.follower_id,'follow','Novo seguidor',coalesce(actor_name,'Alguém')||' começou a seguir-te.','/descobrir');
 return new;
end; $$;
drop trigger if exists agape_follow_notification on public.member_follows;
create trigger agape_follow_notification after insert on public.member_follows for each row execute function public.agape_notify_follow();
create or replace function public.agape_notify_connection() returns trigger language plpgsql security definer set search_path=public as $$
declare actor uuid;
begin
 if tg_op='INSERT' then
  actor:=new.sender_id;
  perform public.agape_notify(new.receiver_id,actor,'connection','Novo pedido de conexão','Alguém quer conhecer-te no Ágape.','/mensagens');
 elsif tg_op='UPDATE' then
  if old.status is distinct from new.status and new.status='accepted' then
   actor:=new.receiver_id;
   perform public.agape_notify(new.sender_id,actor,'connection','Conexão aceite','O teu pedido foi aceite. Já podem conversar.','/mensagens');
  end if;
 end if;
 return new;
end; $$;
drop trigger if exists agape_connection_notification on public.connection_requests;
drop trigger if exists agape_connection_accepted_notification on public.connection_requests;
create trigger agape_connection_notification after insert on public.connection_requests for each row execute function public.agape_notify_connection();
create trigger agape_connection_accepted_notification after update of status on public.connection_requests for each row execute function public.agape_notify_connection();
create or replace function public.agape_notify_message() returns trigger language plpgsql security definer set search_path=public as $$
declare recipient uuid;
begin
 select case when sender_id=new.sender_id then receiver_id else sender_id end into recipient
 from public.connection_requests where id=new.request_id and status='accepted';
 perform public.agape_notify(recipient,new.sender_id,'message','Nova mensagem','Recebeste uma nova mensagem.','/mensagens');
 return new;
end; $$;
drop trigger if exists agape_message_notification on public.messages;
create trigger agape_message_notification after insert on public.messages for each row execute function public.agape_notify_message();
create or replace function public.agape_notify_comment() returns trigger language plpgsql security definer set search_path=public as $$
declare recipient uuid; actor_name text;
begin
 select author_id into recipient from public.posts where id=new.post_id;
 select display_name into actor_name from public.member_profiles where user_id=new.author_id;
 perform public.agape_notify(recipient,new.author_id,'comment','Novo comentário',coalesce(actor_name,'Alguém')||' comentou a tua publicação.','/feed');
 return new;
end; $$;
drop trigger if exists agape_comment_notification on public.post_comments;
create trigger agape_comment_notification after insert on public.post_comments for each row execute function public.agape_notify_comment();
create or replace function public.agape_notify_reaction() returns trigger language plpgsql security definer set search_path=public as $$
declare recipient uuid;
begin
 select author_id into recipient from public.posts where id=new.post_id;
 perform public.agape_notify(recipient,new.user_id,'reaction','Nova reacção','Alguém reagiu à tua publicação.','/feed');
 return new;
end; $$;
drop trigger if exists agape_reaction_notification on public.post_reactions;
create trigger agape_reaction_notification after insert on public.post_reactions for each row execute function public.agape_notify_reaction();

-- Prevent multiple simultaneous pending verification requests per member.
create unique index if not exists verification_one_pending_per_user
on public.verification_requests(user_id) where status='pending';
-- Apply verified badge only after an administrator approves a request.
create or replace function public.agape_apply_verification_decision()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status is distinct from old.status and new.status in ('approved','rejected') then
  if new.status='approved' then
   update public.member_profiles set is_verified=true,updated_at=now() where user_id=new.user_id;
   perform public.agape_notify(new.user_id,null,'system','Perfil verificado','A equipa Ágape aprovou a tua verificação.','/verificacao');
  else
   perform public.agape_notify(new.user_id,null,'system','Verificação não aprovada','O teu pedido não foi aprovado. Podes consultar a equipa Ágape.','/verificacao');
  end if;
 end if;
 return new;
end; $$;
drop trigger if exists agape_verification_decision on public.verification_requests;
create trigger agape_verification_decision after update of status on public.verification_requests
for each row execute function public.agape_apply_verification_decision();
-- Enable live notification delivery when the Supabase Realtime publication exists.
do $$
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
  alter publication supabase_realtime add table public.notifications;
 end if;
end $$;

-- These SECURITY DEFINER helpers are only callable by their table triggers.
revoke all on function public.agape_notify(uuid,uuid,text,text,text,text) from public, anon, authenticated;
revoke all on function public.agape_notify_follow() from public, anon, authenticated;
revoke all on function public.agape_notify_connection() from public, anon, authenticated;
revoke all on function public.agape_notify_message() from public, anon, authenticated;
revoke all on function public.agape_notify_comment() from public, anon, authenticated;
revoke all on function public.agape_notify_reaction() from public, anon, authenticated;
revoke all on function public.agape_apply_verification_decision() from public, anon, authenticated;

-- Super Like: separado do pedido de conversa, sem duplicados por remetente/destinatário.
create table if not exists public.super_likes (
 id uuid primary key default gen_random_uuid(),
 sender_id uuid not null references auth.users(id) on delete cascade,
 receiver_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 unique(sender_id,receiver_id),
 check(sender_id<>receiver_id)
);
alter table public.super_likes enable row level security;
drop policy if exists "Members read their super likes" on public.super_likes;
create policy "Members read their super likes" on public.super_likes
 for select to authenticated using(auth.uid()=sender_id or auth.uid()=receiver_id);
drop policy if exists "Members send their own super likes" on public.super_likes;
create policy "Members send their own super likes" on public.super_likes
 for insert to authenticated with check(auth.uid()=sender_id and sender_id<>receiver_id);
create index if not exists super_likes_receiver_created_idx on public.super_likes(receiver_id,created_at desc);

create or replace function public.agape_notify_super_like()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 perform public.agape_notify(new.receiver_id,new.sender_id,'super_like','Recebeste um Super Like','Alguém destacou o teu perfil com um Super Like.','/descobrir');
 return new;
end; $$;
drop trigger if exists agape_super_like_notification on public.super_likes;
create trigger agape_super_like_notification after insert on public.super_likes
 for each row execute function public.agape_notify_super_like();
revoke all on function public.agape_notify_super_like() from public,anon,authenticated;


-- Actualizar os Stories em tempo real para os membros que estão ligados.
do $$
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='stories') then
  alter publication supabase_realtime add table public.stories;
 end if;
end $$;
