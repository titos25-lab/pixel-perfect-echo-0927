-- ÁGAPE Reels interactions. Reels reuse member_media videos; no duplicate media bucket/table.
create table if not exists public.reel_likes (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references public.member_media(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(media_id,user_id)
);
create index if not exists reel_likes_media_idx on public.reel_likes(media_id);
alter table public.reel_likes enable row level security;
grant select,insert,delete on public.reel_likes to authenticated;
drop policy if exists "Members read reel likes" on public.reel_likes;
create policy "Members read reel likes" on public.reel_likes for select to authenticated
using (exists(select 1 from public.member_media m join public.member_profiles p on p.user_id=m.user_id where m.id=media_id and m.media_type='video' and p.is_active));
drop policy if exists "Members like reels" on public.reel_likes;
create policy "Members like reels" on public.reel_likes for insert to authenticated
with check (auth.uid()=user_id and exists(select 1 from public.member_media m join public.member_profiles p on p.user_id=m.user_id where m.id=media_id and m.media_type='video' and p.is_active and m.user_id<>auth.uid()));
drop policy if exists "Members remove own reel likes" on public.reel_likes;
create policy "Members remove own reel likes" on public.reel_likes for delete to authenticated
using (auth.uid()=user_id);
