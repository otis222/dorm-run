import { NativeTabs } from 'expo-router/native-tabs';

import { colors } from '@/theme/tokens';

import { TABS } from './tabConfig';

/**
 * 手機：原生 tab 列。
 * - iOS 26：系統自動畫液態玻璃（backgroundColor 不會生效），這裡只決定選取色。
 * - 舊 iOS／Android：淺暖底＋主動作橘的選取色（Android 是 Material 底部導覽的膠囊指示）。
 * 標籤用系統字（v3：中文不用粉圓）。
 */
export default function AppTabs() {
  return (
    <NativeTabs
      backgroundColor={colors.surfaceAlt}
      indicatorColor={colors.peachSoft}
      tintColor={colors.primaryText}
      iconColor={{ default: colors.textMuted, selected: colors.primaryText }}
      labelStyle={{
        default: { color: colors.textMuted },
        selected: { color: colors.primaryText, fontWeight: '600' },
      }}
    >
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
