drop policy if exists post_likes_read on public.post_likes;
create policy post_likes_read on public.post_likes for select to authenticated using (
  user_id = (select auth.uid()) or (
    exists (select 1 from public.posts p where p.id = post_id)
    and not public.is_blocked_pair((select auth.uid()), user_id)));