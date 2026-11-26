import { Placeholder, Screen } from '@/components/ui';
import { t } from '@/i18n/zh-TW';

/** S20 地圖雷達（P1，M5 T5.1 製作；完成前顯示「即將開放」） */
export default function RadarScreen() {
  return (
    <Screen>
      <Placeholder
        title={t.tabs.radar}
        description={`${t.common.comingSoon}｜${t.radar.placeholder}`}
      />
    </Screen>
  );
}
