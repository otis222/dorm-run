-- ============================================================================
-- 0005 揪朋友一起還債＋收件匣（M4 T4.4）
--   新增欄位 tasks.pair_task_id 與兩個查詢函式；不刪東西、不改型別。
-- ============================================================================

-- 雙人任務互指（夥伴的那一份）：tasks 已 revoke insert/update，只有 Edge Function `game` 寫得到
alter table public.tasks
  add column pair_task_id uuid references public.tasks(id) on delete set null;

-- S23 收件匣：別人送給我、還沒回覆的「一起動」邀請，附上對方的公開資料與任務內容。
-- 受邀的人在接受前讀不到對方的任務（tasks 的 RLS 只給本人與夥伴），所以由這裡帶出必要欄位：
-- 種類、目標、點數、期限、還能不能接（任務進行中、沒過期、還沒有人一起）。封鎖的人送的看不到。
create or replace function public.my_invites()
returns table (
  id            uuid,
  created_at    timestamptz,
  message       text,
  from_id       uuid,
  from_handle   text,
  from_name     text,
  from_avatar   jsonb,
  from_level    int,
  from_roast    smallint,
  task_kind     public.task_kind,
  task_target   jsonb,
  task_points   int,
  task_deadline timestamptz,
  task_open     boolean
)
language sql stable security definer set search_path = '' as $$
  select i.id, i.created_at, i.message,
         p.id, p.handle, p.display_name, p.avatar, p.level, p.roast_level,
         t.kind, t.target, t.repay_points, t.deadline_at,
         coalesce(t.status = 'accepted' and t.deadline_at > now() and t.partner_id is null, false)
    from public.invites i
    join public.profiles p on p.id = i.from_user
    left join public.tasks t on t.id = i.task_id and t.user_id = i.from_user
   where i.to_user = (select auth.uid())
     and i.kind = 'move_together'
     and i.status = 'pending'
     and not private.is_blocked_between(i.from_user, (select auth.uid()))
   order by i.created_at desc
   limit 20;
$$;
revoke execute on function public.my_invites() from public, anon;
grant execute on function public.my_invites() to authenticated;

-- S23 收件匣：別人對我的動態按的反應與留言（新到舊）。security invoker → RLS 照常套用；
-- 封鎖的人不列出。
create or replace function public.inbox_activity(lim int default 30)
returns table (
  kind         text,
  post_id      uuid,
  created_at   timestamptz,
  reaction     text,
  body         text,
  actor_id     uuid,
  actor_handle text,
  actor_name   text,
  actor_avatar jsonb,
  actor_level  int,
  actor_roast  smallint
)
language sql stable security invoker set search_path = '' as $$
  select x.kind, x.post_id, x.created_at, x.reaction, x.body,
         a.id, a.handle, a.display_name, a.avatar, a.level, a.roast_level
    from (
      select 'reaction'::text as kind, r.post_id, r.created_at, r.kind as reaction,
             null::text as body, r.user_id as actor
        from public.post_reactions r
        join public.posts p on p.id = r.post_id
       where p.user_id = (select auth.uid()) and r.user_id <> (select auth.uid())
      union all
      select 'comment'::text, c.post_id, c.created_at, null::text, c.body, c.user_id
        from public.post_comments c
        join public.posts p on p.id = c.post_id
       where p.user_id = (select auth.uid()) and c.user_id <> (select auth.uid())
    ) x
    join public.profiles a on a.id = x.actor
   where not private.is_blocked_between(x.actor, (select auth.uid()))
   order by x.created_at desc
   limit least(greatest(coalesce(inbox_activity.lim, 30), 1), 100);
$$;
revoke execute on function public.inbox_activity(int) from public, anon;
grant execute on function public.inbox_activity(int) to authenticated;
