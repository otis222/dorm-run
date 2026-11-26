-- ============================================================================
-- 0002_cron.sql — 排程（來源：docs/schema_draft.sql PART G）
-- 先在 Supabase Dashboard → Integrations → Cron 啟用 pg_cron，再 `npx supabase db push`。
-- pg_cron 預設用 UTC：20:00 UTC＝台北 04:00。
-- 本機 RLS 測試（PGlite）沒有 pg_cron，會自動略過本檔。
-- ============================================================================
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule('debt-decay-0400-taipei', '0 20 * * *', $$select private.apply_daily_debt_decay()$$);
select cron.schedule('expire-tasks-every-10min', '*/10 * * * *', $$select private.expire_overdue_tasks()$$);
