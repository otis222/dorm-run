-- ============================================================================
-- 0006 安全與隱私補強（R1 安全審查修正）
--   只新增／替換函式、policy、trigger 與安全約束；不刪表、不改欄位型別。
--   1. 收回 meals.eaten_at 直接 UPDATE（防止事後跨日改時間繞過單日 10 點債上限）
--   2. body_profiles.target_weight_kg 下限約束（>= BMI 18.5）
--   3. weight_logs 寫入後若落入能量模式（BMI < 18.5 或未滿 18 歲），自動歸零既有債
--   4. find_user_by_handle RPC（雙向封鎖均不可搜到，避免暴露封鎖狀態）
--   5. blocks AFTER INSERT trigger 原子清除雙向好友與待回覆邀請
--   6. accept_friend_request、comments_read、reactions_read、tasks_read、
--      invites_insert、achievements_read、weekly_board 補齊雙向封鎖過濾
--   7. weekly_board('puff') 只回傳 puff_level * 100（不再夾帶精確 debt_points）
--   8. my_invites() 補齊 are_friends 檢查（解除好友後不再顯示待回覆邀請細節）
--   9. tg_presence_fuzz 位置有效期限上限對齊規格改為 60 分鐘（1 hour）
-- ============================================================================

-- 1. meals.eaten_at 不可由 App 事後修改（只保留 slot、note）
revoke update on public.meals from authenticated;
grant update (slot, note) on public.meals to authenticated;

-- 2. 目標體重下限（>= 18.5 * 身高(m)^2）
alter table public.body_profiles
  add constraint body_profiles_target_min
  check (target_weight_kg is null or target_weight_kg >= 18.5 * power(height_cm / 100.0, 2));

-- 3. 更新體重後若 BMI < 18.5 或未滿 18 歲（能量模式），清零既有債與膨脹
create or replace function private.tg_weight_energy_clear_debt()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  bp record;
  b numeric;
  age_years int;
  cur_debt int;
begin
  select height_cm, birth_year into bp
    from public.body_profiles
   where user_id = new.user_id;
  if not found then return new; end if;
  b := round((new.weight_kg / power(bp.height_cm / 100.0, 2))::numeric, 1);
  age_years := coalesce(
    extract(year from (now() at time zone 'Asia/Taipei'))::int - bp.birth_year,
    20
  );
  if b < 18.5 or age_years < 18 then
    select debt_points into cur_debt from public.game_state where user_id = new.user_id;
    if coalesce(cur_debt, 0) > 0 then
      insert into public.debt_ledger (user_id, delta, reason)
        values (new.user_id, -cur_debt, 'admin');
      update public.game_state
         set debt_points = 0, puff_level = 0, updated_at = now()
       where user_id = new.user_id;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists weight_energy_clear_debt on public.weight_logs;
create trigger weight_energy_clear_debt after insert on public.weight_logs
  for each row execute function private.tg_weight_energy_clear_debt();

