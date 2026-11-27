import { NativeTabs } from 'expo-router/native-tabs';

import { colors, fonts } from '@/theme/tokens';

import { TABS } from './tabConfig';

/** 手機：原生 tab 列（iOS 系統 tab bar／Android Material 底部導覽） */
export default function AppTabs() {
  return (
    <NativeTabs
      backgroundColor={colors.surface}
      indicatorColor={colors.peachSoft}
      tintColor={colors.primaryText}
      iconColor={{ default: colors.textMuted, selected: colors.primaryText }}
      labelStyle={{
        default: { fontFamily: fonts.rounded, color: colors.textMuted },
        selected: { fontFamily: fonts.rounded, color: colors.primaryText },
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
