-- Let members edit only their own comments, and let post authors moderate comments on their own posts.
alter table public.post_comments enable row level security;

drop policy if exists "Members can edit their own post comments" on public.post_comments;
create policy "Members can edit their own post comments"
on public.post_comments
for update
to authenticated
using (author_id = auth.uid())
with check (author_id = auth.uid());

drop policy if exists "Authors can moderate comments on their posts" on public.post_comments;
create policy "Authors can moderate comments on their posts"
on public.post_comments
for delete
to authenticated
using (
  author_id = auth.uid()
  or exists (
    select 1
    from public.posts
    where posts.id = post_comments.post_id
      and posts.author_id = auth.uid()
  )
);
