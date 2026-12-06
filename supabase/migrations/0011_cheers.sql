-- ============================================================================
-- 0011 圍觀＋加油（F3）——只新增，不刪不改
--   好友正在做還債任務（走路／居家跟練／爬樓梯；飲食替代不算「正在動」）時：
--   1. watching_friends()：動態牆上方的圍觀列（頭像＋任務種類＋完成百分比）
--   2. watch_task()：圍觀頁（同上＋我送過幾次加油；順便記一筆「正在圍觀」）
--   3. send_cheer()：送 🔥 fire／👏 clap／💪 muscle，每位好友對同一個任務最多 3 次
--   4. task_audience()：任務主人看誰在圍觀（10 分鐘內）、誰送了加油
--   只露出任務種類與完成百分比，不露目標數字與點數（免得反推債）。
--   跟著 profiles.share_puff（「讓好友看見膨脹與還債進度」）：關掉就不出現、也收不到加油。
--   加油與圍觀不給 EXP、不動債與任務狀態；App 不能直接寫這兩張表。
-- ============================================================================

create type public.cheer_kind as enum ('fire', 'clap', 'muscle');

create table public.task_cheers (
  id         bigint generated always as identity primary key,
  task_id    uuid not null references public.tasks(id) on delete cascade,
  from_user  uuid not null references auth.users(id) on delete cascade,
  to_user    uuid not null references auth.users(id) on delete cascade,
  kind       public.cheer_kind not null,
  created_at timestamptz not null default now()
);
create index task_cheers_task on public.task_cheers (task_id, created_at);
create index task_cheers_to on public.task_cheers (to_user, created_at desc);

create table public.task_watchers (
  task_id   uuid not null references public.tasks(id) on delete cascade,
  watcher   uuid not null references auth.users(id) on delete cascade,
  owner     uuid not null references auth.users(id) on delete cascade,
  last_seen timestamptz not null default now(),
  primary key (task_id, watcher)
);

alter table public.task_cheers   enable row level security;
alter table public.task_watchers enable row level security;

-- 送的人與收的人才讀得到（Realtime 也照這條）；封鎖後彼此都看不到
create policy task_cheers_read on public.task_cheers for select to authenticated using (
  (from_user = (select auth.uid()) or to_user = (select auth.uid()))
  and not private.is_blocked_between(from_user, to_user)
);
create policy task_watchers_read on public.task_watchers for select to authenticated using (
  (watcher = (select auth.uid()) or owner = (select auth.uid()))
  and not private.is_blocked_between(watcher, owner)
);
revoke insert, update, delete on public.task_cheers   from anon, authenticated;
revoke insert, update, delete on public.task_watchers from anon, authenticated;

-- 完成百分比 0–100（整數、無條件捨去、最多 100）；單位與 src/domain/rules.ts progressAmount 一致
create or replace function private.task_percent(k public.task_kind, target jsonb, progress jsonb)
returns int language sql immutable set search_path = '' as $$
  select least(100, greatest(0, floor(
    100.0 * coalesce((progress ->> key)::numeric, 0) / nullif((target ->> key)::numeric, 0)
  )))::int
    from (select case k when 'steps' then 'steps'
                        when 'home_workout' then 'sets'
                        when 'stairs' then 'floors'
                        else 'swaps' end as key) s;
$$;

-- viewer 可以圍觀這個任務嗎：好友、沒封鎖、對方開 share_puff、任務進行中且沒過期、是會動的任務
create or replace function private.can_watch_task(t uuid, viewer uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.tasks k
      join public.profiles p on p.id = k.user_id
     where k.id = t
       and k.user_id <> viewer
       and k.status = 'accepted'
       and k.deadline_at > now()
       and k.kind in ('steps', 'home_workout', 'stairs')
       and p.share_puff
       and private.are_friends(k.user_id, viewer)
       and not private.is_blocked_between(k.user_id, viewer)
  );
$$;
-- 只給下面的 security definer 函式用；不開放給登入者（免得拿任意 viewer 去試誰跟誰是好友）
revoke execute on function private.can_watch_task(uuid, uuid) from public, anon, authenticated;

-- 動態牆圍觀列：每位好友一個（同時有好幾個任務時取最新接的）
create or replace function public.watching_friends()
returns table (
  task_id      uuid,
  user_id      uuid,
  handle       text,
  display_name text,
  avatar       jsonb,
  level        int,
  kind         public.task_kind,
  percent      int,
  deadline_at  timestamptz,
  my_cheers    int
)
language sql stable security definer set search_path = '' as $$
  select * from (
    select distinct on (k.user_id)
           k.id, k.user_id, p.handle, p.display_name, p.avatar, p.level, k.kind,
           private.task_percent(k.kind, k.target, k.progress), k.deadline_at,
           (select count(*)::int from public.task_cheers c
             where c.task_id = k.id and c.from_user = (select auth.uid()))
      from public.tasks k
      join public.profiles p on p.id = k.user_id
     where private.can_watch_task(k.id, (select auth.uid()))
     order by k.user_id, k.accepted_at desc
  ) x
  order by x.deadline_at asc
  limit 20;
$$;
revoke execute on function public.watching_friends() from public, anon;
grant execute on function public.watching_friends() to authenticated;

