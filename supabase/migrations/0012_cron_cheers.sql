-- ============================================================================
-- 0012_cron_cheers.sql — F3 圍觀紀錄清理排程（函式在 0011_cheers.sql）
-- 跟 0002 一樣需要先在 Dashboard 啟用 pg_cron；本機 RLS 測試（PGlite）會自動略過本檔。
-- pg_cron 用 UTC：20:10 UTC＝台北 04:10（緊接在 04:00 債減半之後）。
-- ============================================================================
select cron.schedule('cleanup-task-watchers-daily', '10 20 * * *', $$select private.cleanup_task_watchers()$$);
