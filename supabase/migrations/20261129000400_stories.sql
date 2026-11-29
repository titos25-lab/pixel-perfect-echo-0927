-- Stories do Ágape: fotografias/vídeos com duração de 24 horas
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('agape-stories','agape-stories',false,104857600,array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm'])
on conflict (id) do update set public=false,file_size_limit=104857600,allowed_mime_types=excluded.allowed_mime_types;
create table if not exists public.stories (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 storage_path text not null unique,
 media_type text not null check(media_type in ('image','video')),
 caption text not null default '' check(char_length(caption)<=500),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '24 hours')
);
create table if not exists public.story_views (
 id uuid primary key default gen_random_uuid(),
 story_id uuid not null references public.stories(id) on delete cascade,
 viewer_id uuid not null references auth.users(id) on delete cascade,
 viewed_at timestamptz not null default now(),
 unique(story_id,viewer_id)
);
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
drop policy if exists "Members read active stories" on public.stories;
create policy "Members read active stories" on public.stories for select to authenticated using (expires_at>now());
drop policy if exists "Members create own stories" on public.stories;
create policy "Members create own stories" on public.stories for insert to authenticated with check(auth.uid()=user_id and expires_at<=now()+interval '25 hours' and expires_at>now());
drop policy if exists "Owners delete own stories" on public.stories;
create policy "Owners delete own stories" on public.stories for delete to authenticated using(auth.uid()=user_id);
drop policy if exists "Members read story views" on public.story_views;
create policy "Members read story views" on public.story_views for select to authenticated using(exists(select 1 from public.stories s where s.id=story_id and s.user_id=auth.uid()));
drop policy if exists "Members register own story views" on public.story_views;
create policy "Members register own story views" on public.story_views for insert to authenticated with check(auth.uid()=viewer_id and exists(select 1 from public.stories s where s.id=story_id and s.expires_at>now() and s.user_id<>auth.uid()));
drop policy if exists "Story owners read own media" on storage.objects;
create policy "Story owners read own media" on storage.objects for select to authenticated using(bucket_id='agape-stories' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Members read active story media" on storage.objects;
create policy "Members read active story media" on storage.objects for select to authenticated using(bucket_id='agape-stories' and exists(select 1 from public.stories s where s.storage_path=name and s.expires_at>now()));
drop policy if exists "Members upload own story media" on storage.objects;
create policy "Members upload own story media" on storage.objects for insert to authenticated with check(bucket_id='agape-stories' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Members delete own story media" on storage.objects;
create policy "Members delete own story media" on storage.objects for delete to authenticated using(bucket_id='agape-stories' and (storage.foldername(name))[1]=auth.uid()::text);
create index if not exists stories_expiry_idx on public.stories(expires_at desc);
create index if not exists stories_user_created_idx on public.stories(user_id,created_at desc);
