-- ÁGAPE: Palavra que Edifica + community prayer rooms.
-- Existing prayer_requests and prayer_supports are intentionally untouched.

create table if not exists public.edifying_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('scripture','wisdom','encouragement')),
  body text not null check (char_length(trim(body)) between 3 and 1800),
  scripture_reference text,
  created_at timestamptz not null default now()
);
create index if not exists edifying_posts_created_at_idx on public.edifying_posts(created_at desc);
alter table public.edifying_posts enable row level security;
drop policy if exists "Members read edifying posts" on public.edifying_posts;
create policy "Members read edifying posts" on public.edifying_posts for select to authenticated using (true);
drop policy if exists "Members create own edifying posts" on public.edifying_posts;
create policy "Members create own edifying posts" on public.edifying_posts for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Members update own edifying posts" on public.edifying_posts;
create policy "Members update own edifying posts" on public.edifying_posts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Members delete own edifying posts" on public.edifying_posts;
create policy "Members delete own edifying posts" on public.edifying_posts for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.prayer_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 3 and 100),
  description text not null default '' check (char_length(description) <= 600),
  starts_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open','ended')),
  created_at timestamptz not null default now()
);
create index if not exists prayer_rooms_starts_at_idx on public.prayer_rooms(starts_at desc);
alter table public.prayer_rooms enable row level security;
drop policy if exists "Members read prayer rooms" on public.prayer_rooms;
create policy "Members read prayer rooms" on public.prayer_rooms for select to authenticated using (true);
drop policy if exists "Members create prayer rooms" on public.prayer_rooms;
create policy "Members create prayer rooms" on public.prayer_rooms for insert to authenticated with check (host_id = (select auth.uid()));
drop policy if exists "Hosts update prayer rooms" on public.prayer_rooms;
create policy "Hosts update prayer rooms" on public.prayer_rooms for update to authenticated using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));
drop policy if exists "Hosts delete prayer rooms" on public.prayer_rooms;
create policy "Hosts delete prayer rooms" on public.prayer_rooms for delete to authenticated using (host_id = (select auth.uid()));

create table if not exists public.prayer_room_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.prayer_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  unique (room_id,user_id)
);
create index if not exists prayer_room_members_active_idx on public.prayer_room_members(room_id) where left_at is null;
alter table public.prayer_room_members enable row level security;
drop policy if exists "Members read room participants" on public.prayer_room_members;
create policy "Members read room participants" on public.prayer_room_members for select to authenticated using (true);
drop policy if exists "Members join as themselves" on public.prayer_room_members;
create policy "Members join as themselves" on public.prayer_room_members for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Members update own room presence" on public.prayer_room_members;
create policy "Members update own room presence" on public.prayer_room_members for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Members leave own room" on public.prayer_room_members;
create policy "Members leave own room" on public.prayer_room_members for delete to authenticated using (user_id = (select auth.uid()));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.edifying_posts; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.prayer_rooms; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.prayer_room_members; exception when duplicate_object then null; end;
  end if;
end $$;
