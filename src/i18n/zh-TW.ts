/**
 * 介面文字（繁體中文）。畫面不可寫死字串，一律從這裡取。
 * 禁用詞：醜、肥豬、胖子、罪、懲罰、警告、失敗（docs/04 §6）。
 */
export const zhTW = {
  appName: '圍觀跑操場',
  common: {
    loading: '載入中…',
    retry: '再試一次',
    comingSoon: '即將開放',
    next: '下一步',
    done: '完成',
    cancel: '取消',
    demoBadge: 'Demo 模式',
  },
  tabs: {
    home: '主頁',
    log: '紀錄',
    radar: '雷達',
    social: '好友',
    me: '我的',
  },
  auth: {
    title: '歡迎來到圍觀跑操場',
    subtitle: '拍照記錄、讓角色陪你一起動',
    demoSignIn: '用 Demo 帳號進入',
    placeholder: '登入／註冊畫面（M1 製作）',
  },
  onboarding: {
    placeholder: '開場流程（M1 製作）',
    skipForNow: '先進主頁看看',
  },
  home: {
    placeholder: '主頁（M2 製作）',
  },
  log: {
    placeholder: '紀錄週曆（M3 製作）',
  },
  radar: {
    placeholder: '地圖雷達（M5 製作）',
  },
  social: {
    placeholder: '動態牆、排行、動友（M4 製作）',
  },
  me: {
    placeholder: '我的（M4 製作）',
    signOut: '登出',
    resetDemo: '重置 Demo 資料',
  },
  a11y: {
    progress: (label: string, percent: number) => `${label}，${percent}%`,
  },
} as const;

export const t = zhTW;
