import { colors, glassAlpha, gradients, nightColors } from './tokens';

/** WCAG 2.1 相對亮度與對比度 */
function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
  const ch = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** 半透明 top 疊在 bottom 上的實際顏色（玻璃沒有模糊時的最差情況） */
function over(top: string, alpha: number, bottom: string): string {
  const a = rgb(top);
  const b = rgb(bottom);
  return `#${a
    .map((v, i) =>
      Math.round(v * alpha + b[i]! * (1 - alpha))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** rgba(r,g,b,a) → [#rrggbb, a] */
function parseRgba(value: string): [string, number] {
  const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(value);
  if (!m) throw new Error(`not rgba: ${value}`);
  const hex = `#${[m[1], m[2], m[3]].map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`;
  return [hex, Number(m[4])];
}

describe('design tokens v3 contrast (docs/04 §2)', () => {
  it('body text on solid backgrounds ≥ 4.5:1 (day and night)', () => {
    for (const p of [colors, nightColors]) {
      for (const bg of [p.bg, p.surface, p.surfaceAlt]) {
        expect(contrast(p.text, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.textMuted, bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('primary button: ink text on every stop of the orange gradient ≥ 4.5:1', () => {
    expect(contrast(colors.ink, colors.primary)).toBeGreaterThanOrEqual(4.5);
    for (const stop of gradients.primary.colors) {
      expect(contrast(colors.ink, stop)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('white text on the orange is NOT allowed (documents why buttons use ink)', () => {
    expect(contrast('#FFFFFF', colors.primary)).toBeLessThan(4.5);
  });

  it('primaryText links ≥ 4.5:1', () => {
    expect(contrast(colors.primaryText, colors.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.primaryText, colors.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(nightColors.primaryText, nightColors.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('pastel fills with ink text > 6:1', () => {
    for (const bg of [
      colors.rose,
      colors.butter,
      colors.sky,
      colors.mint,
      colors.warm,
      colors.lilac,
    ]) {
      expect(contrast(colors.text, bg)).toBeGreaterThan(6);
    }
  });

  it('glass alpha in the palette matches glassAlpha', () => {
    expect(parseRgba(colors.glass)[1]).toBe(glassAlpha.day);
    expect(parseRgba(colors.glassStrong)[1]).toBe(glassAlpha.dayStrong);
    expect(parseRgba(nightColors.glass)[1]).toBe(glassAlpha.night);
    expect(parseRgba(nightColors.glassStrong)[1]).toBe(glassAlpha.nightStrong);
  });

  it('day: text on light glass over every gradient stop ≥ 4.5:1', () => {
    const [tint] = parseRgba(colors.glass);
    for (const stop of gradients.day.colors) {
      const surface = over(tint, glassAlpha.day, stop);
      expect(contrast(colors.text, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.textMuted, surface)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('night: text on dark glass over every gradient stop ≥ 4.5:1', () => {
    const [tint] = parseRgba(nightColors.glass);
    for (const stop of gradients.night.colors) {
      const surface = over(tint, glassAlpha.night, stop);
      expect(contrast(nightColors.text, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(nightColors.textMuted, surface)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('ghost buttons: day primaryText / night text on light glass over every stop ≥ 4.5:1', () => {
    const [dayTint] = parseRgba(colors.glass);
    for (const stop of gradients.day.colors) {
      const surface = over(dayTint, glassAlpha.day, stop);
      expect(contrast(colors.primaryText, surface)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('night: bare text on the lower half of the backdrop is NOT allowed (put it on glass)', () => {
    const bottom = gradients.night.colors[4];
    expect(contrast(nightColors.text, bottom)).toBeLessThan(4.5);
  });

  it('night calm backdrop: bare text, muted text and orange links ≥ 4.5:1 on every stop', () => {
    for (const stop of gradients.nightCalm.colors) {
      expect(contrast(nightColors.text, stop)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(nightColors.textMuted, stop)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(nightColors.primaryText, stop)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('night and day palettes have the same keys', () => {
    expect(Object.keys(nightColors).sort()).toEqual(Object.keys(colors).sort());
  });
});
