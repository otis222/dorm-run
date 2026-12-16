/**
 * Design tokens（docs/04 §2–§5）。
 * 規則：主按鈕 primary 底＋墨色字（白字在橘底上只有 2.6:1，不合格）；粉彩底一律墨色字；
 * 不用紅色表示超標或警告（改用 warm）。
 *
 * v3 視覺（2026-12-04，樣張 https://claude.ai/artifact/5uhFNkcsZzCneroAVxQ5QJ ）：
 * 「液態玻璃＋3D 公仔」——漸層背景做氣氛、半透明玻璃做層次、一個主動作色。
 * 拿掉 v2 的深棕粗描邊與底部色帶；為了不讓還沒換新的頁面一次壞掉，
 * 舊名稱（lip、stroke、*Lip）先保留，數值換成 v3 的細邊與鮮色，V4 逐頁換新時再清掉。
 *
 * 色票分白天（colors）與夜間（nightColors）兩組、key 完全相同；
 * 元件用 usePalette() 取目前這一組，頁面的 StyleSheet 用 colors（白天）。
 */
export const colors = {
  bg: '#F4EAE2', // 晨光漸層最上面那一色（沒有 Backdrop 的頁面底色）
  surface: '#FFFFFF',
  surfaceAlt: '#F8F0EF',
  text: '#2B2233', // 墨色（主要文字）
  textMuted: '#6B5F70', // 次要文字
  ink: '#2B2233', // 選取框、強調描邊（= text）
  primary: '#FF7A45', // 主動作橘：主按鈕底色（上面放墨色字，5.9:1）
  primaryText: '#A0421C', // 橘色文字／連結
  rose: '#F9BDCB', // 社交、摯友（粉彩底）
  butter: '#FFE29A', // EXP、成就
  sky: '#B6DDF7', // 運動、步數
  mint: '#A8E4C9', // 還清、健康
  warm: '#FFCB85', // 超出、提醒（取代紅色）
  lilac: '#DCD2FA', // 成就、等級
  border: '#E4D7DD', // 裝飾性分隔線
  line: '#ECE1E6', // 卡片細邊
  overlay: 'rgba(43,34,51,0.4)',
  track: '#EADFE3', // 進度條底軌（裝飾用）
  dull: '#E9E1DE', // S02 開場「沒精神」端的灰暖背景

  // 功能鮮色（v3）：進度條填色、圖示、小面積強調；不放文字
  primaryLip: '#E8602F',
  surfaceLip: '#E4D7DD',
  butterLip: '#FFC94D', // EXP
  skyLip: '#5AAEEA', // 運動
  mintLip: '#3FBF8F', // 還清
  roseLip: '#F2668B', // 社交
  warmLip: '#FFB347', // 提醒
  lilacLip: '#A08BEA', // 成就

  // 淡色底（大面積背景、選取狀態）
  skySoft: '#EAF4FC',
  skySoftLine: '#CFE5F6',
  skyHalo: 'rgba(90,174,234,0.22)', // 地圖上目前位置的光圈
  mintSoft: '#E6F7EF',
  butterSoft: '#FFF5DA',
  roseSoft: '#FDEBF0',
  peachSoft: '#FFE6DA',

  // 玻璃（只當底，不放資訊）
  glass: 'rgba(255,255,255,0.52)',
  glassStrong: 'rgba(255,255,255,0.74)',
  glassEdge: 'rgba(255,255,255,0.75)',
  glassHighlight: 'rgba(255,255,255,0.95)',
  glassShadow: 'rgba(110,70,100,0.14)',

  // 相機（S08 全螢幕取景）
  cameraBg: '#1B1620',
  cameraScrim: 'rgba(27,22,32,0.55)',
  onCamera: '#FFFFFF',
} as const;

export type ColorName = keyof typeof colors;
export type Palette = { readonly [K in ColorName]: string };

/**
 * 夜間（台北 21:00–05:00）：靛紫夜色＋深色玻璃。
 * 夜色底部是很亮的杏色，深色玻璃要 64% 才能讓次要文字維持 ≥ 4.5:1（tokens.test.ts 把關）。
 * 粉彩底（rose、butter…）兩組一樣，上面的字由元件切回白天色（SchemeProvider day）。
 */
