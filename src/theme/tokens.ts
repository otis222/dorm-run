/**
 * Design tokens（docs/04 §2–§5）。
 * 色票是中期簡報的近似值；UI 組員用 Canva 取色後更新這裡與 docs/04，並重跑對比度檢查。
 * 規則：主按鈕 primary 底＋text 字；粉彩底一律 text 字；不用紅色表示超標或警告（改用 warm）。
 *
 * v2 視覺（M2）：「貼紙＋立體按鈕」——粗圓角、深棕描邊、底部一條深一階的色帶（lip），
 * 不用模糊陰影（Android 的 elevation 陰影會灰灰髒髒）。所有 *Lip、*Soft 色都只當裝飾，不放文字以外的資訊。
 */
export const colors = {
  bg: '#FFF8F2', // 奶油底
  surface: '#FFFFFF',
  surfaceAlt: '#FCEFE6',
  text: '#3A2E2B', // 暖深棕（主要文字）
  textMuted: '#6E5E59', // 次要文字（bg 上 5.9:1）
  ink: '#3A2E2B', // 描邊（= text）
  primary: '#F08A5D', // 蜜桃橘：主按鈕底色（上面放 text 色字，5.3:1）
  primaryText: '#B4532A', // 橘色文字／連結（bg 上 4.7:1）
  rose: '#E8A3AE', // 社交、摯友
  butter: '#FFE3A3', // EXP、成就
  sky: '#A9D6EE', // 運動、步數
  mint: '#8FD3B6', // 還清、健康
  warm: '#F5B85C', // 超出、提醒（取代紅色）
  border: '#E6D3C8', // 裝飾性分隔線
  line: '#EADBD1', // 卡片描邊
  overlay: 'rgba(58,46,43,0.4)',
  track: '#F1E3D9', // 進度條底軌（裝飾用）
  dull: '#EDE4DE', // S02 開場「沒精神」端的灰暖背景（text 色字 > 10:1）

  // 立體色帶（裝飾）：比本色深一階
  primaryLip: '#C9643A',
  surfaceLip: '#E6D3C8',
  butterLip: '#E9BE5E',
  skyLip: '#79B4D4',
  mintLip: '#5DB592',
  roseLip: '#D07C8B',
  warmLip: '#D4913A',

  // 淡色底（大面積背景、選取狀態）
  skySoft: '#EAF5FB',
  skySoftLine: '#CFE6F3',
  mintSoft: '#E7F6EF',
  butterSoft: '#FFF4D6',
  roseSoft: '#FBE9EC',
  peachSoft: '#FDE7DC',

  // 相機（S08 全螢幕取景）
  cameraBg: '#1E1715',
  cameraScrim: 'rgba(30,23,21,0.55)',
  onCamera: '#FFFFFF',
} as const;

export type ColorName = keyof typeof colors;

/** 可以當卡片／膠囊底色的色調；對應的描邊與色帶 */
export type Tone = 'surface' | 'alt' | 'primary' | 'butter' | 'sky' | 'mint' | 'rose' | 'warm';

export const toneColors: Record<Tone, { bg: string; line: string; lip: string }> = {
  surface: { bg: colors.surface, line: colors.line, lip: colors.surfaceLip },
  alt: { bg: colors.surfaceAlt, line: colors.line, lip: colors.surfaceLip },
  primary: { bg: colors.primary, line: colors.ink, lip: colors.primaryLip },
  butter: { bg: colors.butter, line: colors.butterLip, lip: colors.butterLip },
  sky: { bg: colors.sky, line: colors.skyLip, lip: colors.skyLip },
  mint: { bg: colors.mint, line: colors.mintLip, lip: colors.mintLip },
  rose: { bg: colors.rose, line: colors.roseLip, lip: colors.roseLip },
  warm: { bg: colors.warm, line: colors.warmLip, lip: colors.warmLip },
};

/** 8pt 系統 */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;

export const radius = { sm: 10, md: 16, lg: 20, xl: 26, pill: 999 } as const;

/** 描邊粗細與立體色帶高度 */
export const stroke = 2;
export const lip = 4;

/** 觸控目標最小尺寸（pt） */
export const minTouch = 44;

export const layout = {
  pagePadding: 20,
  buttonHeight: 54,
  cardRadius: radius.xl,
  progressHeight: 12,
} as const;

/** 字體：jf open 粉圓（Google Fonts「Huninn」，SIL OFL）。只有一種字重，層級靠字級與顏色 */
export const fonts = {
  rounded: 'Huninn',
} as const;

/** iOS 字級（pt／行高）；版面緊的元件用 maxFontScale 限制放大倍率 */
export const typography = {
  display: { fontFamily: fonts.rounded, fontSize: 40, lineHeight: 48 },
  largeTitle: { fontFamily: fonts.rounded, fontSize: 32, lineHeight: 40 },
  title1: { fontFamily: fonts.rounded, fontSize: 28, lineHeight: 36 },
  title2: { fontFamily: fonts.rounded, fontSize: 22, lineHeight: 30 },
  title3: { fontFamily: fonts.rounded, fontSize: 20, lineHeight: 27 },
  headline: { fontFamily: fonts.rounded, fontSize: 17, lineHeight: 24 },
  body: { fontFamily: fonts.rounded, fontSize: 17, lineHeight: 25 },
  callout: { fontFamily: fonts.rounded, fontSize: 16, lineHeight: 23 },
  subhead: { fontFamily: fonts.rounded, fontSize: 15, lineHeight: 21 },
  footnote: { fontFamily: fonts.rounded, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.rounded, fontSize: 12, lineHeight: 16 },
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

/** 只給浮在畫面上的東西用（sheet、toast）；卡片一律用描邊＋色帶 */
export const shadow = {
  card: {
    shadowColor: '#3A2E2B',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
} as const;