-- 4. 用完整 ID 搜尋使用者（排除自己與任何雙向封鎖，避免被封鎖者仍搜到對方）
create or replace function public.find_user_by_handle(target_handle text)
returns table (
  id           uuid,
  handle       text,
  display_name text,
  avatar       jsonb,
  level        int,
  roast_level  smallint
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.handle, p.display_name, p.avatar, p.level, p.roast_level
    from public.profiles p
   where p.handle = lower(trim(target_handle))
     and p.id <> (select auth.uid())
     and not private.is_blocked_between((select auth.uid()), p.id)
   limit 1;
$$;
revoke execute on function public.find_user_by_handle(text) from public, anon;
grant execute on function public.find_user_by_handle(text) to authenticated;

-- 5. 封鎖時原子清除雙向好友關係與待回覆邀請
create or replace function private.tg_block_cleanup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.friendships
   where (user_id = new.blocker and friend_id = new.blocked)
      or (user_id = new.blocked and friend_id = new.blocker);
  update public.invites
     set status = 'expired'
   where status = 'pending'
     and ((from_user = new.blocker and to_user = new.blocked)
       or (from_user = new.blocked and to_user = new.blocker));
  return new;
end $$;

drop trigger if exists block_cleanup on public.blocks;
create trigger block_cleanup after insert on public.blocks
  for each row execute function private.tg_block_cleanup();

-- 6. accept_friend_request 補齊雙向封鎖檢查
create or replace function public.accept_friend_request(requester uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not authenticated'; end if;
  if private.is_blocked_between(me, requester) then raise exception 'unavailable'; end if;
  update public.friendships set status = 'accepted'
   where user_id = requester and friend_id = me and status = 'pending';
  if not found then raise exception 'no pending request'; end if;
  insert into public.friendships (user_id, friend_id, status) values (me, requester, 'accepted')
    on conflict (user_id, friend_id) do update set status = 'accepted';
end $$;

-- 7. 反應、留言、雙人任務、邀請、成就 RLS 補齊雙向封鎖過濾
drop policy if exists reactions_read on public.post_reactions;
create policy reactions_read on public.post_reactions for select to authenticated
  using (
    not private.is_blocked_between(post_reactions.user_id, (select auth.uid()))
    and exists (select 1 from public.posts p where p.id = post_reactions.post_id)
  );

drop policy if exists comments_read on public.post_comments;
create policy comments_read on public.post_comments for select to authenticated
  using (
    not private.is_blocked_between(post_comments.user_id, (select auth.uid()))
    and exists (select 1 from public.posts p where p.id = post_comments.post_id)
  );

drop policy if exists tasks_read on public.tasks;
create policy tasks_read on public.tasks for select to authenticated
  using (
    user_id = (select auth.uid())
    or (partner_id = (select auth.uid())
        and not private.is_blocked_between(user_id, (select auth.uid())))
  );

drop policy if exists invites_insert on public.invites;
create policy invites_insert on public.invites for insert to authenticated with check (
  from_user = (select auth.uid())
  and private.are_friends(from_user, to_user)
  and not private.is_blocked_between(from_user, to_user)
);

drop policy if exists achievements_read on public.achievements;
create policy achievements_read on public.achievements for select to authenticated using (
  user_id = (select auth.uid())
  or (private.are_friends(user_id, (select auth.uid()))
      and not private.is_blocked_between(user_id, (select auth.uid())))
);

-- 8. weekly_board：過濾封鎖對象；膨脹榜只回傳 puff_level * 100（不夾帶精確 debt_points）
create or replace function public.weekly_board(board text)
returns table (user_id uuid, display_name text, avatar jsonb, level int, score bigint, rank bigint)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid),
  circle as (
    select me.uid from me
    union
    select f.friend_id from public.friendships f, me
     where f.user_id = me.uid and f.status = 'accepted'
       and not private.is_blocked_between(me.uid, f.friend_id)
  ),
  wk as (
    select (date_trunc('week', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei') as start_ts,
           date_trunc('week', now() at time zone 'Asia/Taipei')::date                         as start_day
  ),
  scored as (
    select c.uid,
      case board
        when 'repay' then (select coalesce(sum(-d.delta), 0) from public.debt_ledger d, wk
                            where d.user_id = c.uid and d.reason = 'task' and d.created_at >= wk.start_ts)
        when 'steps' then (select coalesce(sum(a.steps), 0) from public.activity_daily a, wk
                            where a.user_id = c.uid and a.day >= wk.start_day)
        when 'puff'  then (select g.puff_level * 100
                             from public.game_state g join public.profiles p on p.id = g.user_id
                            where g.user_id = c.uid and p.join_puff_board and p.share_puff)
      end as pts
    from circle c
  )
  select s.uid, p.display_name, p.avatar, p.level, s.pts::bigint,
         rank() over (order by s.pts desc)
    from scored s join public.profiles p on p.id = s.uid
   where s.pts is not null
   order by 6, 2;
$$;

-- 9. my_invites()：補上 are_friends 檢查（解除好友後不再暴露邀請的任務細節）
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
     and private.are_friends(i.from_user, (select auth.uid()))
     and not private.is_blocked_between(i.from_user, (select auth.uid()))
   order by i.created_at desc
   limit 20;
$$;

-- 10. 位置模糊化：有效期限上限對齊規格改為 60 分鐘（1 hour）
create or replace function private.tg_presence_fuzz()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.lat := round(new.lat / 0.003) * 0.003;
  new.lng := round(new.lng / 0.003) * 0.003;
  new.updated_at := now();
  if new.expires_at > now() + interval '1 hour' then
    new.expires_at := now() + interval '1 hour';
  end if;
  return new;
end $$;
