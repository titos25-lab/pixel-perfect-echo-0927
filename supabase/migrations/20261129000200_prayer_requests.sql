-- Pedidos de oração da comunidade Ágape
create table if not exists public.prayer_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 3 and 1200),
  is_answered boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.prayer_supports (
  id uuid primary key default gen_random_uuid(),
  prayer_request_id uuid not null references public.prayer_requests(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (prayer_request_id, user_id)
);
alter table public.prayer_requests enable row level security;
alter table public.prayer_supports enable row level security;
drop policy if exists "Members can read prayer requests" on public.prayer_requests;
create policy "Members can read prayer requests" on public.prayer_requests for select to authenticated using (true);
drop policy if exists "Members can create own prayer requests" on public.prayer_requests;
create policy "Members can create own prayer requests" on public.prayer_requests for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Owners can update own prayer requests" on public.prayer_requests;
create policy "Owners can update own prayer requests" on public.prayer_requests for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Owners can delete own prayer requests" on public.prayer_requests;
create policy "Owners can delete own prayer requests" on public.prayer_requests for delete to authenticated using (auth.uid() = user_id);
drop policy if exists "Members can read prayer support" on public.prayer_supports;
create policy "Members can read prayer support" on public.prayer_supports for select to authenticated using (true);
drop policy if exists "Members can support prayer" on public.prayer_supports;
create policy "Members can support prayer" on public.prayer_supports for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Members can remove own prayer support" on public.prayer_supports;
create policy "Members can remove own prayer support" on public.prayer_supports for delete to authenticated using (auth.uid() = user_id);
create index if not exists prayer_requests_created_at_idx on public.prayer_requests(created_at desc);
create index if not exists prayer_supports_request_idx on public.prayer_supports(prayer_request_id);