export const nightColors: Palette = {
  ...colors,
  bg: '#23284F',
  surface: '#3A3768',
  surfaceAlt: '#312E5E',
  text: '#F7F2FA',
  textMuted: '#E2DAEC',
  ink: '#F7F2FA',
  primary: '#FF8A57',
  primaryText: '#FFB792',
  border: '#57538A',
  line: '#4B4780',
  overlay: 'rgba(8,8,28,0.55)',
  track: '#47437A',
  skySoft: '#2D4170',
  skySoftLine: '#45619A',
  skyHalo: 'rgba(120,190,245,0.28)',
  mintSoft: '#2A4A58',
  butterSoft: '#4A4058',
  roseSoft: '#4A3462',
  peachSoft: '#4E3A5C',
  glass: 'rgba(28,30,68,0.64)',
  glassStrong: 'rgba(28,30,68,0.76)',
  glassEdge: 'rgba(255,255,255,0.2)',
  glassHighlight: 'rgba(255,255,255,0.32)',
  glassShadow: 'rgba(10,10,40,0.35)',
};

/** 玻璃的不透明度（對比度測試用；要跟上面 glass 的 alpha 一致） */
export const glassAlpha = { day: 0.52, dayStrong: 0.74, night: 0.64, nightStrong: 0.76 } as const;

/** 背景漸層（Backdrop）：上 → 下 */
export const gradients = {
  day: {
    colors: ['#F4EAE2', '#F1D6C6', '#ECC8B8', '#C9BCC6', '#A9C4E0'],
    locations: [0, 0.3, 0.46, 0.7, 1],
  },
  night: {
    colors: ['#23284F', '#403D6E', '#826897', '#DBA29E', '#F4C99E'],
    locations: [0, 0.32, 0.62, 0.86, 1],
  },
  /**
   * 夜間「安靜版」：給捲動清單頁（好友動態、排行、動友）。字會捲到任何位置，
   * 所以不要下方的杏色晚霞，整片深靛紫，裸字在哪裡都 ≥ 4.5:1。
   */
  nightCalm: {
    colors: ['#23284F', '#2C2D5C', '#383768', '#443F72', '#4F467A'],
    locations: [0, 0.3, 0.6, 0.85, 1],
  },
  /** 主按鈕：亮橘 → 主動作橘 → 深一點的橘（墨色字在最深處仍 ≥ 4.5:1） */
  primary: { colors: ['#FFB06A', '#FF7A45', '#F2603A'], locations: [0, 0.6, 1] },
} as const satisfies Record<string, { colors: readonly string[]; locations: readonly number[] }>;

/** Backdrop 的柔和光暈（座標、半徑是畫面寬的百分比）與夜空星星 */
export const backdrop = {
  glows: {
    day: [
      { cx: 82, cy: 12, r: 55, color: '#FFD9C2', opacity: 0.7 },
      { cx: 10, cy: 78, r: 60, color: '#BFDDF5', opacity: 0.55 },
    ],
    night: [
      { cx: 85, cy: 18, r: 50, color: '#8C76C8', opacity: 0.45 },
      { cx: 50, cy: 96, r: 65, color: '#FFC9A0', opacity: 0.4 },
    ],
    /** 安靜版只留右上的紫色光暈（下方暖光會讓裸字看不清楚） */
    nightCalm: [{ cx: 85, cy: 18, r: 50, color: '#8C76C8', opacity: 0.35 }],
  },
  star: '#FFFFFF',
  starOpacity: 0.7,
  /** 顆粒 PNG 本身 alpha 平均約 18%，再乘這個 ≈ 2.5%（手機上 4% 已經看得到顆粒） */
  grainOpacity: 0.14,
} as const;

/**
 * 預設台座（platform_basic）改成程式畫的玻璃盤：白天＝白色霧面玻璃，夜間＝發暖光的杏色玻璃。
 * top／side 是上下兩個漸層停點；glow 是盤子下方的光暈。
 */
export const platformGlass = {
  day: {
    top: ['rgba(255,255,255,0.92)', 'rgba(255,255,255,0.5)'],
    side: ['rgba(255,255,255,0.7)', 'rgba(222,206,222,0.65)'],
    rim: 'rgba(255,255,255,0.95)',
    inner: 'rgba(255,255,255,0.7)',
    glow: 'rgba(110,70,100,0.22)',
  },
  night: {
    top: ['rgba(255,226,196,0.9)', 'rgba(255,190,160,0.45)'],
    side: ['rgba(255,214,180,0.6)', 'rgba(160,120,170,0.6)'],
    rim: 'rgba(255,240,225,0.95)',
    inner: 'rgba(255,245,235,0.6)',
    glow: 'rgba(255,190,140,0.5)',
  },
} as const;

/** 小精靈對話泡泡的尾巴大小 */
export const bubbleTail = 12;

/** 可以當卡片／膠囊底色的色調；surface／alt 是玻璃，其餘是實色粉彩 */
export type Tone =
  'surface' | 'alt' | 'primary' | 'butter' | 'sky' | 'mint' | 'rose' | 'warm' | 'lilac';

