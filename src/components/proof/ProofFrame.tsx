import { useLayoutEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AvatarHead } from '@/components/avatar';
import { PROOF_ASPECT, moveSticker } from '@/domain/proof';
import type { ProofSticker } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { colors, radius, stroke } from '@/theme/tokens';

type ProofFrameProps = {
  /** 照片或影片（會鋪滿 3:4 的框，cover 裁切） */
  children: ReactNode;
  stickers: readonly ProofSticker[];
  /** S13 預覽：可以拖曳頭貼；動態牆上只顯示 */
  editable?: boolean;
  selected?: number | null;
  onSelect?: (index: number) => void;
  onChange?: (index: number, next: ProofSticker) => void;
  accessibilityLabel?: string;
};

/**
 * S13 證明畫面：3:4、圓角；媒體鋪底，角色頭貼依 overlay 座標疊在上面（不燒進檔案）。
 * 拍、預覽、動態牆都用這個框，座標才會對得上。
 */
export function ProofFrame({
  children,
  stickers,
  editable = false,
  selected = null,
  onSelect,
  onChange,
  accessibilityLabel,
}: ProofFrameProps) {
  const [width, setWidth] = useState(0);
  const height = width / PROOF_ASPECT;
  return (
    <View
      style={styles.frame}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityLabel={accessibilityLabel}
    >
      <View style={StyleSheet.absoluteFill}>{children}</View>
      {width > 0
        ? stickers.map((s, i) => (
            <StickerView
              key={i}
              index={i}
              sticker={s}
              width={width}
              height={height}
              editable={editable}
              selected={editable && selected === i}
              onSelect={onSelect}
              onChange={onChange}
            />
          ))
        : null}
    </View>
  );
}

function StickerView({
  index,
  sticker,
  width,
  height,
  editable,
  selected,
  onSelect,
  onChange,
}: {
  index: number;
  sticker: ProofSticker;
  width: number;
  height: number;
  editable: boolean;
  selected: boolean;
  onSelect?: (index: number) => void;
  onChange?: (index: number, next: ProofSticker) => void;
}) {
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const px = sticker.size * width;

  // 新位置畫上去的同時把拖曳的位移歸零（不會閃回原位）
  useLayoutEffect(() => {
    tx.set(0);
    ty.set(0);
  }, [sticker.x, sticker.y, tx, ty]);

  const select = () => onSelect?.(index);
  const commit = (dx: number, dy: number) => {
    const next = moveSticker(sticker, dx / width, dy / height);
    if (next.x === sticker.x && next.y === sticker.y) {
      tx.set(0);
      ty.set(0);
      return;
    }
    onChange?.(index, next);
  };

  const pan = usePanGesture({
    enabled: editable,
    onActivate: () => scheduleOnRN(select),
    onUpdate: (e) => {
      tx.set(e.translationX);
      ty.set(e.translationY);
    },
    onDeactivate: (e) => scheduleOnRN(commit, e.translationX, e.translationY),
  });

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[
          styles.sticker,
          {
            left: sticker.x * width - px / 2,
            top: sticker.y * height - px / 2,
            width: px,
            height: px,
            borderRadius: px / 2,
          },
          selected ? styles.selected : null,
          style,
        ]}
        accessible={editable}
        accessibilityRole={editable ? 'adjustable' : undefined}
        accessibilityLabel={editable ? t.proof.a11ySticker(index + 1) : undefined}
        onTouchStart={editable ? select : undefined}
      >
        <AvatarHead config={sticker.avatar} size={px} />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: PROOF_ASPECT,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.cameraBg,
  },
  sticker: { position: 'absolute' },
  selected: { borderWidth: stroke + 1, borderColor: colors.primary },
});
