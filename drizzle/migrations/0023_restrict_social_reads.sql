drop policy if exists "Read prayers" on public.prayer_requests;
create policy "Read prayers" on public.prayer_requests for select to authenticated using (
  user_id = (select auth.uid()) or (
    exists (select 1 from public.member_profiles m where m.user_id = (select auth.uid()) and m.is_active)
    and not public.is_blocked_pair((select auth.uid()), user_id)));
drop policy if exists "Read support" on public.prayer_supports;
create policy "Read support" on public.prayer_supports for select to authenticated using (
  user_id = (select auth.uid()) or (
    exists (select 1 from public.prayer_requests p where p.id = prayer_request_id)
    and not public.is_blocked_pair((select auth.uid()), user_id)));
drop policy if exists "Read follows" on public.member_follows;
create policy "Read follows" on public.member_follows for select to authenticated using (
  follower_id = (select auth.uid()) or followed_id = (select auth.uid()));
drop policy if exists "Read reactions" on public.post_reactions;
create policy "Read reactions" on public.post_reactions for select to authenticated using (
  user_id = (select auth.uid()) or (
    exists (select 1 from public.posts p where p.id = post_id)
    and not public.is_blocked_pair((select auth.uid()), user_id)));