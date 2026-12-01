-- AGAPE security hardening.
-- Restrict private community records to their owners and relevant participants.
-- Keep public feed posts and active story sharing intact.

-- Prayer requests: visible to the author, administrators, and members who follow the author.
drop policy if exists "Read prayers" on public.prayer_requests;
drop policy if exists "Read own prayer requests" on public.prayer_requests;
drop policy if exists "Members read prayer requests" on public.prayer_requests;
create policy "Read relevant prayer requests"
on public.prayer_requests for select to authenticated
using (
  user_id = (select auth.uid())
  or public.has_role((select auth.uid()), 'admin'::public.app_role)
  or exists (
    select 1 from public.member_follows f
    where f.follower_id = (select auth.uid())
      and f.followed_id = prayer_requests.user_id
  )
);

-- Prayer support records: only the supporter, prayer author, or admin can inspect them.
drop policy if exists "Read support" on public.prayer_supports;
drop policy if exists "Read own prayer supports" on public.prayer_supports;
drop policy if exists "Members read prayer supports" on public.prayer_supports;
create policy "Read relevant prayer supports"
on public.prayer_supports for select to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.prayer_requests p
    where p.id = prayer_supports.prayer_request_id
      and p.user_id = (select auth.uid())
  )
  or public.has_role((select auth.uid()), 'admin'::public.app_role)
);

-- Follow graph: expose only rows involving the signed-in member.
drop policy if exists "Read follows" on public.member_follows;
drop policy if exists "Members read follows" on public.member_follows;
drop policy if exists "Members can read follows" on public.member_follows;
create policy "Read own follow relationships"
on public.member_follows for select to authenticated
using (follower_id = (select auth.uid()) or followed_id = (select auth.uid()));

-- Post likes: users can inspect their own likes and the likes on their own posts.
drop policy if exists post_likes_read on public.post_likes;
drop policy if exists "Read post likes" on public.post_likes;
drop policy if exists "Members read post likes" on public.post_likes;
create policy "Read relevant post likes"
on public.post_likes for select to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.posts p
    where p.id = post_likes.post_id and p.author_id = (select auth.uid())
  )
);

-- Post reactions: users can inspect their own reactions and reactions on their own posts.
drop policy if exists "Read reactions" on public.post_reactions;
drop policy if exists "Read post reactions" on public.post_reactions;
drop policy if exists "Members read post reactions" on public.post_reactions;
create policy "Read relevant post reactions"
on public.post_reactions for select to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.posts p
    where p.id = post_reactions.post_id and p.author_id = (select auth.uid())
  )
);

-- Story media must remain in a private bucket. Database policy only exposes active stories.
update storage.buckets set public = false where id = 'agape-stories';
drop policy if exists "Members read active story media" on storage.objects;
drop policy if exists "Members read active stories media" on storage.objects;
create policy "Authenticated members read active story media"
on storage.objects for select to authenticated
using (
  bucket_id = 'agape-stories'
  and exists (
    select 1 from public.stories s
    where s.storage_path = storage.objects.name
      and s.expires_at > now()
  )
);

-- Keep the uploader's ownership checks for story uploads and deletion.
drop policy if exists "Members upload own story media" on storage.objects;
create policy "Members upload own story media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'agape-stories'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
drop policy if exists "Members delete own story media" on storage.objects;
create policy "Members delete own story media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'agape-stories'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- Administrators cannot approve or reject their own verification requests.
drop policy if exists "Admins review verification requests" on public.verification_requests;
drop policy if exists "Admins can review verification requests" on public.verification_requests;
create policy "Admins review other members verification requests"
on public.verification_requests for update to authenticated
using (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  and user_id <> (select auth.uid())
)
with check (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  and user_id <> (select auth.uid())
);

-- Chat media stays private and readable only by participants in an accepted conversation.
update storage.buckets set public = false where id = 'agape-chat-media';
drop policy if exists "Chat members read conversation media" on storage.objects;
create policy "Chat participants read accepted conversation media"
on storage.objects for select to authenticated
using (
  bucket_id = 'agape-chat-media'
  and exists (
    select 1
    from public.messages m
    join public.connection_requests c on c.id = m.request_id
    where m.media_path = storage.objects.name
      and c.status = 'accepted'
      and (select auth.uid()) in (c.sender_id, c.receiver_id)
  )
);
