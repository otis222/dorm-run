-- ============================================================================
-- 0010 揪團團體照（M5 T5.2，S19）——只新增，不刪不改
--   1. post_kind 加 event_photo
--   2. posts 加 event_id：團體照綁活動（活動刪掉時設成 null）
--   參加者的 EXP（event_joined +25，每個活動每人一次）由 Edge Function game 的 eventPhoto 發；
--   App 不能寫 exp_ledger。活動上傳過團體照後 status＝done（不能再加入、不會重複發）。
-- ============================================================================

alter type public.post_kind add value if not exists 'event_photo';

alter table public.posts
  add column if not exists event_id uuid references public.events(id) on delete set null;

create index if not exists posts_event on public.posts (event_id) where event_id is not null;
