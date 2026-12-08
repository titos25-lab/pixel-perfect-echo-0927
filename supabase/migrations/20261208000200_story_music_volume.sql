alter table public.stories
  add column if not exists music_volume numeric(5,4) not null default 1;
alter table public.stories
  drop constraint if exists stories_music_volume_valid;
alter table public.stories
  add constraint stories_music_volume_valid check(music_volume >= 0 and music_volume <= 1);
