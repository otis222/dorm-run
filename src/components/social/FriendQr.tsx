import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { friendQrValue } from '@/domain/qr';
import { t } from '@/i18n/zh-TW';
import { colors, radius, space, stroke } from '@/theme/tokens';

type FriendQrProps = {
  handle: string;
  size?: number;
};

/** S22 我的好友 QR Code（內容：`dormrun://friend/<handle>`） */
export function FriendQr({ handle, size = 176 }: FriendQrProps) {
  return (
    <View
      style={styles.frame}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t.friends.qrA11y(handle)}
    >
      <QRCode
        value={friendQrValue(handle)}
        size={size}
        color={colors.ink}
        backgroundColor={colors.surface}
        ecl="M"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'center',
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: stroke,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
});
