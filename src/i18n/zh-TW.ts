/**
 * 介面文字（繁體中文）。畫面不可寫死字串，一律從這裡取。
 * 禁用詞：醜、肥豬、胖子、罪、懲罰、警告、失敗（docs/04 §6）。
 * 國健署分級名稱（過輕、過重、肥胖…）只能出現在 S04 與 S21 的身體資料（只有本人看得到）。
 */
import type { BmiCategory, GoalMode } from '@/domain/rules';

const fmt1 = (n: number) => n.toFixed(1);
const thousands = (n: number) => n.toLocaleString('en-US');

export const zhTW = {
  appName: '圍觀跑操場',
  common: {
    loading: '載入中…',
    retry: '再試一次',
    comingSoon: '即將開放',
    next: '下一步',
    done: '完成',
    cancel: '取消',
    close: '關閉',
    skip: '略過',
    back: '上一步',
    stepOf: (step: number, total: number) => `第 ${step} 步，共 ${total} 步`,
    demoBadge: 'Demo 模式',
    errorTitle: '連線出了點狀況',
    genericError: '出了點小狀況，再試一次看看',
    configMissing:
      '還沒設定 Supabase。請在 .env 填 EXPO_PUBLIC_SUPABASE_URL 與 EXPO_PUBLIC_SUPABASE_ANON_KEY，或設 EXPO_PUBLIC_DEMO_MODE=1 改用 Demo 模式，然後重新啟動 npm run start。',
    thousands,
  },
  tabs: {
    home: '主頁',
    log: '紀錄',
    radar: '雷達',
    social: '好友',
    me: '我的',
  },

  // S01 登入／註冊
  auth: {
    logo: '圍觀跑操場',
    subtitle: '拍照記錄、讓角色陪你一起動',
    spriteHi: '拍一張就好，剩下交給我～',
    modeSignIn: '登入',
    modeSignUp: '註冊',
    modeLabel: '登入或註冊',
    nickname: '暱稱',
    nicknamePlaceholder: '朋友會看到的名字',
    email: 'Email',
    emailPlaceholder: 'you@example.com',
    password: '密碼',
    passwordPlaceholder: '至少 6 個字',
    submitSignIn: '登入',
    submitSignUp: '建立帳號',
    demoSignIn: '用示範帳號進入',
    errors: {
      nicknameRequired: '幫自己取個暱稱吧（1–20 字）',
      emailInvalid: 'Email 格式好像不太對',
      passwordShort: '密碼至少要 6 個字',
      emailTaken: '這個 Email 已經註冊過囉，直接登入看看？',
      wrongCredentials: 'Email 或密碼不太對，再確認一下',
      needsConfirm: '註冊成功！請先到信箱完成確認再登入',
      network: '連不上伺服器，檢查一下網路再試一次',
    },
  },

  // 補建 profile（註冊時沒建成功、或舊帳號）
  profileSetup: {
    title: '先認識一下你',
    subtitle: '暱稱是朋友看到的名字；ID 用來讓朋友搜尋你',
    handle: 'ID',
    handleHint: '小寫英文、數字、底線，3–20 字',
    handleTaken: '這個 ID 有人用了，換一個試試',
    handleInvalid: 'ID 只能用小寫英文、數字、底線，3–20 字',
    submit: '下一步',
  },

  // S02 漸變開場
  intro: {
    title: '拖拖看，讓角色醒過來',
    left: '沒精神',
    right: '有活力',
    sliderLabel: '拖曳看看角色的變化',
    hint: '把滑桿拉到右邊 →',
    ready: 'Are you ready?',
    readyHint: '往右滑開始',
    unlockLabel: '往右滑開始設定',
    avatarLabel: (p: number) => `角色從沒精神變成有活力，目前 ${Math.round(p * 100)}%`,
  },

  // S03 身高體重
  body: {
    title: '先來量一下',
    subtitle: '只有你自己看得到，用來算出適合你的節奏',
    height: '身高',
    weight: '體重',
    cm: (v: number) => `${v} cm`,
    kg: (v: number) => `${fmt1(v)} kg`,
    tapToType: '點數字可以直接輸入',
    heightSliderLabel: '身高',
    weightSliderLabel: '體重',
    editHeight: '輸入身高（cm）',
    editWeight: '輸入體重（kg）',
    outOfRange: (min: number, max: number) => `請輸入 ${min}–${max} 之間的數字`,
    more: '讓建議更準（選填）',
    sex: '生理性別',
    sexOptions: { male: '男', female: '女', unspecified: '不透露' },
    birthYear: '出生年',
    birthYearPlaceholder: '例如 2005',
    birthYearInvalid: '出生年看起來怪怪的',
    activity: '平常活動量',
    activityOptions: { sedentary: '久坐', light: '輕度', moderate: '中度', active: '高度' },
    start: 'START',
    appleLabel: (h: number, w: number) => `身高 ${h} 公分，體重 ${fmt1(w)} 公斤`,
  },

  // S04 BMI 結果
  result: {
    calculating: '計算中…',
    title: '你的身體數據',
    privateNote: '只有你看得到',
    bmi: 'BMI',
    category: {
      underweight: '過輕',
      healthy: '健康體位',
      overweight: '過重',
      obese1: '輕度肥胖',
      obese2: '中度肥胖',
      obese3: '重度肥胖',
    } satisfies Record<BmiCategory, string>,
    categorySource: '依衛福部國健署成人標準',
    healthyRange: '健康體重範圍',
    rangeValue: (min: number, max: number) => `${fmt1(min)}–${fmt1(max)} kg`,
    ideal: '理想體重',
    kg: (v: number) => `${fmt1(v)} kg`,
    modeTitle: '選擇你的模式',
    mode: {
      lose: '減重模式',
      maintain: '維持模式',
      energy: '能量模式',
    } satisfies Record<GoalMode, string>,
    modeDesc: {
      lose: '慢慢來：吃超過時角色會圓一點，用喜歡的方式還回來就好',
      maintain: '維持現在的好狀態，吃得開心也動得開心',
      energy: '先把能量補好，一樣能玩（只算運動，不算欠債）',
    } satisfies Record<GoalMode, string>,
    suggested: '建議',
    target: '第一階段目標',
    targetMinus: '目標減 0.5 公斤',
    targetPlus: '目標加 0.5 公斤',
    targetFloor: (min: number) => `目標不會低於 ${fmt1(min)} kg（BMI 18.5）`,
    energyReasonAge: '未滿 18 歲先用能量模式，好好長大最重要',
    energyReasonBmi: '先把能量補好，之後一樣可以挑戰任務',
    next: '來看看你的角色',
  },

  // S05 角色誕生
  avatar: {
    title: '角色誕生！',
    spriteHello: '我是你的還債小精靈，以後罩你！',
    parts: {
      face: '臉型',
      eyes: '眼睛',
      brows: '眉毛',
      mouth: '嘴巴',
      hair: '髮型',
      hairColor: '髮色',
      acc: '頭飾',
    },
    optionLabel: (part: string, i: number) => `${part} ${i}`,
    none: '無',
    accLocked: '完成成就可以解鎖更多頭飾',
    random: '隨機',
    randomLabel: '隨機產生外觀',
    finish: 'Finish',
    selected: '已選',
    a11y: (puff: number, complexion: string) => `你的角色，膨脹 ${puff} 級，氣色${complexion}`,
    complexion: { glow: '很好', normal: '普通', tired: '有點累' },
  },

  // S06 權限說明
  permissions: {
    title: '需要一些小幫忙',
    subtitle: '每一項都可以拒絕，拒絕了一樣能玩',
    items: {
      camera: { title: '相機', desc: '拍下每一餐，3 秒完成記錄' },
      photos: { title: '照片', desc: '忘了拍？從相簿補上' },
      motion: { title: '動作與健身', desc: '用手機計步器算還債進度' },
      notifications: { title: '通知', desc: '任務快到期時提醒你（不會洗版）' },
      location: { title: '位置', desc: '第一次打開雷達時才會問你' },
    },
    healthNote: '目前使用手機計步器；Apple 健康／Health Connect 之後再加',
    allow: '好',
    later: '之後再說',
    requesting: '請求權限中…',
  },

  home: {
    placeholder: '主頁（M2 製作）：角色、小精靈、任務卡、拍照鈕',
    level: (lv: number) => `Lv.${lv}`,
    exp: 'EXP',
    health: '健康值',
    debt: (points: number) => `目前欠 ${points} 點`,
  },
  log: {
    placeholder: '紀錄週曆（M3 製作）',
  },
  radar: {
    placeholder: '地圖雷達（M5 製作）',
  },
  social: {
    placeholder: '動態牆、排行、動友（M4 製作）',
    segments: { feed: '動態', ranking: '排行', buddies: '動友' },
    segmentsLabel: '好友頁分類',
  },
  me: {
    placeholder: '我的（M4 製作）',
    signOut: '登出',
    resetDemo: '重置 Demo 資料',
    modeDemo: '目前是 Demo 模式（資料只存在這支手機）',
    modeSupabase: '目前連線到 Supabase',
  },
  sprite: {
    label: '還債小精靈',
  },
  a11y: {
    progress: (label: string, percent: number) => `${label}，${percent}%`,
  },
} as const;

export const t = zhTW;
