import { bmi as calcBmi, BMI_UNDERWEIGHT } from './rules';

/**
 * S03 蘋果角色的外觀（2026-12-07 人類決定照參考圖，PRD S03、docs/03 §9-13）：
 * 寬度跟 BMI、高度跟身高連續變化；BMI 越低咬痕越深，< 18.5 變果核；表情依 BMI 與身高。
 * 純函式：元件只負責把這些數字畫出來。
 */

export type AppleFace =
  'tired' | 'squint' | 'round' | 'wink' | 'happy' | 'grin' | 'sleepy' | 'core';
export type AppleEffect = 'sweat' | 'zzz' | 'rays';

export type AppleLook = {
  bmi: number;
  /** 0＝最窄、1＝最寬 */
  widthFactor: number;
  /** 0＝最扁（矮）、1＝最修長（高） */
  heightFactor: number;
  /** 咬痕深度 0–1 */
  bite: number;
  face: AppleFace;
  effects: AppleEffect[];
};

const BMI_NARROWEST = 19;
const BMI_WIDEST = 33;
const HEIGHT_SHORTEST = 150;
const HEIGHT_TALLEST = 190;
const BITE_START_BMI = 29;
const BITE_FULL_BMI = 19;
const SLEEPY_AT_OR_BELOW_CM = 155;
const RAYS_AT_OR_ABOVE_CM = 178;

/** 由高到低：BMI ≥ 門檻就用這張臉（最後一段到 18.5 為止，再低是果核） */
const FACE_BANDS: readonly { min: number; face: AppleFace }[] = [
  { min: 31, face: 'tired' },
  { min: 28, face: 'squint' },
  { min: 26, face: 'round' },
  { min: 23.5, face: 'wink' },
  { min: 20.5, face: 'happy' },
  { min: BMI_UNDERWEIGHT, face: 'grin' },
];

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function appleLook(heightCm: number, weightKg: number): AppleLook {
  const b = Math.round(calcBmi(heightCm, weightKg) * 10) / 10;
  const widthFactor = clamp01((b - BMI_NARROWEST) / (BMI_WIDEST - BMI_NARROWEST));
  const heightFactor = clamp01((heightCm - HEIGHT_SHORTEST) / (HEIGHT_TALLEST - HEIGHT_SHORTEST));
  const bite = clamp01((BITE_START_BMI - b) / (BITE_START_BMI - BITE_FULL_BMI));

  if (b < BMI_UNDERWEIGHT) {
    return { bmi: b, widthFactor, heightFactor, bite: 1, face: 'core', effects: [] };
  }

  const effects: AppleEffect[] = [];
  let face: AppleFace = FACE_BANDS.find((band) => b >= band.min)?.face ?? 'grin';
  if (heightCm <= SLEEPY_AT_OR_BELOW_CM) {
    face = 'sleepy';
    effects.push('zzz');
  } else if (face === 'tired') {
    effects.push('sweat');
  } else if (heightCm >= RAYS_AT_OR_ABOVE_CM) {
    effects.push('rays');
  }
  return { bmi: b, widthFactor, heightFactor, bite, face, effects };
}
