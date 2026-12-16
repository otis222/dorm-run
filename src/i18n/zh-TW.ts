/**
 * 介面文字（繁體中文）。畫面不可寫死字串，一律從這裡取。
 * 禁用詞：醜、肥豬、胖子、罪、懲罰、警告、失敗（docs/04 §6）。
 * 國健署分級名稱（過輕、過重、肥胖…）只能出現在 S04 與 S21 的身體資料（只有本人看得到）。
 */
import type { BmiCategory, GoalMode } from '@/domain/rules';
import type { EventInputError } from '@/domain/events';
import type { EventSport, PresenceStatus } from '@/domain/types';
import type { EventErrorCode } from '@/data/repos/errors';
import type { LayerLevel, Missing, PyramidTone, TopLayer } from '@/domain/pyramid';
import type { WeatherKind } from '@/domain/walk';
import type { Ago } from '@/lib/time';

const fmt1 = (n: number) => n.toFixed(1);
const thousands = (n: number) => n.toLocaleString('en-US');

const WEATHER_KIND: Record<WeatherKind, string> = {
  clear: '晴天',
  cloudy: '多雲',
  fog: '有霧',
  drizzle: '毛毛雨',
  rain: '在下雨',
  snow: '在下雪',
  storm: '雷雨',
};

/** 走路開始時的一句天氣提醒（不說教、不提熱量） */
function weatherTip(temp: number, kind: WeatherKind): string {
  if (kind === 'rain' || kind === 'storm' || kind === 'snow') {
    return '外面天氣不太好，也可以改走室內走廊或做跟練';
  }
  if (temp >= 33) return '太熱了，小心中暑：可以改走室內走廊或做跟練，出門記得帶水';
  if (temp >= 30) return '有點熱，記得帶水、走陰涼的地方';
  if (temp <= 12) return '有點冷，穿件外套再出門';
  return '天氣不錯，慢慢走就好';
}

const MISSING_FOOD: Record<Missing, string> = { grain: '主食', protein: '蛋白質', veg: '蔬果' };

const richWord = (oily: boolean, sweet: boolean) =>
  oily && sweet ? '偏油又偏甜' : sweet ? '偏甜' : '偏油';

