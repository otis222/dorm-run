import { Placeholder, Screen } from '@/components/ui';
import { t } from '@/i18n/zh-TW';

/** S15 紀錄週曆（M3 T3.5 製作） */
export default function LogScreen() {
  return (
    <Screen>
      <Placeholder title={t.tabs.log} description={t.log.placeholder} />
    </Screen>
  );
}
