-- ============================================================================
-- 0015 揪團的封鎖可見範圍（F09 B1，人類 2026-12-07 同意修）
--   問題：已經加入的活動，封鎖主辦人（或被主辦人封鎖）後，雙方仍看得到活動與成員，
--         因為 events_read／can_view_event 先放行「本人是成員」才看封鎖。
--   修法（只替換 function 與 policy，不刪表、不改欄位、不刪資料、不放寬任何權限）：
--     1. 主辦人和看的人之間有封鎖 → 看不到這個活動，就算自己是成員也一樣。
--     2. 成員名單不列出跟看的人有封鎖關係的人（第三方活動也一樣）。
--   成員資格本身不動：解除封鎖後照原本規則恢復。名額仍照實際人數算（join_event 用 count(*)）。
-- ============================================================================

-- events 與 event_members 的 RLS、join_event 都走這支
create or replace function private.can_view_event(e uuid, u uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events ev
     where ev.id = e
       and not private.is_blocked_between(ev.host_id, u)
       and (   ev.host_id = u
            or private.is_event_member(ev.id, u)
            or ev.visibility = 'public'
            or private.are_friends(ev.host_id, u) )
  );
$$;

-- 跟 0001 一樣直接用本列欄位判斷（insert ... returning 時新列還查不到，不能呼叫 can_view_event）
drop policy if exists events_read on public.events;
create policy events_read on public.events for select to authenticated using (
  not private.is_blocked_between(host_id, (select auth.uid()))
  and (   host_id = (select auth.uid())
       or private.is_event_member(id, (select auth.uid()))
       or visibility = 'public'
       or private.are_friends(host_id, (select auth.uid())) )
);

drop policy if exists event_members_read on public.event_members;
create policy event_members_read on public.event_members for select to authenticated using (
  private.can_view_event(event_id, (select auth.uid()))
  and not private.is_blocked_between(user_id, (select auth.uid()))
);