/** 金字塔下方小精靈的一句話：只給「加法」或替換，不叫人少吃、不提熱量抵銷 */
function pyramidTip(
  tone: PyramidTone,
  top: Pick<TopLayer, 'oily' | 'sweet'>,
  missing: readonly Missing[],
): string {
  switch (tone) {
    case 'balanced':
      return '主食、蛋白質、蔬果都有，這餐顏色很漂亮 🥦';
    case 'energy':
      return '有好好吃飯就很棒！每一層都吃到會更有力氣 💪';
    case 'light':
      return '點心和飲料不用湊滿三層，正餐再一起補就好～';
    case 'partial':
      return missing.length > 0
        ? `再加一點${missing.map((m) => MISSING_FOOD[m]).join('、')}，金字塔就完整了～`
        : '三種都有了！份量再多一點，吃飽才有力氣～';
    case 'rich': {
      const open = top.oily ? '油亮亮的一餐！' : '甜甜的一餐！';
      const next = missing.includes('veg')
        ? '下一餐加份青菜'
        : top.oily
          ? '有吃到蔬果很加分，下一餐試試滷的或烤的'
          : '有吃到蔬果很加分，下一杯試試微糖或無糖';
      return `${open}${next}就好～`;
    }
  }
}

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
    ready: 'Are you ready?',
    readyHint: '往右滑，讓角色醒過來',
    unlockLabel: '往右滑：角色從沒精神變成有活力，滑到底開始設定',
    avatarLabel: '預設角色，會跟著下方滑塊從沒精神變成有活力',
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
    pick: '選一隻你的公仔',
    pickHint: '之後在「我的」也可以換',
    pickLabel: '角色選擇',
    /** 12 隻的名字（id 見 src/domain/avatar.ts 的 CHARACTERS） */
    names: {
      '01_apple': '蘋果',
      '02_strawberry': '草莓',
      '03_pineapple': '鳳梨',
      '04_peach': '水蜜桃',
      '05_orange': '柳橙',
      '06_grape': '葡萄',
      '07_watermelon': '西瓜',
      '08_lemon': '檸檬',
      '09_dragonfruit': '火龍果',
      '10_blueberry': '藍莓',
      '11_kiwi': '奇異果',
      '12_cherry': '櫻桃',
    } as Record<string, string>,
    random: '隨機',
    randomLabel: '隨機換一隻',
    finish: 'Finish',
    change: '換角色',
    save: '就決定是你了',
    a11y: (puff: number, complexion: string) => `你的角色，膨脹 ${puff} 級，氣色${complexion}`,
    /** 接在 a11y 後面：腳下的食物小山 */
    hillA11y: (layers: number) => `，站在 ${layers} 層食物小山上`,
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
    level: (lv: number) => `Lv.${lv}`,
    levelLabel: (lv: number) => `等級 ${lv}`,
    exp: 'EXP',
    expValue: (into: number, needed: number) => `${into} / ${needed}`,
    health: '健康值',
    inbox: '收件匣',
    debt: (points: number) => `目前欠 ${points} 點`,
    debtCapsule: (points: number, left: string) => `還債點 ${points}・剩 ${left}`,
    debtChoose: (points: number) => `還債點 ${points}・選個方式還`,
    debtA11y: (points: number) => `目前欠 ${points} 點，點一下去還債`,
    light: '今天很輕盈 ✨',
    today: '今天',
    stepsCard: (steps: string, goal: string) => `${steps} / ${goal} 步`,
    stepsTitle: '走到 6,000 步',
    stepsDone: '今天走超過 6,000 步了！',
    stepsAndroid: '按「開始走路」時計步',
    tipTitle: '健康小建議',
    moveTitle: '動一動',
    moveDesc: '5 個動作的居家跟練',
    taskLeft: (left: string) => `剩 ${left}`,
    camera: '拍照記錄',
    album: '補拍',
    albumA11y: '從相簿補拍一餐',
    avatarA11y: '你的角色，點一下互動',
    tips: [
      '下一餐多一份青菜，小精靈會很驕傲 🥦',
      '手搖飲改微糖，一樣好喝～',
      '吃飽後散步 10 分鐘，消化剛剛好',
      '今天記得多喝水 💧',
      '早點睡也算還債的一種（偷偷說）',
    ],
  },

  // 小精靈台詞（依狀態輪播；docs/04 §6：不評論身材、不說教、給台階下）
  spriteLines: {
    light: ['今天也有乖乖拍照 📸', '有吃飯就是贏！', '記得喝水喔～', '這餐很可以，角色都在發光～'],
    debtNoTask: [
      '要不要選個方式還？我陪你～',
      '肚子圓圓，走兩步剛剛好～',
      '不想動也沒關係，04:00 會自動打折',
    ],
    debtTask: ['還差一點點就還清了～', '下樓買個飲料（無糖的）剛好～', '慢慢來，進度都會留著'],
    tap: ['有人在圍觀你喔 👀', '嘿嘿，被你發現了', '今天的你很可以 ✨', '戳我幹嘛啦～'],
  },

  // S11 選擇還債任務
  repay: {
    title: '要怎麼還？',
    owe: (points: number) => `目前欠 ${points} 點`,
    pick: '可以多選，進度會累積',
    optionTitle: {
      steps: (n: string) => `走路 ${n} 步`,
      home_workout: (n: string) => `居家跟練 ${n} 組`,
      meal_swap: (n: string) => `下一餐加青菜 ${n} 次`,
      stairs: (n: string) => `爬樓梯 ${n} 層`,
    },
    optionDesc: {
      steps: '從現在開始累積，手機計步',
      home_workout: '一組 5 個動作，照自己的速度做，有低衝擊版',
      meal_swap: '加一份青菜或改無糖飲，最多還 2 點',
      stairs: '每 5 層還 1 點，宿舍樓梯就可以',
    },
    pairWithWalk: '可以搭配走路一起還',
    worth: (points: number) => `可還 ${points} 點`,
    more: '更多方式',
    deadline: '期限',
    deadlineHours: (h: number) => `${h} 小時`,
    friend: '找朋友一起（雙人 ×1.5）',
    friendHint: '選一位好友：兩人都完成，各自還款 ×1.5',
    friendPicked: (name: string) => `和${name}一起`,
    friendBound: (task: string) => `邀請會綁在「${task}」，對方接受後也會有一份`,
    friendNoDuo: '飲食替代不能一起；選走路、跟練或爬樓梯就能揪朋友',
    friendChange: '換人',
    friendRemove: '不揪了',
    friendSheet: '揪誰一起？',
    friendNone: '還沒有好友，先去加好友吧',
    friendAdd: '去加好友',
    friendPick: (name: string) => `選${name}`,
    accept: '接收任務',
    later: '先不要',
    laterHint: '不想動也沒關係，債每天 04:00 會自動減半',
    noDebt: '現在沒有欠債，今天很輕盈 ✨',
    backHome: '回主頁',
    pickOne: '先選一種方式喔',
  },

  // S12 任務進行中
  task: {
    left: (left: string) => `剩 ${left}`,
    repaid: (done: number, total: number) => `已還 ${done} / ${total} 點`,
    progressSteps: (done: string, goal: string) => `${done} / ${goal} 步`,
    progressSets: (done: number, goal: number) => `${done} / ${goal} 組`,
    progressFloors: (done: number, goal: number) => `${done} / ${goal} 層`,
    progressSwaps: (done: number, goal: number) => `${done} / ${goal} 次`,
    /** 進度環中間：上面的小字、大數字下面的「／目標」 */
    ringDone: { steps: '已走', home_workout: '已做', stairs: '已爬', meal_swap: '已換' },
    ringGoal: {
      steps: (goal: string) => `/ ${goal} 步`,
      home_workout: (goal: string) => `/ ${goal} 組`,
      stairs: (goal: string) => `/ ${goal} 層`,
      meal_swap: (goal: string) => `/ ${goal} 次`,
    },
    distanceLabel: '距離（估計）',
    distanceValue: (km: string) => `${km} 公里`,
    startWalk: '開始走路',
    walkAuto: '手機會自動記錄從接任務開始的步數；按「開始走路」可以看時間、公里和路線',
    walkUnavailable: '這支手機讀不到計步器，可以改用其他方式還',
    stepsEstimate: (km: string) => `約走了 ${km} 公里（估計）`,
    startWorkout: '開始跟練',
    plusFloor: '+1 樓',
    plusFloorA11y: '爬了一層樓',
    swapConfirm: '我這餐有加青菜／無糖',
    swapHint: '之後拍照記錄時有青菜或無糖飲料，也會自動算進來',
    postpone: '延後 12 小時',
    postponed: '已經延後過了',
    partial: '先還這些',
    partialConfirm: (points: number) => `依目前進度還 ${points} 點並結束任務？`,
    partialNone: '還沒有進度，要結束這個任務嗎？（不會扣任何東西）',
    partner: (name: string) => `和${name}一起・兩人都完成各自 ×1.5`,
    partnerHint: '想揪朋友？下次在「要怎麼還」選「找朋友一起」',
    /** 已接的任務還能邀朋友（走路／跟練／樓梯、還沒有人一起） */
    partnerInviteHint: '揪一位朋友一起做，兩人都完成各自 ×1.5',
    inviteFriend: '邀請朋友',
    proof: '上傳證明（選填）',
    proofShort: '上傳證明',
    proofHint: '選填，拍一張走路或運動的照片',
    invited: (name: string) => `已邀請${name}，等對方接受（之後兩人都完成各自 ×1.5）`,
    doneDuo: '雙人加成 ×1.5',
    doneDuoLater: (name: string) => `等${name}也完成，會補上雙人加成`,
    complete: '完成！還債',
    expired: '任務睡著了…沒關係，債明天會自動打折',
    notFound: '找不到這個任務，可能已經結束了',
    doneTitle: '嘶～～消風成功！',
    doneCleared: '全部還清',
    donePartial: '先還一點也很棒！剩下的明天會自動打折～',
    doneExp: (exp: number) => `+${exp} EXP`,
    doneRepaid: (points: number) => `還了 ${points} 點`,
    levelUp: (lv: number) => `升級！Lv.${lv}`,
    /** 完成任務的獎勵禮物盒 */
    rewardTitle: '任務完成！有你的禮物',
    rewardOpened: '獎勵到手！',
    rewardTap: '點一下打開',
    rewardOpenA11y: '打開獎勵禮物',
    rewardDouble: '雙倍獎勵 ×1.5',
    rewardWith: (name: string) => `跟${name}一起完成`,
    rewardToNext: (lv: number, exp: number) => `離 Lv.${lv} 還差 ${exp} EXP`,
    rewardLevelUp: (lv: number) => `升上 Lv.${lv}！`,
    rewardCollect: '收下',
    backHome: '回主頁',
    confirm: '確定',
    errors: {
      no_debt: '現在沒有欠債喔',
      bad_kinds: '這個方式現在不能選，換一個試試',
      bad_deadline: '期限只能選 3、6、12、24 小時',
      too_many_tasks: '進行中的任務有點多，先完成一個吧',
      not_active: '這個任務已經結束了',
      already_postponed: '已經延後過一次了',
      not_done: '還沒達標喔，可以先按「先還這些」',
      bad_partner: '這位朋友現在不能一起，換一位試試',
      invite_gone: '這個邀請已經失效了（任務結束或已經有人一起）',
      already_paired: '這個任務已經有人一起了',
      invite_limit: '這個任務的邀請先等等回覆（同時最多 3 位；婉拒過的朋友就不再邀這個任務）',
      exercise_full: '你今天的跟練／爬樓梯已經做滿了，這次先不一起，明天再約',
      event_not_found: '找不到這個活動，可能被取消了',
      event_closed: '這個活動已經結束或取消了',
      event_not_started: '活動開始後 24 小時內才能上傳團體照',
      not_member: '要先加入活動才能上傳團體照',
      photo_done: '這個活動已經有人上傳團體照了',
    },
  },

  // 居家跟練播放器
  workout: {
    title: '居家跟練',
    next: (name: string) => `下一個：${name}`,
    getReady: '準備好，馬上開始',
    getReadyShort: '預備',
    readyA11y: (n: number) => `${n} 秒後開始`,
    work: '動起來！做完按「下一個」',
    doneNext: '做完了，下一個',
    finishSet: '做完這組',
    lowImpact: '低衝擊版',
    skip: '跳過這個動作',
    quit: '先離開',
    finished: '完成一組！好棒',
    notCounted: '這次大多跳過了，先不算一組；想動的時候再來',
    setOf: (n: number, total: number) => `第 ${n} 個動作，共 ${total} 個`,
    moves: {
      march: '原地踏步',
      jack_low: '低衝擊開合跳',
      squat: '深蹲',
      lunge: '弓箭步',
      plank: '前臂棒式',
      climber: '慢速登山者',
      leg_raise: '仰臥抬腿',
      stretch: '伸展',
    },
  },

  // S12 走路任務的「開始走路」：3-2-1 → 計時＋公里 → 路線
  walk: {
    title: '走路中',
    pausedTitle: '暫停中',
    getReady: '準備出發',
    countdownCaption: '預備',
    countdownA11y: (n: number) => `${n} 秒後開始`,
    go: '出發！',
    quit: '先離開',
    time: '時間',
    distance: '距離',
    steps: '步數',
    kmValue: (km: string) => `${km} 公里`,
    pause: '暫停',
    resume: '繼續',
    finish: '結束',
    gpsWaiting: '正在找 GPS…到戶外會比較快',
    gpsDenied: '沒開定位：只記時間和步數，不畫路線',
    gpsUnavailable: '這支手機拿不到定位：只記時間和步數',
    weatherKind: WEATHER_KIND,
    weatherLine: (temp: number, kind: WeatherKind) => `${temp}°C・${WEATHER_KIND[kind]}`,
    weatherTip: weatherTip,
    weatherSpeech: (temp: number, kind: WeatherKind) =>
      `現在 ${temp} 度，${WEATHER_KIND[kind]}。${weatherTip(temp, kind)}`,
    kmSpeech: (km: number, minutes: number) => `已經走了 ${km} 公里，用了 ${minutes} 分鐘`,
    summaryTitle: '走完了！',
    summaryLine: '走得很棒！步數會算進任務',
    routeA11y: (km: string) => `這次走的路線圖，共 ${km} 公里`,
    liveMapA11y: (km: string) => `地圖：目前位置和走過的路線，已走 ${km} 公里`,
    noRoute: '這次沒有記到路線（沒開定位，或一直在室內）',
    routePrivacy:
      '路線只顯示在這個畫面，不會存起來、也不會上傳。查天氣只用約 10 公里的大概位置，不帶帳號',
  },

  // S08 拍照（M3 製作）
  // S08 拍照
  camera: {
    title: '拍照記錄',
    close: '關閉相機',
    flash: (on: boolean) => (on ? '閃光燈：開' : '閃光燈：關'),
    shutter: '拍照',
    album: '從相簿選',
    albumFailed: '相簿沒有打開，再按一次「從相簿選」試試',
    frameHint: '把整份餐點放進框框裡',
    retake: '重拍',
    use: '用這張',
    slotLabel: '這是哪一餐？',
    dayLabel: '哪一天吃的？',
    today: '今天',
    yesterday: '昨天',
    permissionTitle: '拍照需要相機權限',
    permissionBody: '沒開也沒關係：可以從相簿選，或手動輸入吃了什麼。',
    permissionAllow: '開啟相機',
    permissionSettings: '去設定開啟',
    manual: '手動輸入',
    saving: '照片處理中…',
    notReady: '相機準備中…',
    demoTitle: 'Demo：用示範餐點',
    demoHint: '點一個樣本，當作剛拍好的照片',
    back: '先回去',
  },
  /** Demo 假 AI 的樣本（src/data/repos/demo/mealSamples.ts） */
  mealSamples: {
    bento: '排骨便當',
    mcd: '麥當勞套餐',
    boba: '全糖珍奶',
    chicken: '雞排',
    buffet: '自助餐',
    salad: '雞胸沙拉',
    not_food: '（測試）不是食物',
  } as Record<string, string>,
  slots: {
    breakfast: '早餐',
    lunch: '午餐',
    snack: '點心',
    dinner: '晚餐',
    late_night: '宵夜',
  },

  // S09 分析結果（數字一律標「估計」）
  meal: {
    title: '這餐吃了什麼',
    estimate: '估計',
    totalKcal: (kcal: number) => `約 ${thousands(kcal)} 大卡`,
    kcal: (kcal: number) => `約 ${thousands(kcal)} 大卡`,
    macros: { protein: '蛋白質', fat: '脂肪', carbs: '碳水' },
    grams: (g: number) => `${Math.round(g)} 克`,
    gramUnit: '克',
    itemsTitle: '品項',
    itemsEstimate: '以下熱量皆為一般份量估計值',
    addItem: '＋ 新增品項',
    editHint: '點品項可以改名稱、份量、換食物或刪除',
    suggestionTitle: '小建議',
    impactTitle: '常吃的話',
    toReaction: '看小精靈怎麼說',
    analyzing: '小精靈正在看你吃了什麼…',
    analyzingHint: '一般 10 秒內就好',
    queuedRetry: '現在重試',
    manualTitle: '手動輸入',
    retryAnalyze: '再分析一次',
    notFound: '找不到這一餐',
    edited: '已修改',
    manualBadge: '手動輸入',
    slotTitle: '餐別',
    itemSheetTitle: '修改品項',
    itemName: '名稱',
    portion: '份量',
    scale: (scale: number) => `×${scale}`,
    deleteItem: '刪除這項',
    replaceItem: '換成其他食物',
    replaceTitle: '換成哪一個食物？',
    saveItem: '完成',
    pickFood: '選一個常見的食物',
    searchFood: '搜尋（例：便當、珍奶）',
    noFood: '找不到，換個關鍵字試試',
    recomputing: '重新計算中…',
    lastItem: '至少要留一項；認錯的話可以按上方「換成其他食物」',
    a11yItem: (name: string, kcal: number) => `${name}，約 ${kcal} 大卡（估計），點兩下修改`,
    // F04：還沒有結果時，講清楚原因＋重試＋手動登記
    uploading: '照片上傳中…',
    issue: {
      upload: {
        title: '照片還沒傳上去',
        body: '可能是網路不穩。照片先留在手機裡，連上網路會自動再傳；不想等的話，可以先手動選吃了什麼。',
      },
      connection: {
        title: '暫時連不上伺服器',
        body: '已經先記在手機裡，連上網路會自動再試；不想等的話，可以先手動選吃了什麼。',
      },
      daily_limit: {
        title: '今天分析太多張了',
        body: '明天再請小精靈看；這餐先手動選吃了什麼就好～',
      },
      ai_failed: {
        title: '辨識服務暫時出了點問題',
        body: '不是照片的問題。可以再試一次，或手動選吃了什麼。',
      },
      no_result: {
        title: '這張我看不太出來 🤔',
        body: '可能不是食物、或光線太暗。可以再試一次，或手動選一下吃了什麼～',
      },
    },
    dropPhoto: '不附照片，直接手動登記',
    manualNow: '不想等，先手動選',
    manualPendingTitle: '已經記在手機裡',
    manualPendingBody: '連上網路後會自動同步；還可以加品項或刪掉選錯的。',
    removeItem: (name: string) => `刪除 ${name}`,
    moreTitle: '營養素與小建議',
    /** 食物金字塔（S09，2026-12-12 回饋）：提醒用橘色與中性字，不用警告、過標 */
    pyramid: {
      title: '這餐的金字塔',
      top: '油脂與糖',
      topHint: '炸物、甜食',
      protein: '蛋白質',
      proteinHint: '豆魚蛋肉',
      base: '主食蔬果',
      baseHint: '澱粉｜纖維',
      topLittle: '有一些',
      topNone: '這餐幾乎沒有',
      richLayer: richWord,
      level: { ok: '有吃到', some: '有一點', none: '還沒吃到' } as Record<LayerLevel, string>,
      baseStatus: (grain: LayerLevel, veg: boolean) =>
        grain === 'some'
          ? '主食有一點'
          : grain === 'ok'
            ? veg
              ? '兩邊都有'
              : '還缺蔬果'
            : veg
              ? '還缺主食'
              : '還沒吃到',
      badge: (tone: PyramidTone, oily: boolean, sweet: boolean) =>
        tone === 'balanced'
          ? '三層都有吃到'
          : tone === 'rich'
            ? `這餐${richWord(oily, sweet)}`
            : tone === 'partial'
              ? '可以再加一點'
              : tone === 'light'
                ? '點心時間'
                : '補充能量',
      tipTitle: {
        balanced: '均衡的一餐！',
        rich: '下一餐補回來就好',
        partial: '再加一點更完整',
        light: '輕鬆吃就好',
        energy: '好好吃飯最重要',
      } as Record<PyramidTone, string>,
      tipBody: pyramidTip,
      toRepay: '看看怎麼還（自己選）',
      a11yLayer: (name: string, food: string, status: string) =>
        food ? `${name}：${food}，${status}` : `${name}：${status}`,
    },
  },
  foodCategories: {
    staple: '主食',
    bento: '便當',
    breakfast: '早餐',
    protein: '蛋白質',
    veggie: '蔬果',
    snack: '點心炸物',
    drink: '飲料',
  },

  // S10 小精靈反應（不說教、不換算運動量）
  reaction: {
    lines: {
      proud: '有吃到蔬果，角色在發光 ✨',
      ok: '這餐剛剛好～繼續保持！',
      oily: '有點油油的～要不要一起散步消化一下？',
      sugary: '甜甜的很開心吧！下次試試微糖？',
      late: '宵夜時間～吃完早點睡，明天一起動一動',
      energy: '有好好吃飯就很棒！記得補充能量喔 💪',
      full: '吃得飽飽的！找個時間動一動就還得完～',
    } as Record<string, string>,
    todayIntake: (eaten: number, budget: number) =>
      `今日估計約 ${thousands(eaten)}／建議 ${thousands(budget)} 大卡`,
    overALittle: '超過一點點，動一動就還得完',
    debtSticker: (n: number) => `+${n} 還債點`,
    noDebt: '這餐不用還債 ✨',
    balanced: '三層都有吃到',
    exp: (n: number) => `+${n} EXP`,
    tapToContinue: '點任意處繼續',
    energyNote: '能量模式：好好吃飯最重要',
    a11yContinue: '繼續',
  },

  // 本機通知（小精靈口吻，溫和）
  notify: {
    channel: '任務提醒',
    soonTitle: '還債小精靈',
    soonBody: (title: string) => `「${title}」還有 1 小時，走兩步剛剛好～`,
    dueTitle: '還債小精靈',
    dueBody: '任務時間到囉，沒完成也沒關係，債明天會自動打折',
  },
  // S15 紀錄（台北日曆日；週摘要不放體重）
  log: {
    title: '紀錄',
    monthLabel: (year: number, month: number) => `${year} 年 ${month} 月`,
    weekdays: ['日', '一', '二', '三', '四', '五', '六'],
    prevWeek: '上一週',
    nextWeek: '下一週',
    emptyToday: '今天還沒拍，吃飯前先喀嚓一下～',
    emptyPast: '這天沒有記錄',
    emptyFuture: '這天還沒到喔',
    reshoot: '補拍',
    /** F02：這天已經有餐點時，清單下方的「再記一餐」 */
    addMeal: '再記一餐',
    addMealPast: '補拍這天的一餐',
    /** 前天以前：沒有拍攝時間的照片只能記在今天或昨天，按鈕不寫「這天」 */
    addMealOlder: '補拍一餐',
    summaryTitle: '這週',
    summary: { days: '記錄天數', debt: '還債點', steps: '平均步數' },
    daysValue: (n: number) => `${n} 天`,
    debtValue: (n: number) => `${n} 點`,
    stepsValue: (n: number | null) => (n == null ? '—' : `${thousands(n)} 步`),
    mealKcal: (kcal: number | null) => (kcal == null ? '' : `約 ${thousands(kcal)} 大卡（估計）`),
    status: { analyzing: '分析中', failed: '待手動輸入', queued: '待上傳' },
    a11yDay: (label: string, selected: boolean) => (selected ? `${label}，已選取` : label),
    a11yMeal: (slot: string, time: string, detail: string) =>
      `${slot} ${time}，${detail}，點兩下查看`,
  },
  // S18／S19 動友與揪團
  events: {
    sports: {
      badminton: '羽球',
      basketball: '籃球',
      jogging: '慢跑',
      walking: '散步',
      gym: '健身房',
      yoga: '瑜伽',
      other: '其他',
    } as Record<EventSport, string>,
    tabsLabel: '動友分類',
    tabs: { friends: '好友', strangers: '陌生人' },
    mine: '我參加的活動',
    friendsEvents: '好友揪的團',
    friendsTitle: '好友動態',
    strangersHint: '陌生人只看得到公開活動，看不到任何人的位置',
    safety: '只約公共場所；覺得怪怪的就檢舉或封鎖',
    emptyMine: '還沒參加活動，看看大家在揪什麼',
    emptyFriends: '好友還沒揪團，自己開一團吧',
    emptyStrangers: '現在沒有公開活動',
    emptyBuddies: '還沒有好友，先去加好友吧',
    create: '揪團',
    createA11y: '建立揪團活動',
    weekdays: ['日', '一', '二', '三', '四', '五', '六'],
    when: (m: number, d: number, w: string, hh: number, mm: number) =>
      `${m}/${d}（${w}）${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
    count: (n: number, cap: number) => `${n}/${cap} 人`,
    full: '額滿',
    hostBy: (name: string) => `${name}揪的`,
    phase: { upcoming: '', started: '進行中', past: '已結束' },
    cancelled: '已取消',
    done: '已上傳團體照',
    joined: '已加入',
    visibility: { friends: '好友', public: '公開' },
    join: '加入',
    leave: '退出',
    cancel: '取消活動',
    cancelConfirm: '確定要取消這個活動嗎？參加的人會看到「已取消」。',
    keep: '先不要',
    invite: '邀請',
    inviteA11y: (name: string, debt: boolean) => (debt ? `揪${name}一起還債` : `開一團找${name}`),
    statusNone: '不在雷達上',
    members: (n: number) => `參加的人（${n}）`,
    moreMembers: (n: number) => `還有 ${n} 位`,
    note: '備註',
    report: '檢舉這個活動',
    reportTitle: '檢舉活動',
    reportReasons: ['不是公共場所', '內容不當', '騷擾或詐騙', '其他'],
    reportSend: '送出檢舉',
    reportDone: '收到了，我們會看一下。也可以封鎖主辦人，之後互相看不到。',
    blockHost: (name: string) => `封鎖${name}`,
    photo: '上傳團體照',
    photoSample: '用示範照片',
    photoHint: '活動開始後 24 小時內，參加的人都能各拿 +25 EXP（每個活動一次）',
    photoDone: (exp: number) => `團體照上傳好了！參加的人各 +${exp} EXP`,
    errors: {
      full: '人數已經滿了',
      closed: '活動已經開始超過 1 小時，或已經取消',
      not_found: '找不到這個活動，可能被取消了',
    } as Record<EventErrorCode, string>,
    // 建立
    newTitle: '揪團',
    sportLabel: '項目',
    titleLabel: '活動名稱（選填）',
    dayLabel: '哪一天',
    today: '今天',
    tomorrow: '明天',
    day: (m: number, d: number, w: string) => `${m}/${d}（${w}）`,
    timeLabel: '幾點開始',
    earlier: '提早 30 分鐘',
    later: '延後 30 分鐘',
    placeLabel: '地點（公共場所）',
    placeHint: '只約公共場所，例如學校操場、運動中心',
    placeSuggest: '常用地點',
    capacityLabel: '人數上限（含你）',
    capacityValue: (n: number) => `${n} 人`,
    fewer: '少一人',
    more: '多一人',
    visibilityLabel: '誰看得到',
    publicHint: '公開活動陌生人也看得到（只有活動資訊，沒有任何人的位置）',
    noteLabel: '備註（選填）',
    noteHint: '最多 200 字，例如要帶什麼',
    submit: '發起揪團',
    submitting: '建立中…',
    inputErrors: {
      bad_sport: '選一個項目',
      no_place: '寫一下在哪裡（公共場所）',
      place_too_long: '地點最多 60 字',
      title_too_long: '名稱最多 40 字',
      note_too_long: '備註最多 200 字',
      bad_capacity: '人數要在 2–30 人之間',
      too_soon: '至少要 15 分鐘後開始',
      too_far: '只能揪 14 天內的活動',
    } as Record<EventInputError, string>,
    a11yCard: (title: string, when: string, place: string, count: string) =>
      `${title}，${when}，${place}，${count}`,
  },
  // S13 證明拍攝
  proof: {
    title: '還債證明（選填）',
    modesLabel: '證明方式',
    modes: { video: '5 秒影片', photo: '照片', duo: '雙人合照' },
    duoNeedsPartner: '和朋友一起的任務才能拍雙人合照',
    guide: '把臉對準框框，之後頭貼會蓋住臉',
    flip: '切換前後鏡頭',
    close: '關閉證明拍攝',
    shoot: '拍照',
    record: '開始錄影（最長 5 秒）',
    stop: '停止錄影',
    recording: (s: number) => `錄影中・${s} 秒`,
    noAudio: '不會錄聲音',
    permissionTitle: '拍證明需要相機權限',
    permissionBody: '證明是選填的，不拍也可以完成任務。',
    sample: '用示範照片',
    reviewTitle: '確認證明',
    stickerHint: '拖曳頭貼蓋住臉；先點一下頭貼，可以放大縮小',
    bigger: '頭貼放大',
    smaller: '頭貼縮小',
    captionLabel: '說點什麼（選填）',
    captionHint: '最多 140 字',
    visibilityLabel: '誰看得到',
    privacy: '原始照片／影片只有看得到這則動態的人能讀取；頭貼不會燒進影片，播放時才疊上去。',
    upload: '上傳證明',
    uploading: '上傳中…',
    retake: '重拍',
    done: '證明上傳好了！好友會在動態牆看到',
    backToTask: '回任務',
    failed: '上傳沒有成功，再試一次',
    a11yFrame: '證明預覽，角色頭貼蓋在臉上',
    a11ySticker: (n: number) => `第 ${n} 個頭貼，拖曳移動`,
    play: '播放影片',
    pause: '暫停影片',
  },
  // S20 雷達
  radar: {
    title: '雷達',
    shareLabel: '分享我的位置（60 分鐘）',
    shareDesc: '只有好友看得到・模糊到約 300 公尺・60 分鐘後自動關閉',
    sharingLeft: (min: number) => `分享中・還剩 ${min} 分鐘`,
    notSharing: '沒有分享：好友看不到你在哪裡',
    statusLabel: '我現在',
    status: { idle: '開著雷達', want_move: '想動', moving: '運動中' } as Record<
      PresenceStatus,
      string
    >,
    friendsOnRadar: (n: number) => (n === 0 ? '還沒有好友在雷達上' : `${n} 位好友在雷達上`),
    empty: '現在沒有好友在分享位置，找朋友一起打開雷達吧',
    permissionTitle: '雷達要知道你大概在哪裡',
    permissionBody: '只在打開雷達時使用、不會在背景定位；分享時會先模糊到約 300 公尺。',
    permissionAllow: '開啟定位',
    permissionLater: '先看看好友',
    permissionDenied: '沒有定位權限也能看好友，但不能分享自己的位置',
    permissionSettings: '到設定開啟定位',
    locating: '正在找你的位置…',
    shareFailed: '分享沒有成功，等一下再試一次',
    ring: (m: number) => (m >= 1000 ? `${m / 1000} 公里` : `${m} 公尺`),
    level: (n: number) => `Lv.${n}`,
    steps: (k: number) => (k <= 0 ? '今天不到 1 千步' : `今天約 ${k} 千步`),
    distance: (m: number) =>
      m < 300
        ? '就在附近（300 公尺內）'
        : m < 1000
          ? `距離約 ${Math.round(m / 100) * 100} 公尺`
          : `距離約 ${(m / 1000).toFixed(1)} 公里`,
    updated: (ago: string) => `${ago}更新`,
    invite: '揪他一起動',
    noDebt: '你現在沒有要還的債，可以開一團約他一起動',
    newEvent: '開一團約他',
    a11yFriend: (name: string, status: string) => `${name}，${status}，點兩下看詳情`,
    a11yMe: '我的位置',
    a11yStrip: '雷達上的好友',
  },
  social: {
    segments: { feed: '動態', ranking: '排行', buddies: '動友' },
    segmentsLabel: '好友頁分類',
    addFriend: '加好友',
  },

  // S09 分享到動態
  share: {
    title: '分享到動態',
    label: '分享範圍',
    choices: { none: '不分享', private: '私人', close_friends: '摯友', friends: '好友' },
    explain: {
      none: '不會出現在動態牆',
      private: '只有你自己看得到，留個紀錄',
      close_friends: '只有你設成 ☆ 摯友的人看得到',
      friends: '所有好友都看得到',
    },
    // F03：選「摯友」但還沒把任何人設成 ☆
    noCloseFriends:
      '你還沒把任何好友設成 ☆ 摯友，這則目前只有你看得到。到「好友 → 加好友」按 ☆，或改選「好友」。',
    captionLabel: '說點什麼（選填）',
    captionHint: '只分享照片和這段話；熱量、還債點不會出現在動態',
    failed: '分享沒成功，可以再試一次，或先選「不分享」繼續',
  },

  // S16 動態牆
  feed: {
    empty: '還沒有動態。加幾個朋友，互相圍觀吧！',
    emptyHasFriends: '好友們還沒發動態，拍一餐分享看看？',
    // F03：抓動態失敗時不要顯示成「還沒有動態」
    loadFailed: '動態沒載入成功，可能是網路不穩',
    addFriends: '加好友',
    loadingMore: '載入更多…',
    end: '都看完了',
    photo: (name: string) => `${name}的照片`,
    proofVideo: (name: string) => `${name}的 5 秒證明影片，點一下播放`,
    badge: { repaying: '還債中', repaid: '還清了', level_up: '升級了' },
    /** 好友「還債中」貼文上的邀請：有債 → S11 先選好他；沒債 → S19 開一團（同 S18 動友） */
    invite: '邀請',
    inviteA11y: (name: string, debt: boolean) => (debt ? `揪${name}一起還債` : `開一團找${name}`),
    /** 自己「還債中」貼文上的邀請：找朋友加進我正在做的任務 */
    inviteMineA11y: '邀請朋友一起做我的還債任務',
    visibility: { private: '私人', close_friends: '摯友', friends: '好友' },
    a11yPost: (name: string, when: string) => `${name}，${when}`,
  },
  // F3 圍觀＋加油：動態牆上方的「好友正在動」列、圍觀頁、任務主人看到的觀眾
  watch: {
    rowTitle: '好友正在動',
    rowA11y: (name: string, kind: string, pct: number) =>
      `${name}正在${kind}，完成 ${pct}%，點一下去圍觀`,
    kindShort: { steps: '走路', home_workout: '跟練', stairs: '爬樓梯', meal_swap: '換餐' },
    percent: (n: number) => `${n}%`,
    joinMe: '我也動',
    joinMeA11y: '我也去還債，打開「要怎麼還」',
    title: (name: string) => `圍觀${name}`,
    doing: {
      steps: (name: string) => `${name}正在走路`,
      home_workout: (name: string) => `${name}正在跟練`,
      stairs: (name: string) => `${name}正在爬樓梯`,
      meal_swap: (name: string) => `${name}正在換餐`,
    },
    done: '完成',
    left: (s: string) => `剩 ${s}`,
    watchers: (n: number) => (n <= 1 ? '現在只有你在看' : `${n} 位好友在看`),
    ringA11y: (name: string, kind: string, pct: number) => `${name}的${kind}任務完成 ${pct}%`,
    cheerTitle: '送個加油',
    cheersLeft: (n: number) => (n > 0 ? `還可以送 ${n} 次` : '加油都送出去了，對方會看到的！'),
    cheer: { fire: '加油', clap: '拍手', muscle: '衝啊' },
    emoji: { fire: '🔥', clap: '👏', muscle: '💪' },
    cheerA11y: (label: string, left: number) => `送出「${label}」，還可以送 ${left} 次`,
    sent: (emoji: string) => `已送出 ${emoji}`,
    note: '加油不會改變對方的點數，只是讓他知道有人陪他動～',
    seenNote: '對方會看到你來圍觀，也看得到你送的加油',
    gone: '這個任務已經結束，或對方沒有公開了',
    back: '回動態',
    errors: {
      not_watchable: '這個任務已經結束，或對方沒有公開了',
      cheer_limit: '同一個任務最多送 3 次加油喔',
    },
    // 任務主人（S12）
    audience: (n: number) => `${n} 位好友在圍觀`,
    audienceNone: '現在沒有人在看',
    audienceA11y: (names: string) => `正在圍觀的好友：${names}`,
    received: (n: number) => `收到 ${n} 個加油`,
    toast: (name: string, label: string, emoji: string) => `${name}送你「${label}」${emoji}`,
  },
  // S14 升級（簡易版：沒有 Lottie）
  levelUp: {
    title: (lv: number) => `Lv.${lv}！`,
    line: '升級了！你的努力小精靈都有看到～',
    weekTitle: '這週的你',
    weekRepaid: (n: number) => `還了 ${n} 點`,
    weekSteps: (n: string) => `走了 ${n} 步`,
    share: (scope: string) => `分享到動態（${scope}）`,
    shared: '分享好了！好友會來幫你加油',
    caption: (lv: number) => `升到 Lv.${lv} 了！`,
    ok: '好',
    a11y: (lv: number) => `升級到等級 ${lv}`,
  },

  // S17 排行榜
  board: {
    kinds: { repay: '還債王', steps: '步數', puff: '膨脹榜' },
    label: '排行榜種類',
    note: {
      repay: '本週還了幾點；每週一 00:00 重新開始',
      steps: '本週走了幾步；每週一 00:00 重新開始',
      puff: '自願參加的互坑榜：只列有加入、也公開膨脹狀態的人',
    },
    score: {
      repay: (n: number) => `${n} 點`,
      steps: (n: string) => `${n} 步`,
      puff: (lv: number) => `膨脹 ${lv} 級`,
    },
    me: '我',
    myRank: (rank: number, score: string) => `我的名次：第 ${rank} 名・${score}`,
    notJoined: '你還沒加入膨脹榜（在「我的」可以加入）',
    alone: '加幾個好友，就能一起排名！',
    addFriends: '加好友',
    a11y: (rank: number, name: string, score: string) => `第 ${rank} 名，${name}，${score}`,
  },

  // S23 收件匣
  inbox: {
    title: '收件匣',
    invitesTitle: '一起動的邀請',
    inviteLine: (task: string, left: string) => `揪你一起：${task}・剩 ${left}`,
    inviteGone: '這個邀請已經失效了（任務結束或已經有人一起）',
    accept: '一起動',
    decline: '下次吧',
    remove: '移除',
    accepted: (name: string) => `一起了！和${name}都完成，各自還款 ×1.5`,
    activityTitle: '最近的互動',
    reacted: (name: string, label: string) => `${name} 對你的動態按了「${label}」`,
    commented: (name: string, body: string) => `${name} 留言：${body}`,
    empty: '目前沒有新消息，去動態牆逛逛吧',
    openTask: '去看任務',
  },

  // S16 反應與留言
  reactions: {
    label: { like: '讚', lol: '笑', fire: '加油', watching: '圍觀', sus: '質疑' },
    emoji: { like: '👍', lol: '😂', fire: '🔥', watching: '👀', sus: '🤨' },
    a11y: (label: string, n: number, mine: boolean) =>
      `${label}，${n} 人${mine ? '，你按過了，再點一次收回' : ''}`,
    comments: (n: number) => (n > 0 ? `留言 ${n}` : '留言'),
  },
  comments: {
    title: '留言',
    empty: '還沒有留言，第一個幫他加油吧！',
    label: '留個言',
    hint: '最多 200 字；不評論身材、不說教，加油就好',
    /** 預設留言：點一下填進輸入框，可再改；照 docs/04 §6 只給鼓勵，不評論身材、不說教 */
    quickLabel: '快速留言',
    quick: [
      '加油！你可以的 💪',
      '看起來好好吃 😋',
      '有記錄就是贏 👍',
      '下次揪我一起！',
      '走，一起去散步 🚶',
      '圍觀中 👀',
    ],
    send: '送出',
    delete: (name: string) => `刪除${name}的留言`,
    failed: '留言沒送出，再試一次',
  },
  time: {
    ago: (a: Ago): string => {
      switch (a.unit) {
        case 'now':
          return '剛剛';
        case 'minutes':
          return `${a.n} 分鐘前`;
        case 'hours':
          return `${a.n} 小時前`;
        case 'yesterday':
          return '昨天';
        case 'date':
          return `${a.month}/${a.day}`;
      }
    },
  },

  // S22 加好友
  friends: {
    title: '加好友',
    myId: '我的 ID',
    myIdHint: '請朋友掃描 QR Code 或輸入你的 ID 就能加你',
    myQr: '我的 QR Code',
    qrA11y: (handle: string) => `我的好友 QR Code，ID ${handle}`,
    scanButton: '掃描加好友',
    scanMobileOnly: '掃描 QR Code 需要在手機上使用',
    scanTitle: '掃描好友 QR Code',
    scanClose: '關閉掃描',
    scanHint: '對準朋友的「我的 QR Code」',
    scanInvalid: '這張不是圍觀跑操場的好友 QR Code',
    scanAgain: '再掃一次',
    useIdInstead: '改用 ID 搜尋',
    scanPermissionTitle: '掃描 QR Code 需要相機權限',
    scanPermissionBody: '沒開也沒關係：可以改用 ID 搜尋加好友。',
    searchLabel: '輸入朋友的 ID',
    searchHint: '要輸入完整的 ID，例如 xiao_xing',
    search: '搜尋',
    searching: '找找看…',
    notFound: '找不到這個 ID，確認一下拼字？',
    add: '加好友',
    accept: '接受',
    ignore: '忽略',
    isFriend: '已經是好友',
    isSent: '已送出',
    waiting: '等對方接受',
    becameFriends: (name: string) => `你和${name}成為好友了！`,
    requestSent: (name: string) => `已送出邀請，等${name}接受`,
    requestsTitle: '想加你好友',
    sentTitle: '已送出的邀請',
    listTitle: (n: number) => `好友（${n}）`,
    empty: '還沒有好友。輸入朋友的 ID，一起互相圍觀吧！',
    closeBadge: '摯友',
    closeOn: (name: string) => `把${name}設為摯友`,
    closeOff: (name: string) => `取消${name}的摯友`,
    closeHint:
      '☆ 摯友看得到你設成「摯友」的動態；一般好友只看得到「好友」範圍的動態。你看不看得到對方的摯友動態，要看對方有沒有把你設成 ☆。',
    closeSet: (name: string) => `${name}是你的摯友了，看得到你設成「摯友」的動態`,
    closeUnset: (name: string) => `已取消${name}的摯友，之後只看得到你「好友」範圍的動態`,
    closeFailed: (name: string) => `${name}的摯友設定沒有更新成功，☆ 已還原，等一下再試一次`,
    more: (name: string) => `${name}的更多選項`,
    remove: '移除好友',
    block: '封鎖',
    removeConfirm: (name: string) => `要把${name}從好友移除嗎？`,
    blockConfirm: (name: string) =>
      `封鎖${name}？之後你們互相看不到動態，也不能再互加好友（可以在「我的」解除）。`,
    confirm: '確定',
    level: (lv: number) => `Lv.${lv}`,
    person: (name: string, handle: string, lv: number) => `${name}，ID ${handle}，等級 ${lv}`,
    errors: {
      user_not_found: '找不到這個 ID，確認一下拼字？',
      self: '這是你自己的 ID 喔',
      unavailable: '目前沒辦法加這位使用者',
      no_request: '這個邀請已經不在了',
      roast_off: '對方沒有開放質疑喔',
      too_large: '檔案超過 5 MB，重拍一次短一點的吧',
    },
  },
  me: {
    week: (points: number, steps: string) => `本週還了 ${points} 點・走了 ${steps} 步`,
    exp: (into: number, needed: number) => `${into} / ${needed}`,
    bodyTitle: '身體資料',
    bodyEmpty: '還沒有身體資料，完成開場的身高體重就會出現在這裡',
    weightNow: (kg: string) => `目前 ${kg} 公斤`,
    height: (cm: number) => `身高 ${cm} 公分`,
    bmi: (v: string) => `BMI ${v}`,
    modeNow: (mode: string) => `目前：${mode}`,
    updateWeight: '更新體重',
    weightLabel: '今天的體重（公斤）',
    weightRange: (min: number, max: number) => `請輸入 ${min}–${max} 公斤`,
    save: '儲存',
    saved: '更新好了！只有你看得到',
    // G3／F06：小目標與建議（只有本人看得到；數字一律用 rules.ts 算）
    goalTitle: '我的小目標',
    goalStage: (kg: number) => `第一階段目標 ${fmt1(kg)} kg`,
    goalReached: '已經到第一階段目標了。想繼續可以設下一階段目標，或改成維持模式',
    goalMaintain: (min: number, max: number) => `維持在健康範圍 ${fmt1(min)}–${fmt1(max)} kg`,
    goalMaintainTip: '三餐規律、每天動一動，好習慣比數字重要',
    goalEnergy: '先把能量補好，這個模式不設體重目標',
    budget: (kcal: number) => `每日建議熱量 約 ${thousands(kcal)} 大卡`,
    budgetNote: '估計值：依身高、體重、年齡和活動量計算',
    editBody: '編輯身體資料',
    heightLabel: '身高（公分）',
    heightRange: (min: number, max: number) => `請輸入 ${min}–${max} 公分`,
    modeLabel: '模式',
    energyOnly: '目前只能用能量模式',
    targetFloorBlocked: (min: number) => `目標不能低於 ${fmt1(min)} kg（BMI 18.5），已經是最低了`,
    targetCeilingBlocked: '目標不會高於目前體重',
    evolveTitle: '體型進化！',
    evolveLine: '身體跟著你的習慣一起變好了，照自己的步調繼續就好',
    evolveA11y: '你的角色換成新的體型了',
    evolveDone: '好',
    weighReminder: '每週提醒我量體重',
    weighReminderDesc: '每週日早上 9 點提醒一次，只有你看得到',
    weighPermissionOff: '通知權限沒開：到手機的「設定 → 通知」打開後才會提醒',
    weighUnsupported: '這台裝置排不了通知',
    weighChannel: '量體重提醒',
    weighNotifyTitle: '該量體重囉～',
    weighNotifyBody: '量完記在「我的」，只有你看得到',
    privacyTitle: '社交與隱私',
    roastLabel: '吐槽強度',
    roast: ['不給吐槽', '溫和', '放飛'] as const,
    roastDesc: [
      '好友不能對你按 🤨 質疑',
      '好友可以按 🤨 質疑',
      '好友可以按 🤨 質疑（吐槽貼圖之後開放）',
    ] as const,
    sharePuff: '讓好友看見膨脹與還債進度',
    sharePuffDesc:
      '關掉後，好友看不到你的膨脹程度、「還債中」徽章，也看不到你正在做的還債任務進度、不能來圍觀或送加油',
    joinPuff: '加入膨脹榜',
    joinPuffDesc: '自願參加的互坑榜；同時開著「讓好友看見膨脹與還債進度」才會上榜',
    defaultShare: '動態預設可見範圍',
    friendsButton: '好友與加好友',
    blockedTitle: '封鎖名單',
    blockedEmpty: '沒有封鎖任何人',
    unblock: '解除封鎖',
    locationSoon: '位置分享在雷達（M5）開放',
    source: '健康資料來源：手機計步器',
    sourceDemo: '健康資料來源：Demo 假步數（Demo 工具可以改用手機計步器）',
    helpTitle: '吃東西讓你有壓力時',
    helpLines: [
      '衛福部安心專線 1925（依舊愛我）：24 小時、免付費',
      '學校諮商中心：可以預約和輔導老師聊聊',
    ] as const,
    helpNote: '不用一個人扛，想聊的時候隨時都可以',
    signOut: '登出',
    resetDemo: '重置 Demo 資料',
    modeDemo: '目前是 Demo 模式（資料只存在這支手機）',
    modeSupabase: '目前連線到 Supabase',
    devTitle: 'Demo 工具',
    devAddDebt: '製造 4 點債',
    devSteps: '＋1,000 步',
    devTimeScale: '倒數加速（1 分鐘＝1 小時）',
    devRealPedometer: '用手機真的計步器',
    devMealSample: (label: string) => `拍照時假 AI 回傳：${label}`,
    devTheme: (mode: 'auto' | 'day' | 'night') =>
      `背景：${{ auto: '依時間', day: '強制晨光', night: '強制宵夜' }[mode]}`,
    devInvite: '模擬好友揪我一起',
    devInviteSent: '小星星揪你一起走路，去主頁鈴鐺看看',
  },
  sprite: {
    label: '還債小精靈',
  },
  a11y: {
    progress: (label: string, percent: number) => `${label}，${percent}%`,
  },
} as const;

export const t = zhTW;
