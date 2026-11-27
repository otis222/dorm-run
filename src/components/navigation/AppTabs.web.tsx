import {
  TabList,
  TabSlot,
  TabTrigger,
  Tabs,
  type TabListProps,
  type TabTriggerSlotProps,
} from 'expo-router/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { colors, minTouch, radius, space, stroke } from '@/theme/tokens';

import { TABS } from './tabConfig';

/**
 * Web 預覽專用：NativeTabs 在 web 會畫在頂端，這裡改成跟手機一樣的底部 tab 列。
 * 只影響 web（開發預覽），手機一律用 AppTabs.tsx 的原生 tab。
 */
export default function AppTabs() {
  return (
    <Tabs style={styles.root}>
      <TabSlot style={styles.slot} />
      <TabList asChild>
        <BottomBar>
          {TABS.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton icon={tab.web} label={tab.label} />
            </TabTrigger>
          ))}
        </BottomBar>
      </TabList>
    </Tabs>
  );
}

function BottomBar(props: TabListProps) {
  const insets = useSafeAreaInsets();
  return <View {...props} style={[styles.bar, { paddingBottom: insets.bottom + space.xs }]} />;
}

function TabButton({
  isFocused,
  icon,
  label,
  ...props
}: Omit<TabTriggerSlotProps, 'ref'> & { icon: IconName; label: string }) {
  const color = isFocused ? colors.primaryText : colors.textMuted;
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={styles.tab}
    >
      <View style={[styles.iconWrap, isFocused && styles.iconWrapOn]}>
        <Icon name={icon} size={22} color={color} />
      </View>
      <Text variant="caption" tight style={{ color }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  slot: { flex: 1 },
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: stroke,
    borderTopColor: colors.line,
    paddingTop: space.xs,
  },
  tab: { flex: 1, alignItems: 'center', minHeight: minTouch, gap: 2 },
  iconWrap: { paddingHorizontal: space.lg, paddingVertical: 2, borderRadius: radius.pill },
  iconWrapOn: { backgroundColor: colors.peachSoft },
});
