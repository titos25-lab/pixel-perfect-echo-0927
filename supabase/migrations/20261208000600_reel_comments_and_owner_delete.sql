-- Reels: comments and owner-only deletion.
create table if not exists public.reel_comments (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references public.member_media(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists reel_comments_media_created_idx
  on public.reel_comments(media_id, created_at asc);
alter table public.reel_comments enable row level security;
grant select, insert, delete on public.reel_comments to authenticated;
drop policy if exists "Members read reel comments" on public.reel_comments;
create policy "Members read reel comments" on public.reel_comments
 for select to authenticated using (
   exists (select 1 from public.member_media m
     join public.member_profiles p on p.user_id=m.user_id
     where m.id=media_id and m.media_type='video' and p.is_active)
 );
drop policy if exists "Members comment on reels" on public.reel_comments;
create policy "Members comment on reels" on public.reel_comments
 for insert to authenticated with check (
   auth.uid()=user_id and char_length(trim(body)) between 1 and 1000
   and exists (select 1 from public.member_media m
     join public.member_profiles p on p.user_id=m.user_id
     where m.id=media_id and m.media_type='video' and p.is_active)
 );
drop policy if exists "Members and reel owners delete comments" on public.reel_comments;
create policy "Members and reel owners delete comments" on public.reel_comments
 for delete to authenticated using (
   auth.uid()=user_id or exists (
     select 1 from public.member_media m where m.id=media_id and m.user_id=auth.uid()
   )
 );
-- Only the owner can remove a Reel record and its media object.
drop policy if exists "Members delete own video media" on public.member_media;
create policy "Members delete own video media" on public.member_media
 for delete to authenticated using (auth.uid()=user_id and media_type='video');
drop policy if exists "Members delete own reel files" on storage.objects;
create policy "Members delete own reel files" on storage.objects
 for delete to authenticated using (
   bucket_id='agape-member-media' and (storage.foldername(name))[1]=auth.uid()::text
 );
do $$
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='reel_comments') then
  alter publication supabase_realtime add table public.reel_comments;
 end if;
end $$;
