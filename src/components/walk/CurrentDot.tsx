import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme/tokens';

const DOT = 18;
const HALO = 40;

/** 地圖上的「目前位置」：藍點＋白邊＋淡淡的光圈（靜態，不閃爍） */
export function CurrentDot() {
  return (
    <View style={styles.halo}>
      <View style={styles.dot} />
    </View>
  );
}

const styles = StyleSheet.create({
  halo: {
    width: HALO,
    height: HALO,
    borderRadius: HALO / 2,
    backgroundColor: colors.skyHalo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: colors.skyLip,
    borderWidth: 3,
    borderColor: colors.surface,
  },
});
