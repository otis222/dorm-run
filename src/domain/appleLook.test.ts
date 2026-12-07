import { appleLook } from './appleLook';

describe('appleLook（S03 蘋果，參考圖兩列）', () => {
  it.each([
    [100, 'tired', 0],
    [92, 'squint', 0],
    [84, 'round', 0.16],
    [76, 'wink', 0.42],
    [68, 'happy', 0.68],
    [60, 'grin', 0.94],
    [50, 'core', 1],
  ] as const)('身高 175、體重 %d → %s，咬痕約 %d', (kg, face, bite) => {
    const look = appleLook(175, kg);
    expect(look.face).toBe(face);
    expect(look.bite).toBeCloseTo(bite, 1);
  });

  it('體重越重越寬', () => {
    const widths = [50, 60, 68, 76, 84, 92, 100].map((kg) => appleLook(175, kg).widthFactor);
    widths.slice(1).forEach((w, i) => expect(w).toBeGreaterThanOrEqual(widths[i] ?? 0));
    expect(appleLook(175, 120).widthFactor).toBe(1);
    expect(appleLook(175, 40).widthFactor).toBe(0);
  });

  it.each([
    [150, 'sleepy', ['zzz']],
    [160, 'squint', []],
    [170, 'round', []],
    [175, 'wink', []],
    [180, 'wink', ['rays']],
    [185, 'happy', ['rays']],
    [190, 'happy', ['rays']],
  ] as const)('體重 76、身高 %d → %s', (cm, face, effects) => {
    const look = appleLook(cm, 76);
    expect(look.face).toBe(face);
    expect(look.effects).toEqual(effects);
  });

  it('身高越高越修長，150 以下最扁、190 以上最高', () => {
    expect(appleLook(140, 60).heightFactor).toBe(0);
    expect(appleLook(170, 60).heightFactor).toBeCloseTo(0.5);
    expect(appleLook(200, 60).heightFactor).toBe(1);
  });

  it('很重時流汗、沒有活力光芒', () => {
    expect(appleLook(185, 120).effects).toEqual(['sweat']);
  });

  it('BMI 18.5 是果核的分界', () => {
    // 170 cm：53.5 kg → 18.5，53 kg → 18.3
    expect(appleLook(170, 53.5).face).not.toBe('core');
    expect(appleLook(170, 53).face).toBe('core');
  });
});
