-- ============================================================================
-- 0004 動態牆（M4 T4.2）：feed_page 分頁＋貼文徽章
--   只新增函式，不改表、不刪東西。
-- ============================================================================

-- 貼文徽章（🏃 還債中／✅ 還清了）：依發文者「這一餐」的任務狀態即時計算，App 寫進 posts.badge 的
-- repaying／repaid 一律不採信（只有 level_up 照存的值）。
-- 發文者關掉 share_puff（讓好友看見膨脹狀態）時，別人一律看不到徽章——不然看徽章就知道有沒有欠債。
-- 非好友（或互相封鎖）也一律回 null。
create or replace function private.post_badge(owner uuid, meal uuid, task uuid, stored text)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when stored = 'level_up' then 'level_up'
    when owner is distinct from (select auth.uid())
         and not ( coalesce((select p.share_puff from public.profiles p where p.id = owner), false)
                   and private.are_friends(owner, (select auth.uid()))
                   and not private.is_blocked_between(owner, (select auth.uid())) ) then null
    when exists (select 1 from public.tasks t
                  where t.user_id = owner and t.status = 'accepted'
                    and (t.id = task or (meal is not null and t.source_meal_id = meal))) then 'repaying'
    when exists (select 1 from public.tasks t
                  where t.user_id = owner and t.status = 'completed'
                    and (t.id = task or (meal is not null and t.source_meal_id = meal))) then 'repaid'
    else null
  end;
$$;
revoke execute on function private.post_badge(uuid, uuid, uuid, text) from public, anon;
grant execute on function private.post_badge(uuid, uuid, uuid, text) to authenticated;

-- 動態牆一頁（S16）：security invoker → posts／post_reactions／post_comments 的 RLS 照常套用
-- （看不到的貼文不會出現、封鎖的人互相看不到）。一次帶回作者公開資料（不含任何身體資料）、
-- 徽章、各反應人數、我按過的反應、留言數。before＝上一頁最後一則的時間；每頁最多 50 則。
create or replace function public.feed_page(before timestamptz default null, page_size int default 20)
returns table (
  id            uuid,
  user_id       uuid,
  kind          public.post_kind,
  visibility    public.visibility,
  caption       text,
  media_bucket  text,
  media_path    text,
  media_type    text,
  meal_id       uuid,
  created_at    timestamptz,
  author_handle text,
  author_name   text,
  author_avatar jsonb,
  author_level  int,
  author_roast  smallint,
  badge         text,
  reactions     jsonb,
  my_reactions  text[],
  comment_count int
)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.user_id, p.kind, p.visibility, p.caption,
         p.media_bucket, p.media_path, p.media_type, p.meal_id, p.created_at,
         a.handle, a.display_name, a.avatar, a.level, a.roast_level,
         private.post_badge(p.user_id, p.meal_id, p.task_id, p.badge),
         coalesce((select jsonb_object_agg(x.kind, x.n)
                     from (select r.kind, count(*)::int as n
                             from public.post_reactions r
                            where r.post_id = p.id
                            group by r.kind) x), '{}'::jsonb),
         coalesce((select array_agg(r.kind order by r.kind)
                     from public.post_reactions r
                    where r.post_id = p.id and r.user_id = (select auth.uid())), '{}'::text[]),
         (select count(*)::int from public.post_comments c where c.post_id = p.id)
    from public.posts p
    join public.profiles a on a.id = p.user_id
   where feed_page.before is null or p.created_at < feed_page.before
   order by p.created_at desc
   limit least(greatest(coalesce(feed_page.page_size, 20), 1), 50);
$$;
revoke execute on function public.feed_page(timestamptz, int) from public, anon;
grant execute on function public.feed_page(timestamptz, int) to authenticated;
