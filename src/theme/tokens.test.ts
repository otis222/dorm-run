import { colors } from './tokens';

/** WCAG 2.1 相對亮度與對比度 */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('design tokens contrast (docs/04 §2)', () => {
  it('body text on backgrounds ≥ 4.5:1', () => {
    for (const bg of [colors.bg, colors.surface, colors.surfaceAlt]) {
      expect(contrast(colors.text, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.textMuted, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('primary button uses dark text (≥ 4.5:1)', () => {
    expect(contrast(colors.text, colors.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it('primaryText links on bg ≥ 4.5:1', () => {
    expect(contrast(colors.primaryText, colors.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('pastel fills with text color > 6:1', () => {
    for (const bg of [colors.rose, colors.butter, colors.sky, colors.mint, colors.warm]) {
      expect(contrast(colors.text, bg)).toBeGreaterThan(6);
    }
  });
});
