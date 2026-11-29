-- ============================================================================
-- 0008 雷達（M5 T5.1，S20）
--   1. presence 加 today_steps：小卡顯示「今天約 N 千步」
--   2. App 不能再寫 today_active_kcal：大卡＝步數 × 體重，好友比對排行榜的步數就能反推體重。
--      欄位保留不刪（不做破壞性變更），只把 App 的寫入權限限縮到下面這些欄位，並清掉舊值。
--   位置模糊（0.003°）、60 分鐘上限（0006）、只給好友且排除封鎖（0001 presence_friends_read）維持不變。
--   0007 保留給交接任務 G2（留言貼圖）。
-- ============================================================================

alter table public.presence
  add column if not exists today_steps int check (today_steps between 0 and 200000);

update public.presence set today_active_kcal = null where today_active_kcal is not null;

revoke insert, update on public.presence from authenticated;
grant insert (user_id, lat, lng, status, today_steps, expires_at) on public.presence to authenticated;
-- user_id 也要給 update：PostgREST 的 upsert 會寫 set user_id = excluded.user_id；
-- presence_owner 的 with check 仍保證只能是自己
grant update (user_id, lat, lng, status, today_steps, expires_at) on public.presence to authenticated;
