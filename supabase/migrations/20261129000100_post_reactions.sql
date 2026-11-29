-- Reacções às publicações do Ágape
-- Aplicar no Supabase SQL Editor antes de publicar a versão do frontend.
create table if not exists public.post_reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null check (reaction in ('love','pray','haha','wow','sad','applause')),
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

alter table public.post_reactions enable row level security;

drop policy if exists "Authenticated users can read post reactions" on public.post_reactions;
create policy "Authenticated users can read post reactions"
  on public.post_reactions for select
  to authenticated using (true);

drop policy if exists "Users can add their own post reactions" on public.post_reactions;
create policy "Users can add their own post reactions"
  on public.post_reactions for insert
  to authenticated with check (auth.uid() = user_id);

drop policy if exists "Users can update their own post reactions" on public.post_reactions;
create policy "Users can update their own post reactions"
  on public.post_reactions for update
  to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can remove their own post reactions" on public.post_reactions;
create policy "Users can remove their own post reactions"
  on public.post_reactions for delete
  to authenticated using (auth.uid() = user_id);

create index if not exists post_reactions_post_id_idx
  on public.post_reactions(post_id);
