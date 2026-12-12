import { useEffect, useRef, useState } from 'react';
import {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { hillSway } from '@/domain/hill';

import { HILL_LAYER_T } from './FoodHill';

/** 每一層掉下來（或滑走）多久；一次變很多層時整段最多 MAX_MS，升級畫面（1.5 秒後跳出）前要演完 */
const LAYER_MS = 300;
const MAX_MS = 900;
/** 左右晃一趟多久：慢慢的，不會看了不舒服 */
const SWAY_MS = 1700;
/** 食物塞進腳下時角色跳一下的高度（畫布座標） */
const HOP = 46;

/**
 * 食物小山的動畫：層數改變時一層一層加（減），角色跟著升高（降低）；三層以上慢慢晃。
 * 起始值就是目前層數，所以動畫沒跑也一定看得到正確的高度；減少動態時直接換、不晃。
 *
 * target 沒給＝資料還沒載入：先不畫，第一次拿到層數時直接就位，免得看起來像剛剛又吃了很多。
 * animate＝false（主頁）：層數改變也直接換；「掉下來」只留給剛吃完、剛還完的畫面。
 */
export function useHill(target: number | undefined, k: number, animate: boolean) {
  const layers = target ?? 0;
  const reduceMotion = useReducedMotion();
  const level = useSharedValue(layers);
  const direction = useSharedValue(1);
  const sway = useSharedValue(0);
  // 畫過的最高層：往下減的時候，上面那幾層還要留著滑走
  const [count, setCount] = useState(layers);
  if (layers > count) setCount(layers);

  const last = useRef(target);
  useEffect(() => {
    if (target === undefined || target === last.current) return;
    const before = last.current;
    last.current = target;
    const steps = Math.abs(target - (before ?? 0));
    direction.set(target > (before ?? 0) ? 1 : -1);
    level.set(
      before === undefined || !animate || reduceMotion
        ? target
        : withTiming(target, {
            duration: Math.min(MAX_MS, LAYER_MS * steps),
            easing: Easing.linear,
          }),
    );
  }, [target, animate, reduceMotion, level, direction]);

  const angle = reduceMotion ? 0 : hillSway(layers);
  useEffect(() => {
    if (angle === 0) {
      sway.set(withTiming(0, { duration: 200 }));
      return;
    }
    const easing = Easing.inOut(Easing.sin);
    sway.set(
      withRepeat(
        withSequence(
          withTiming(angle, { duration: SWAY_MS, easing }),
          withTiming(-angle, { duration: SWAY_MS, easing }),
        ),
        -1,
      ),
    );
  }, [angle, sway]);

  const swayStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sway.get()}deg` }] }));
  const liftStyle = useAnimatedStyle(() => {
    const v = level.get();
    const hop = Math.sin((v - Math.floor(v)) * Math.PI) * HOP;
    return { transform: [{ translateY: -(v * HILL_LAYER_T + hop) * k }] };
  });
  return { level, direction, count, swayStyle, liftStyle };
}