/** 實色粉彩（不是玻璃）的色調：底色、細邊、對應的鮮色 */
export const toneColors: Record<Tone, { bg: string; line: string; lip: string }> = {
  surface: { bg: colors.glass, line: colors.glassEdge, lip: colors.surfaceLip },
  alt: { bg: colors.glassStrong, line: colors.glassEdge, lip: colors.surfaceLip },
  primary: { bg: colors.primary, line: colors.primaryLip, lip: colors.primaryLip },
  butter: { bg: colors.butter, line: '#FFD776', lip: colors.butterLip },
  sky: { bg: colors.sky, line: '#9FD0F2', lip: colors.skyLip },
  mint: { bg: colors.mint, line: '#8DD9B8', lip: colors.mintLip },
  rose: { bg: colors.rose, line: '#F6A5B9', lip: colors.roseLip },
  warm: { bg: colors.warm, line: '#FFBA66', lip: colors.warmLip },
  lilac: { bg: colors.lilac, line: '#C9BBF5', lip: colors.lilacLip },
};

/** surface／alt 是玻璃（跟著日夜換），其他色調是固定的實色粉彩 */
export function isGlassTone(tone: Tone): tone is 'surface' | 'alt' {
  return tone === 'surface' || tone === 'alt';
}

/** 8pt 系統 */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;

export const radius = { sm: 10, md: 16, lg: 22, xl: 24, pill: 999 } as const;

/**
 * v3 只剩細邊：stroke＝1（玻璃亮邊），lip＝1（舊頁面的 stroke + lip - 1 仍是 1）。
 * 新程式不要再用 lip。
 */
export const stroke = 1;
export const lip = 1;

/** 觸控目標最小尺寸（pt） */
export const minTouch = 44;

export const layout = {
  pagePadding: 20,
  buttonHeight: 54,
  cardRadius: radius.xl,
  progressHeight: 10,
} as const;

/**
 * 字體：中文用系統字（iOS 蘋方、Android 思源黑體），有粗細層級；
 * 數字用 Nunito（圓體英文、等寬數字）；jf open 粉圓只用在小精靈的對話泡泡。
 * 自訂字體每個字重是一個 family，不要再加 fontWeight（Android 會退回系統字）。
 */
export const fonts = {
  rounded: 'Huninn',
  num: 'Nunito_800ExtraBold',
  numBlack: 'Nunito_900Black',
} as const;

/** iOS 字級（pt／行高）；版面緊的元件用 maxFontScale 限制放大倍率 */
export const typography = {
  display: { fontSize: 40, lineHeight: 48, fontWeight: '700' },
  largeTitle: { fontSize: 32, lineHeight: 40, fontWeight: '700' },
  title1: { fontSize: 28, lineHeight: 36, fontWeight: '700' },
  title2: { fontSize: 22, lineHeight: 30, fontWeight: '700' },
  title3: { fontSize: 20, lineHeight: 27, fontWeight: '700' },
  headline: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 25, fontWeight: '400' },
  callout: { fontSize: 16, lineHeight: 23, fontWeight: '400' },
  subhead: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
  /** 小精靈對話泡泡（粉圓，只有一種字重） */
  bubble: { fontFamily: fonts.rounded, fontSize: 16, lineHeight: 23 },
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

/**
 * 彈跳的彈簧設定，`withSpring(值, spring(damping))`。質量與硬度一定要寫：Reanimated 4 的預設變成
 * 質量 4、硬度 900，只給小的 damping 會晃十秒以上停不下來。在 worklet（手勢）裡用要先在外面算好。
 */
export const spring = (damping: number, stiffness = 100) => ({ mass: 1, damping, stiffness });

/**
 * 陰影一律用 boxShadow（iOS／Android 長一樣；不用 Android elevation 的灰影）。
 * glass：上緣 1px 亮邊＋淡紫棕柔影；float：浮在上層的東西（sheet、toast）。
 */
export const shadow = {
  card: { boxShadow: '0 6px 18px rgba(110,70,100,0.12)' },
  glass: {
    day: 'inset 0 1px 0 rgba(255,255,255,0.95), 0 10px 30px rgba(110,70,100,0.14)',
    night: 'inset 0 1px 0 rgba(255,255,255,0.32), 0 12px 32px rgba(10,10,40,0.35)',
  },
  primary: 'inset 0 1px 0 rgba(255,255,255,0.55), 0 10px 20px rgba(255,122,69,0.35)',
  float: '0 -8px 30px rgba(43,34,51,0.16)',
} as const;

