import AppTabs from '@/components/navigation/AppTabs';
import { useWeighReminderSync } from '@/features/body/hooks';
import { useDemoSchedules } from '@/features/game/hooks';
import { useMealQueueRunner } from '@/features/meals/hooks';
import { useInboxRealtime } from '@/features/social/hooks';

/** 5 個 tab：手機用原生 tab 列（AppTabs.tsx）；web 預覽用底部自訂 tab 列（AppTabs.web.tsx） */
export default function TabsLayout() {
  // Demo：開 App／回前景時補做 04:00 減半與任務到期（正式版由 Supabase Cron 做）
  useDemoSchedules();
  // 離線拍的照片：恢復連線／回前景時補上傳、補分析
  useMealQueueRunner();
  // 收件匣：Supabase 用 Realtime 即時通知（Demo 靠定時重抓）
  useInboxRealtime();
  // 每週量體重提醒（S21 開關，預設開）：開著就排週日 09:00 的本機通知，關掉就取消
  useWeighReminderSync();
  return <AppTabs />;
}
