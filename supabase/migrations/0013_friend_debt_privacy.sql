-- ============================================================================
-- 0013 好友看不到精確債點（F3 safety-review ⚠️，人類 2026-12-06 同意收緊）
--   1. game_state 改成只有本人讀得到。原本 game_state_read（0001）讓開著 share_puff 的人的
--      好友直接用 REST 讀 debt_points／health_score／streak_days，能反推吃了什麼、欠多少。
--      App 從來沒有讀過好友的 game_state（只讀自己的），所以畫面不受影響。
--   2. 好友要看膨脹狀態改走 friends_puff()：只回傳膨脹級數 0–3（跟排行榜 0006 一樣）。
--   3. 圍觀百分比改成 10% 一階、無條件捨去（100 只在真的做完時出現），
--      免得好友從步數百分比的細微變化反推目標步數（＝債點）。
-- ============================================================================

-- 1. game_state：只有本人
drop policy if exists game_state_read on public.game_state;
create policy game_state_read on public.game_state for select to authenticated using (
  user_id = (select auth.uid())
);

-- 2. 好友的膨脹級數：好友、沒封鎖、對方開 share_puff（「讓好友看見膨脹與還債進度」）
create or replace function public.friends_puff()
returns table (user_id uuid, puff_level smallint)
language sql stable security definer set search_path = '' as $$
  select g.user_id, g.puff_level
    from public.game_state g
    join public.profiles p on p.id = g.user_id
   where g.user_id <> (select auth.uid())
     and p.share_puff
     and private.are_friends(g.user_id, (select auth.uid()))
     and not private.is_blocked_between(g.user_id, (select auth.uid()));
$$;
revoke execute on function public.friends_puff() from public, anon;
grant execute on function public.friends_puff() to authenticated;

-- 3. 圍觀百分比：10% 一階（src/domain/social.ts taskPercent 同一套）
create or replace function private.task_percent(k public.task_kind, target jsonb, progress jsonb)
returns int language sql immutable set search_path = '' as $$
  select (floor(least(100, greatest(0,
    100.0 * coalesce((progress ->> key)::numeric, 0) / nullif((target ->> key)::numeric, 0)
  )) / 10) * 10)::int
    from (select case k when 'steps' then 'steps'
                        when 'home_workout' then 'sets'
                        when 'stairs' then 'floors'
                        else 'swaps' end as key) s;
$$;
