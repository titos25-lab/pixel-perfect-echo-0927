-- Optional music layer for Reels. Video files remain in member_media; this table only stores
-- an additional licensed/local audio track and its selected time segment.
create table if not exists public.reel_audio_tracks (
  media_id uuid primary key references public.member_media(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  audio_path text not null,
  music_name text not null default 'Áudio',
  music_start numeric(7,2) not null default 0,
  music_end numeric(7,2) not null default 15,
  created_at timestamptz not null default now(),
  constraint reel_audio_segment_valid check(music_start >= 0 and music_end > music_start and music_end <= 600)
);
alter table public.reel_audio_tracks enable row level security;
grant select,insert,update,delete on public.reel_audio_tracks to authenticated;
drop policy if exists "Members read active reel audio" on public.reel_audio_tracks;
create policy "Members read active reel audio" on public.reel_audio_tracks
 for select to authenticated using (
  exists(select 1 from public.member_media m join public.member_profiles p on p.user_id=m.user_id
   where m.id=media_id and m.media_type='video' and p.is_active)
 );
drop policy if exists "Members attach audio to own reels" on public.reel_audio_tracks;
create policy "Members attach audio to own reels" on public.reel_audio_tracks
 for insert to authenticated with check (
  auth.uid()=user_id and exists(select 1 from public.member_media m
   where m.id=media_id and m.user_id=auth.uid() and m.media_type='video')
 );
drop policy if exists "Members update own reel audio" on public.reel_audio_tracks;
create policy "Members update own reel audio" on public.reel_audio_tracks
 for update to authenticated using(auth.uid()=user_id)
 with check(auth.uid()=user_id and exists(select 1 from public.member_media m
  where m.id=media_id and m.user_id=auth.uid() and m.media_type='video'));
drop policy if exists "Members remove own reel audio" on public.reel_audio_tracks;
create policy "Members remove own reel audio" on public.reel_audio_tracks
 for delete to authenticated using(auth.uid()=user_id);
create index if not exists reel_audio_tracks_user_idx on public.reel_audio_tracks(user_id);
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='reel_audio_tracks') then
  alter publication supabase_realtime add table public.reel_audio_tracks;
 end if;
end $$;