-- 圍觀頁：任務摘要＋我送過幾次加油＋現在幾個人在看；順便記「我正在圍觀」（10 分鐘內算在看）
create or replace function public.watch_task(task uuid)
returns table (
  task_id      uuid,
  user_id      uuid,
  handle       text,
  display_name text,
  avatar       jsonb,
  level        int,
  kind         public.task_kind,
  percent      int,
  deadline_at  timestamptz,
  my_cheers    int,
  watchers     int
)
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null or not private.can_watch_task(task, me) then
    raise exception 'not_watchable';
  end if;
  insert into public.task_watchers (task_id, watcher, owner, last_seen)
       select k.id, me, k.user_id, now() from public.tasks k where k.id = task
  on conflict on constraint task_watchers_pkey do update set last_seen = now();
  return query
    select k.id, k.user_id, p.handle, p.display_name, p.avatar, p.level, k.kind,
           private.task_percent(k.kind, k.target, k.progress), k.deadline_at,
           (select count(*)::int from public.task_cheers c
             where c.task_id = k.id and c.from_user = me),
           (select count(*)::int from public.task_watchers w
             where w.task_id = k.id and w.last_seen > now() - interval '10 minutes'
               and not private.is_blocked_between(w.watcher, k.user_id))
      from public.tasks k
      join public.profiles p on p.id = k.user_id
     where k.id = task;
end;
$$;
revoke execute on function public.watch_task(uuid) from public, anon;
grant execute on function public.watch_task(uuid) to authenticated;

-- 送加油：每位好友對同一個任務最多 3 次（src/domain/social.ts CHEER_LIMIT）；回傳還剩幾次
create or replace function public.send_cheer(task uuid, cheer public.cheer_kind)
returns int
language plpgsql volatile security definer set search_path = '' as $$
declare
  me    uuid := (select auth.uid());
  owner uuid;
  used  int;
begin
  if me is null or not private.can_watch_task(task, me) then
    raise exception 'not_watchable';
  end if;
  -- 同一人同一任務排隊處理，避免連點超過上限
  perform pg_advisory_xact_lock(hashtextextended(task::text || me::text, 0));
  select count(*)::int into used from public.task_cheers c
   where c.task_id = task and c.from_user = me;
  if used >= 3 then
    raise exception 'cheer_limit';
  end if;
  select k.user_id into owner from public.tasks k where k.id = task;
  insert into public.task_cheers (task_id, from_user, to_user, kind) values (task, me, owner, cheer);
  return 3 - used - 1;
end;
$$;
revoke execute on function public.send_cheer(uuid, public.cheer_kind) from public, anon;
grant execute on function public.send_cheer(uuid, public.cheer_kind) to authenticated;

-- 任務主人看觀眾：10 分鐘內在看的人（kind='watch'）與收到的加油（kind='cheer'，舊到新）。
-- 只有任務主人叫得動，而且要跟被圍觀時同一套條件：我開著 share_puff、任務進行中且沒過期、
-- 是會動的任務；列出的人要「現在」還是好友、沒封鎖（解除好友後就不再列出）。
create or replace function public.task_audience(task uuid)
returns table (
  kind         text,
  user_id      uuid,
  display_name text,
  avatar       jsonb,
  cheer        public.cheer_kind,
  at           timestamptz
)
language sql stable security definer set search_path = '' as $$
  with t as (
    select k.id, k.user_id
      from public.tasks k
      join public.profiles o on o.id = k.user_id
     where k.id = task
       and k.user_id = (select auth.uid())
       and o.share_puff
       and k.status = 'accepted'
       and k.deadline_at > now()
       and k.kind in ('steps', 'home_workout', 'stairs')
  )
  select 'watch', w.watcher, p.display_name, p.avatar, null::public.cheer_kind, w.last_seen
    from t
    join public.task_watchers w on w.task_id = t.id
    join public.profiles p on p.id = w.watcher
   where w.last_seen > now() - interval '10 minutes'
     and private.are_friends(w.watcher, t.user_id)
     and not private.is_blocked_between(w.watcher, t.user_id)
  union all
  select 'cheer', c.from_user, p.display_name, p.avatar, c.kind, c.created_at
    from t
    join public.task_cheers c on c.task_id = t.id
    join public.profiles p on p.id = c.from_user
   where private.are_friends(c.from_user, t.user_id)
     and not private.is_blocked_between(c.from_user, t.user_id)
   order by 6 asc;
$$;
revoke execute on function public.task_audience(uuid) from public, anon;
grant execute on function public.task_audience(uuid) to authenticated;

-- 「正在圍觀」的紀錄只需要 10 分鐘；超過 1 天的刪掉，少存一點行為資料（排程在 0012_cron_cheers.sql）
create or replace function private.cleanup_task_watchers()
returns int language sql volatile security definer set search_path = '' as $$
  with gone as (
    delete from public.task_watchers where last_seen < now() - interval '1 day' returning 1
  )
  select count(*)::int from gone;
$$;
revoke execute on function private.cleanup_task_watchers() from public, anon, authenticated;

-- 收到加油時任務頁即時跳出（RLS 照常套用：只有收的人與送的人收得到）。
-- 已知限制：Supabase Realtime 的 DELETE 事件不套 RLS（任務或帳號刪除時連帶刪掉的加油），
-- 訂閱的人只會收到那一列的主鍵（bigint id），不含身分與內容；App 也只聽 INSERT。
alter publication supabase_realtime add table public.task_cheers;
