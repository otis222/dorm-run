/**
 * Design tokens（docs/04 §2–§5）。
 * 色票是中期簡報的近似值；UI 組員用 Canva 取色後更新這裡與 docs/04，並重跑對比度檢查。
 * 規則：主按鈕 primary 底＋text 字；粉彩底一律 text 字；不用紅色表示超標或警告（改用 warm）。
 */
export const colors = {
  bg: '#FFF8F2', // 奶油底
  surface: '#FFFFFF',
  surfaceAlt: '#FCEFE6',
  text: '#3A2E2B', // 暖深棕（主要文字）
  textMuted: '#6E5E59', // 次要文字（bg 上 5.9:1）
  primary: '#F08A5D', // 蜜桃橘：主按鈕底色（上面放 text 色字，5.3:1）
  primaryText: '#B4532A', // 橘色文字／連結（bg 上 4.7:1）
  rose: '#E8A3AE', // 社交、摯友
  butter: '#FFE3A3', // EXP、成就
  sky: '#A9D6EE', // 運動、步數
  mint: '#8FD3B6', // 還清、健康
  warm: '#F5B85C', // 超出、提醒（取代紅色）
  border: '#E6D3C8', // 裝飾性分隔線
  overlay: 'rgba(58,46,43,0.4)',
  track: '#F1E3D9', // 進度條底軌（裝飾用）
  dull: '#EDE4DE', // S02 開場「沒精神」端的灰暖背景（text 色字 > 10:1）
} as const;

export type ColorName = keyof typeof colors;

/** 8pt 系統 */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;

export const radius = { sm: 10, md: 16, lg: 20, pill: 999 } as const;

/** 觸控目標最小尺寸（pt） */
export const minTouch = 44;

export const layout = {
  pagePadding: 20,
  buttonHeight: 52,
  cardRadius: radius.lg,
  progressHeight: 10,
} as const;

/** iOS 字級（pt／行高）；版面緊的元件用 maxFontScale 限制放大倍率 */
export const typography = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700' },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600' },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400' },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400' },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
} as const;

export type TypographyVariant = keyof typeof typography;

export const maxFontScale = 1.4;

/** 動效時長（ms）：微互動 150、一般轉場 250、慶祝 ≤ 1500 */
export const motion = {
  micro: 150,
  transition: 250,
  celebrate: 1500,
  pressScale: 0.97,
} as const;

export const shadow = {
  card: {
    shadowColor: '#3A2E2B',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
} as const;
