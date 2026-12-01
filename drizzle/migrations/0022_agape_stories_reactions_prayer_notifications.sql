
create table if not exists public.post_reactions (id uuid primary key default gen_random_uuid(), post_id uuid not null references public.posts(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, reaction text not null check (reaction in ('love','pray','haha','wow','sad','applause')), created_at timestamptz not null default now(), unique (post_id,user_id));
grant select,insert,update,delete on public.post_reactions to authenticated; grant all on public.post_reactions to service_role;
alter table public.post_reactions enable row level security;
create policy "Read reactions" on public.post_reactions for select to authenticated using (true);
create policy "Add own reaction" on public.post_reactions for insert to authenticated with check (auth.uid()=user_id);
create policy "Update own reaction" on public.post_reactions for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
create policy "Delete own reaction" on public.post_reactions for delete to authenticated using (auth.uid()=user_id);
create index if not exists post_reactions_post_id_idx on public.post_reactions(post_id);

create table if not exists public.prayer_requests (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, body text not null check (char_length(trim(body)) between 3 and 1200), is_answered boolean not null default false, created_at timestamptz not null default now());
create table if not exists public.prayer_supports (id uuid primary key default gen_random_uuid(), prayer_request_id uuid not null references public.prayer_requests(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), unique (prayer_request_id,user_id));
grant select,insert,update,delete on public.prayer_requests, public.prayer_supports to authenticated; grant all on public.prayer_requests, public.prayer_supports to service_role;
alter table public.prayer_requests enable row level security; alter table public.prayer_supports enable row level security;
create policy "Read prayers" on public.prayer_requests for select to authenticated using (true);
create policy "Create own prayer" on public.prayer_requests for insert to authenticated with check (auth.uid()=user_id);
create policy "Update own prayer" on public.prayer_requests for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
create policy "Delete own prayer" on public.prayer_requests for delete to authenticated using (auth.uid()=user_id);
create policy "Read support" on public.prayer_supports for select to authenticated using (true);
create policy "Add support" on public.prayer_supports for insert to authenticated with check (auth.uid()=user_id);
create policy "Remove support" on public.prayer_supports for delete to authenticated using (auth.uid()=user_id);
create index if not exists prayer_requests_created_at_idx on public.prayer_requests(created_at desc);

create or replace function public.mark_conversation_messages_read(p_request_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not exists (select 1 from public.connection_requests where id=p_request_id and status='accepted' and auth.uid() in (sender_id,receiver_id)) then raise exception 'Conversation not available'; end if;
 update public.messages set read_at=now() where request_id=p_request_id and sender_id<>auth.uid() and read_at is null;
end; $$;
revoke all on function public.mark_conversation_messages_read(uuid) from public, anon;
grant execute on function public.mark_conversation_messages_read(uuid) to authenticated;

create table if not exists public.stories (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, storage_path text not null unique, media_type text not null check(media_type in ('image','video')), caption text not null default '' check(char_length(caption)<=500), created_at timestamptz not null default now(), expires_at timestamptz not null default (now()+interval '24 hours'));
create table if not exists public.story_views (id uuid primary key default gen_random_uuid(), story_id uuid not null references public.stories(id) on delete cascade, viewer_id uuid not null references public.profiles(id) on delete cascade, viewed_at timestamptz not null default now(), unique(story_id,viewer_id));
grant select,insert,delete on public.stories, public.story_views to authenticated; grant all on public.stories, public.story_views to service_role;
alter table public.stories enable row level security; alter table public.story_views enable row level security;
create policy "Read active stories" on public.stories for select to authenticated using (expires_at>now());
create policy "Create own stories" on public.stories for insert to authenticated with check(auth.uid()=user_id and expires_at<=now()+interval '25 hours' and expires_at>now());
create policy "Delete own stories" on public.stories for delete to authenticated using(auth.uid()=user_id);
create policy "Owners read story views" on public.story_views for select to authenticated using(exists(select 1 from public.stories s where s.id=story_id and s.user_id=auth.uid()));
create policy "Register own story view" on public.story_views for insert to authenticated with check(auth.uid()=viewer_id and exists(select 1 from public.stories s where s.id=story_id and s.expires_at>now() and s.user_id<>auth.uid()));
create policy "Story owners read own media" on storage.objects for select to authenticated using(bucket_id='agape-stories' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Members read active story media" on storage.objects for select to authenticated using(bucket_id='agape-stories' and exists(select 1 from public.stories s where s.storage_path=name and s.expires_at>now()));
create policy "Members upload own story media" on storage.objects for insert to authenticated with check(bucket_id='agape-stories' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Members delete own story media" on storage.objects for delete to authenticated using(bucket_id='agape-stories' and (storage.foldername(name))[1]=auth.uid()::text);
create index if not exists stories_expiry_idx on public.stories(expires_at desc);

create table if not exists public.member_follows (id uuid primary key default gen_random_uuid(), follower_id uuid not null references public.profiles(id) on delete cascade, followed_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), unique(follower_id,followed_id), check(follower_id<>followed_id));
create table if not exists public.member_favorites (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, member_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), unique(user_id,member_id), check(user_id<>member_id));
create table if not exists public.notifications (id uuid primary key default gen_random_uuid(), recipient_id uuid not null references public.profiles(id) on delete cascade, actor_id uuid references public.profiles(id) on delete cascade, kind text not null check(kind in ('follow','connection','message','comment','reaction','favorite','system','super_like','verification')), title text not null, body text not null default '', target_url text not null default '/feed', is_read boolean not null default false, created_at timestamptz not null default now());
create table if not exists public.verification_requests (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, full_name text not null check (char_length(trim(full_name)) between 2 and 120), reason text not null default '' check (char_length(reason)<=500), status text not null default 'pending' check(status in ('pending','approved','rejected')), reviewed_by uuid references public.profiles(id), reviewed_at timestamptz, created_at timestamptz not null default now());
create table if not exists public.super_likes (id uuid primary key default gen_random_uuid(), sender_id uuid not null references public.profiles(id) on delete cascade, receiver_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), unique(sender_id,receiver_id), check(sender_id<>receiver_id));
grant select,insert,update,delete on public.member_follows, public.member_favorites, public.notifications, public.verification_requests, public.super_likes to authenticated;
grant all on public.member_follows, public.member_favorites, public.notifications, public.verification_requests, public.super_likes to service_role;
alter table public.member_follows enable row level security; alter table public.member_favorites enable row level security; alter table public.notifications enable row level security; alter table public.verification_requests enable row level security; alter table public.super_likes enable row level security;
create policy "Read follows" on public.member_follows for select to authenticated using(true);
create policy "Follow" on public.member_follows for insert to authenticated with check(auth.uid()=follower_id);
create policy "Unfollow" on public.member_follows for delete to authenticated using(auth.uid()=follower_id);
create policy "Read own favorites" on public.member_favorites for select to authenticated using(auth.uid()=user_id);
create policy "Add own favorites" on public.member_favorites for insert to authenticated with check(auth.uid()=user_id);
create policy "Remove own favorites" on public.member_favorites for delete to authenticated using(auth.uid()=user_id);
create policy "Read own notifications" on public.notifications for select to authenticated using(auth.uid()=recipient_id);
create policy "Update own notifications" on public.notifications for update to authenticated using(auth.uid()=recipient_id) with check(auth.uid()=recipient_id);
create policy "Submit verification" on public.verification_requests for insert to authenticated with check(auth.uid()=user_id and status='pending');
create policy "Read verification" on public.verification_requests for select to authenticated using(auth.uid()=user_id or public.has_role(auth.uid(),'admin'::public.app_role));
create policy "Admins review verification" on public.verification_requests for update to authenticated using(public.has_role(auth.uid(),'admin'::public.app_role)) with check(public.has_role(auth.uid(),'admin'::public.app_role));
create policy "Read own super likes" on public.super_likes for select to authenticated using(auth.uid() in (sender_id,receiver_id));
create policy "Send super like" on public.super_likes for insert to authenticated with check(auth.uid()=sender_id);
create index if not exists notifications_recipient_created_idx on public.notifications(recipient_id,created_at desc);
create unique index if not exists verification_one_pending_per_user on public.verification_requests(user_id) where status='pending';

alter table public.messages add column if not exists media_path text;
alter table public.messages add column if not exists media_type text check(media_type is null or media_type in ('image','audio'));
create policy "Chat members read conversation media" on storage.objects for select to authenticated using(bucket_id='agape-chat-media' and exists(select 1 from public.messages m join public.connection_requests c on c.id=m.request_id where m.media_path=name and auth.uid() in(c.sender_id,c.receiver_id) and c.status='accepted'));
create policy "Chat members upload own media" on storage.objects for insert to authenticated with check(bucket_id='agape-chat-media' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Chat members delete own media" on storage.objects for delete to authenticated using(bucket_id='agape-chat-media' and (storage.foldername(name))[1]=auth.uid()::text);

create or replace function public.agape_notify(p_recipient uuid,p_actor uuid,p_kind text,p_title text,p_body text,p_target text) returns void language plpgsql security definer set search_path=public as $$
begin if p_recipient is not null and p_actor is distinct from p_recipient then insert into public.notifications(recipient_id,actor_id,kind,title,body,target_url) values(p_recipient,p_actor,p_kind,p_title,p_body,p_target); end if; end; $$;
create or replace function public.agape_notify_follow() returns trigger language plpgsql security definer set search_path=public as $$
declare n text; begin select display_name into n from public.member_profiles where user_id=new.follower_id; perform public.agape_notify(new.followed_id,new.follower_id,'follow','Novo seguidor',coalesce(n,'Alguém')||' começou a seguir-te.','/feed'); return new; end; $$;
create trigger agape_follow_notification after insert on public.member_follows for each row execute function public.agape_notify_follow();
create or replace function public.agape_notify_connection() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_op='INSERT' then perform public.agape_notify(new.receiver_id,new.sender_id,'connection','Novo pedido de conexão','Alguém quer conhecer-te no Ágape.','/conexoes');
 elsif old.status is distinct from new.status and new.status='accepted' then perform public.agape_notify(new.sender_id,new.receiver_id,'connection','Conexão aceite','O teu pedido foi aceite. Já podem conversar.','/mensagens'); end if;
 return new; end; $$;
drop trigger if exists agape_connection_notification on public.connection_requests;
drop trigger if exists agape_connection_accepted_notification on public.connection_requests;
create trigger agape_connection_notification after insert on public.connection_requests for each row execute function public.agape_notify_connection();
create trigger agape_connection_accepted_notification after update of status on public.connection_requests for each row execute function public.agape_notify_connection();
create or replace function public.agape_notify_message() returns trigger language plpgsql security definer set search_path=public as $$
declare r uuid; begin select case when sender_id=new.sender_id then receiver_id else sender_id end into r from public.connection_requests where id=new.request_id and status='accepted'; perform public.agape_notify(r,new.sender_id,'message','Nova mensagem','Recebeste uma nova mensagem.','/mensagens'); return new; end; $$;
drop trigger if exists agape_message_notification on public.messages;
create trigger agape_message_notification after insert on public.messages for each row execute function public.agape_notify_message();
create or replace function public.agape_notify_comment() returns trigger language plpgsql security definer set search_path=public as $$
declare r uuid; n text; begin select author_id into r from public.posts where id=new.post_id; select display_name into n from public.member_profiles where user_id=new.author_id; perform public.agape_notify(r,new.author_id,'comment','Novo comentário',coalesce(n,'Alguém')||' comentou a tua publicação.','/feed'); return new; end; $$;
drop trigger if exists agape_comment_notification on public.post_comments;
create trigger agape_comment_notification after insert on public.post_comments for each row execute function public.agape_notify_comment();
create or replace function public.agape_notify_reaction() returns trigger language plpgsql security definer set search_path=public as $$
declare r uuid; begin select author_id into r from public.posts where id=new.post_id; perform public.agape_notify(r,new.user_id,'reaction','Nova reacção','Alguém reagiu à tua publicação.','/feed'); return new; end; $$;
create trigger agape_reaction_notification after insert on public.post_reactions for each row execute function public.agape_notify_reaction();
create or replace function public.agape_notify_super_like() returns trigger language plpgsql security definer set search_path=public as $$
begin perform public.agape_notify(new.receiver_id,new.sender_id,'super_like','Recebeste um Super Like','Alguém destacou o teu perfil com um Super Like.','/descobrir'); return new; end; $$;
create trigger agape_super_like_notification after insert on public.super_likes for each row execute function public.agape_notify_super_like();
create or replace function public.agape_apply_verification_decision() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status is distinct from old.status and new.status in ('approved','rejected') then
  update public.member_profiles set is_verified=(new.status='approved') where user_id=new.user_id;
  perform public.agape_notify(new.user_id,null,'verification',case when new.status='approved' then 'Perfil verificado' else 'Verificação não aprovada' end,case when new.status='approved' then 'A equipa Ágape aprovou a tua verificação.' else 'O teu pedido não foi aprovado.' end,'/verificacao');
 end if; return new; end; $$;
create trigger agape_verification_decision after update of status on public.verification_requests for each row execute function public.agape_apply_verification_decision();
revoke all on function public.agape_notify(uuid,uuid,text,text,text,text), public.agape_notify_follow(), public.agape_notify_connection(), public.agape_notify_message(), public.agape_notify_comment(), public.agape_notify_reaction(), public.agape_notify_super_like(), public.agape_apply_verification_decision() from public, anon, authenticated;

do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='notifications') then alter publication supabase_realtime add table public.notifications; end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='stories') then alter publication supabase_realtime add table public.stories; end if;
 end if; end $$;