/**
 * S09 食物金字塔每一層的漸層與框線（上面放墨色圖示）。
 * rich＝偏油偏甜：亮橘＋柔光，不用紅色、不閃爍（docs/03 §9-6）。
 */
export const pyramidArt = {
  oil: { from: '#FFF0C4', to: '#F7D584', line: '#DDAE45' },
  rich: { from: '#FFC56B', to: '#FF9245', line: '#E8702F' },
  glow: '#FFB04A',
  protein: { from: '#FFE2D2', to: '#FFB190', line: '#E8875F' },
  grain: { from: '#FFEFC2', to: '#F6D27C', line: '#DDAE45' },
  veg: { from: '#C9F1DF', to: '#86D9B5', line: '#3FBF8F' },
  empty: { from: 'rgba(255,255,255,0.5)', to: 'rgba(255,255,255,0.5)', line: '#8E8292' },
} as const;

/**
 * 食物小山舞台（FoodHill）：side／top 是上下兩個漸層停點。食物是插圖，白天夜間共用。
 */
export const hillArt = {
  pancake: { side: ['#F6CE93', '#D6954F'], top: ['#E9A552', '#C87A32'], shine: '#FFF3D9' },
  burger: {
    side: ['#F3BE78', '#D18A45'],
    top: ['#F8CD8E', '#EDB167'],
    shine: '#FFF3D9',
    patty: '#8A5238',
    leaf: '#9CCB6C',
  },
  donut: {
    side: ['#F4CB95', '#D89C5B'],
    top: ['#FFD0D6', '#F49FB0'],
    shine: '#FFFFFF',
    sprinkles: ['#FFF6DC', '#FFD166', '#8FD3B6', '#9CCBEF'],
  },
  toast: { side: ['#F1BE7B', '#CB8B48'], top: ['#FFE08A', '#F7BE45'], shine: '#FFF8DF' },
  cake: {
    side: ['#FFE9C2', '#F2C98F'],
    top: ['#FFFFFF', '#FBEDE3'],
    shine: '#FFFFFF',
    jam: '#F08A93',
  },
} as const;

/**
 * 完成任務的獎勵禮物盒（RewardReveal）：3D 卡通公仔風，淡紫盒身（成就色）＋奶油黃緞帶；
 * 兩個值的是上下（光芒是內外）漸層。純裝飾，上面不放文字。
 */
export const giftArt = {
  front: ['#DCD0FF', '#A08BEA'],
  side: ['#B9A8F4', '#8064D6'],
  /** 盒口裡面（蓋子打開才看得到） */
  inside: ['#6A50C2', '#9B86E8'],
  lidTop: ['#F1EBFF', '#CFC2FA'],
  lidFront: ['#D3C5FD', '#A48FEC'],
  lidSide: ['#B3A0F2', '#8A70DC'],
  ribbon: ['#FFEDB8', '#FFC94D'],
  ribbonShade: ['#FFD978', '#E7A92C'],
  bowHole: '#D99A22',
  shine: '#FFFFFF',
  shadow: 'rgba(110,70,100,0.2)',
  ray: '#FFE7A6',
  glow: '#FFF3C9',
} as const;

/** 跟練的健身房背景（GymScene）：暖牆、木地板、薄荷綠軟墊；兩個值的是上下（球是內外）漸層 */
export const gymArt = {
  wall: ['#FFF6E6', '#FBE8D3'],
  floor: ['#E6C49B', '#F2DABB'],
  frame: '#FFFFFF',
  sky: ['#BFE2F5', '#EDF8FC'],
  grass: '#B4DDAE',
  rack: '#8C8396',
  rackShelf: '#B7AFC0',
  weights: ['#F4A9B6', '#8FC7EA', '#F6C85F'],
  ball: ['#DCCBF5', '#A98FD8'],
  mat: ['#B5E6CF', '#86CFAE'],
  matEdge: '#6DB797',
  shadow: 'rgba(110,70,100,0.16)',
} as const;

/** S03 蘋果角色（程式畫的亮面蘋果）專用色；白天夜間共用，蘋果是插圖不是介面 */
export const appleArt = {
  skinLight: '#FF7A6B',
  skin: '#E8322B',
  skinDark: '#B3141C',
  highlight: '#FFFFFF',
  flesh: '#FCE6C4',
  fleshEdge: '#F0C58E',
  stem: '#7A4A2A',
  face: '#4A2219',
  mouth: '#8E2A22',
  tongue: '#FF8A8A',
  blush: '#FF8FA3',
  seed: '#5A3420',
  shadow: 'rgba(120,40,50,0.16)',
  sweat: '#8CCBF2',
  rays: '#FFC94D',
  zzz: '#A08BEA',
} as const;
