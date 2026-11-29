-- ============================================================================
-- 0009 證明影音（M5 T5.3，S13）
--   post-media 單檔上限 5 MB、只收照片與影片（App 端也會先擋、錄影設 maxFileSize）。
--   只改 bucket 設定，不動資料。遮臉貼紙存在 posts.overlay（0001 就有的 jsonb 欄位）。
-- ============================================================================

update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg', 'image/png', 'video/mp4', 'video/quicktime']
 where id = 'post-media';
