/**
 * Demo 模式種子資料。M0 只有使用者本人與 3 位好友的公開資料；
 * 動態、活動、餐點樣本在 M3–M5 補上（docs/02 §6）。
 * 好友只存公開欄位：頭像、暱稱、等級（不存身高體重）。
 */
import { startTimeAt } from '@/domain/events';
import {
  DEFAULT_AVATAR,
  type EventSport,
  type EventStatus,
  type EventVisibility,
  type PostBadge,
  type PostKind,
  type PostMedia,
  type Profile,
  type ProofOverlay,
  type ReactionKind,
  type Visibility,
} from '@/domain/types';

export const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';
export const DEMO_EMAIL = 'demo@dorm-run.local';

const created = '2026-11-26T00:00:00.000Z';

export const DEMO_FRIENDS: Profile[] = [
  {
    id: '00000000-0000-4000-8000-000000000002',
    handle: 'xiao_xing',
    displayName: '小星星',
    avatar: { ...DEFAULT_AVATAR, character: '05_orange' },
    level: 4,
    exp: 120,
    roastLevel: 1,
    sharePuff: true,
    joinPuffBoard: false,
    createdAt: created,
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    handle: 'a_cheng',
    displayName: '阿誠',
    avatar: { ...DEFAULT_AVATAR, character: '07_watermelon' },
    level: 2,
    exp: 40,
    roastLevel: 2,
    sharePuff: true,
    joinPuffBoard: true,
    createdAt: created,
  },
  {
    id: '00000000-0000-4000-8000-000000000004',
    handle: 'mimi_run',
    displayName: '咪咪',
    avatar: { ...DEFAULT_AVATAR, character: '02_strawberry' },
    level: 6,
    exp: 300,
    roastLevel: 0,
    sharePuff: false,
    joinPuffBoard: false,
    createdAt: created,
  },
];

/**
 * 還不是好友的示範使用者：布丁（已經送邀請給你，測「接受／忽略」）、
 * 小凱（輸入 kai_walks 找得到，測「加好友」；Demo 裡幾秒後會自動接受）。
 */
export const DEMO_OTHERS: Profile[] = [
  {
    id: '00000000-0000-4000-8000-000000000005',
    handle: 'pudding_tw',
    displayName: '布丁',
    avatar: { ...DEFAULT_AVATAR, character: '04_peach' },
    level: 3,
    exp: 80,
    roastLevel: 1,
    sharePuff: true,
    joinPuffBoard: true,
    createdAt: created,
  },
  {
    id: '00000000-0000-4000-8000-000000000006',
    handle: 'kai_walks',
    displayName: '小凱',
    avatar: { ...DEFAULT_AVATAR, character: '10_blueberry' },
    level: 5,
    exp: 210,
    roastLevel: 1,
    sharePuff: true,
    joinPuffBoard: false,
    createdAt: created,
  },
];

/** 陌生人（不是好友、也沒送邀請）：只會在「動友 → 陌生人」的公開活動裡出現 */
export const DEMO_STRANGERS: Profile[] = [
  {
    id: '00000000-0000-4000-8000-000000000007',
    handle: 'morning_run_club',
    displayName: '晨跑社',
    avatar: { ...DEFAULT_AVATAR, character: '03_pineapple' },
    level: 8,
    exp: 640,
    roastLevel: 0,
    sharePuff: false,
    joinPuffBoard: false,
    createdAt: created,
  },
];

/**
 * F03：哪些示範好友「在他們自己的手機上」把你設成 ☆ 摯友（模擬對方那一邊的設定，固定不變）。
 * 跟正式版 RLS 一樣：看得到某人的「摯友」動態，要看「他有沒有把你設成摯友」，
 * 不是看你有沒有把他設成 ☆（你的 ☆ 只決定誰看得到「你的」摯友動態）。
 * 小星星把你設成摯友 → 看得到她的摯友動態；阿誠、咪咪沒有 → 你把他們設成 ☆ 也看不到。
 */
export const DEMO_CLOSE_TO_ME: ReadonlySet<string> = new Set(
  [DEMO_FRIENDS[0]?.id].filter((id): id is string => !!id),
);

/** Demo 裡所有「別人」（好友＋還不是好友的＋陌生人） */
export const DEMO_PEOPLE: Profile[] = [...DEMO_FRIENDS, ...DEMO_OTHERS, ...DEMO_STRANGERS];

export const TAKEN_HANDLES = new Set(DEMO_PEOPLE.map((f) => f.handle));

/** Demo 送出的好友邀請／一起動邀請：這麼久之後對方「自動接受」（模擬朋友在另一支手機按接受） */
export const DEMO_AUTO_ACCEPT_MS = 4000;

/** 一起動：夥伴在一起之後這麼久「完整完成」他那一份（模擬；之後你完成就有 ×1.5） */
export const DEMO_PARTNER_FINISH_MS = 30_000;

/**
 * 示範動態（S16）：好友吃了什麼、還債中／還清了。時間相對於「建立 Demo 資料的當下」。
 * 文案只講行為與心情，不評論身材、不寫「吃了要跑多少」。
 * 咪咪關掉「讓好友看見膨脹與還債進度」→ 她的貼文不會有徽章（跟伺服器 post_badge 一樣）。
 */
const SEED_POSTS: {
  id: string;
  author: number | 'pudding' | 'kai';
  minutesAgo: number;
  caption: string;
  sample: string | null;
  badge: PostBadge | null;
  visibility: Visibility;
}[] = [
  {
    id: 'demo-post-1',
    author: 0,
    minutesAgo: 35,
    caption: '下課直衝手搖店🧋 這次點半糖',
    sample: 'boba',
    badge: 'repaying',
    visibility: 'friends',
  },
  {
    id: 'demo-post-2',
    author: 1,
    minutesAgo: 95,
    caption: '宵夜雞排，室友分一半',
    sample: 'chicken',
    badge: 'repaying',
    visibility: 'friends',
  },
  {
    id: 'demo-post-3',
    author: 2,
    minutesAgo: 180,
    caption: '自助餐夾了三樣青菜🥬',
    sample: 'buffet',
    badge: 'repaid',
    visibility: 'friends',
  },
  {
    id: 'demo-post-4',
    author: 'pudding',
    minutesAgo: 60 * 5,
    caption: '第一次用這個 App，請多指教～',
    sample: 'salad',
    badge: null,
    visibility: 'friends',
  },
  {
    id: 'demo-post-5',
    author: 0,
    minutesAgo: 60 * 20,
    caption: '昨天的還清了！明天也一起走操場嗎',
    sample: 'salad',
    badge: 'repaid',
    visibility: 'close_friends',
  },
  {
    id: 'demo-post-6',
    author: 1,
    minutesAgo: 60 * 26,
    caption: '麥當勞配無糖綠茶',
    sample: 'mcd',
    badge: 'repaid',
    visibility: 'friends',
  },
  {
    id: 'demo-post-7',
    author: 'kai',
    minutesAgo: 60 * 30,
    caption: '下午三點操場見🏃',
    sample: null,
    badge: null,
    visibility: 'friends',
  },
  {
    id: 'demo-post-8',
    author: 2,
    minutesAgo: 60 * 44,
    caption: '今天的便當很有家的味道',
    sample: 'bento',
    badge: null,
    visibility: 'friends',
  },
];

export type DemoPostSeed = {
  id: string;
  authorId: string;
  kind: PostKind;
  visibility: Visibility;
  caption: string | null;
  media: PostMedia | null;
  mealId: string | null;
  /** 好友貼文的徽章（種子資料）；我的貼文依任務狀態算 */
  badge: PostBadge | null;
  createdAt: string;
  /** M5 S13 證明：綁的任務、遮臉貼紙 */
  taskId?: string | null;
  overlay?: ProofOverlay | null;
};

export const initialDemoPosts = (nowMs: number = Date.now()): DemoPostSeed[] =>
  SEED_POSTS.map((p) => ({
    id: p.id,
    authorId:
      p.author === 'pudding'
        ? (DEMO_OTHERS[0]?.id ?? '')
        : p.author === 'kai'
          ? (DEMO_OTHERS[1]?.id ?? '')
          : (DEMO_FRIENDS[p.author]?.id ?? ''),
    kind: 'meal',
    visibility: p.visibility,
    caption: p.caption,
    media: p.sample ? { bucket: 'meal-photos', path: `sample:${p.sample}`, type: 'image' } : null,
    mealId: null,
    badge: p.badge,
    createdAt: new Date(nowMs - p.minutesAgo * 60_000).toISOString(),
  }));

export type DemoReaction = {
  postId: string;
  userId: string;
  kind: ReactionKind;
  createdAt: string;
};
export type DemoComment = {
  id: string;
  postId: string;
  userId: string;
  body: string | null;
  sticker: string | null;
  createdAt: string;
};

const friendId = (i: number) => DEMO_FRIENDS[i]?.id ?? '';

/** 示範動態上，好友之間的反應與留言（讓計數看起來有人在圍觀） */
export const initialDemoReactions = (nowMs: number = Date.now()): DemoReaction[] => {
  const at = (minutesAgo: number) => new Date(nowMs - minutesAgo * 60_000).toISOString();
  return [
    { postId: 'demo-post-1', userId: friendId(1), kind: 'fire', createdAt: at(30) },
    { postId: 'demo-post-1', userId: friendId(2), kind: 'like', createdAt: at(28) },
    { postId: 'demo-post-2', userId: friendId(0), kind: 'lol', createdAt: at(80) },
    { postId: 'demo-post-3', userId: friendId(0), kind: 'like', createdAt: at(170) },
    { postId: 'demo-post-3', userId: friendId(1), kind: 'fire', createdAt: at(160) },
    { postId: 'demo-post-5', userId: friendId(2), kind: 'fire', createdAt: at(60 * 19) },
  ];
};

export const initialDemoComments = (nowMs: number = Date.now()): DemoComment[] => [
  {
    id: 'demo-comment-1',
    postId: 'demo-post-1',
    userId: friendId(1),
    body: '半糖進步了👍',
    sticker: null,
    createdAt: new Date(nowMs - 29 * 60_000).toISOString(),
  },
];

/**
 * 我發的動態：好友過幾秒會來圍觀、加油、留言（模擬另一支手機；PRD §9 Demo 腳本 2:30）。
 * 只有看得到那則動態的好友會回應（摯友範圍＝我設成 ☆ 的人）。
 */
export const DEMO_FRIEND_RESPONSES: readonly (
  | { afterMs: number; friend: number; kind: ReactionKind }
  | { afterMs: number; friend: number; comment: string }
)[] = [
  { afterMs: 5_000, friend: 0, kind: 'watching' },
  { afterMs: 10_000, friend: 1, kind: 'fire' },
  { afterMs: 15_000, friend: 1, comment: '加油！晚點一起走操場？' },
];

/**
 * 示範好友的本週排行分數（Demo 沒有他們的流水帳）：還債點、步數、膨脹榜分數（只含膨脹度 × 100，不含債點數）。
 * 膨脹榜只列「自願加入＋公開膨脹狀態」的人（阿誠、布丁），其他人是 null。
 */
export const DEMO_BOARD_SCORES: Record<
  string,
  { repay: number; steps: number; puff: number | null }
> = {
  [DEMO_FRIENDS[0]?.id ?? 'f0']: { repay: 9, steps: 38_200, puff: null },
  [DEMO_FRIENDS[1]?.id ?? 'f1']: { repay: 6, steps: 21_500, puff: 200 },
  [DEMO_FRIENDS[2]?.id ?? 'f2']: { repay: 12, steps: 45_800, puff: null },
  [DEMO_OTHERS[0]?.id ?? 'o0']: { repay: 3, steps: 15_200, puff: 100 },
  [DEMO_OTHERS[1]?.id ?? 'o1']: { repay: 4, steps: 52_300, puff: null },
};

/** 一開始的好友關係：3 位好友（小星星是摯友）、布丁送來一個邀請 */
/**
 * 示範好友在雷達上的位置（模擬另一支手機）：相對我分享的位置（沒分享時是大同大學）的偏移（度）。
 * 咪咪、布丁沒有分享；小凱要先變成好友才看得到。
 */
export const DEMO_PRESENCE: readonly {
  userId: string;
  dLat: number;
  dLng: number;
  status: 'idle' | 'want_move' | 'moving';
  todaySteps: number;
  /** 幾分鐘前更新 */
  agoMin: number;
}[] = [
  {
    userId: DEMO_FRIENDS[0]?.id ?? 'f0',
    dLat: 0.004,
    dLng: -0.003,
    status: 'want_move',
    todaySteps: 6_400,
    agoMin: 3,
  },
  {
    userId: DEMO_FRIENDS[1]?.id ?? 'f1',
    dLat: -0.006,
    dLng: 0.005,
    status: 'moving',
    todaySteps: 9_100,
    agoMin: 8,
  },
  {
    userId: DEMO_OTHERS[1]?.id ?? 'o1',
    dLat: 0.012,
    dLng: 0.009,
    status: 'idle',
    todaySteps: 3_200,
    agoMin: 15,
  },
];

/**
 * 示範活動（時間相對於建立 Demo 資料的當下）：好友的籃球（好友可見）、晨跑社與布丁的公開活動、
 * 已經額滿的羽球、還有「1 小時前開始、我也有參加」的飯後散步（可以直接試上傳團體照）。
 * extraMembers＝看不到是誰的其他參加者（模擬陌生人）。
 */
/** 對齊到整點或半點（示範活動的時間看起來比較真） */
const halfHour = (ms: number, round: (n: number) => number): string =>
  new Date(round(ms / 1_800_000) * 1_800_000).toISOString();

export const initialDemoEvents = (nowMs: number = Date.now()): DemoEventSeed[] => [
  {
    id: 'demo-event-1',
    hostId: DEMO_FRIENDS[1]?.id ?? '',
    sport: 'basketball',
    title: '3 對 3 鬥牛',
    startsAt: startTimeAt(nowMs, 1, 19 * 60),
    placeName: '大同大學體育館',
    capacity: 6,
    visibility: 'friends',
    note: '自備水壺，打完一起吃飯',
    status: 'open',
    memberIds: [DEMO_FRIENDS[1]?.id ?? '', DEMO_FRIENDS[0]?.id ?? ''],
    extraMembers: 0,
  },
  {
    id: 'demo-event-2',
    hostId: DEMO_STRANGERS[0]?.id ?? '',
    sport: 'jogging',
    title: '河濱晨跑 5K',
    startsAt: startTimeAt(nowMs, 2, 6 * 60 + 30),
    placeName: '大佳河濱公園',
    capacity: 8,
    visibility: 'public',
    note: '配速每公里 7 分，新手友善',
    status: 'open',
    memberIds: [DEMO_STRANGERS[0]?.id ?? ''],
    extraMembers: 4,
  },
  {
    id: 'demo-event-3',
    hostId: DEMO_OTHERS[0]?.id ?? '',
    sport: 'yoga',
    title: '睡前伸展',
    startsAt: halfHour(nowMs + 3 * 3_600_000, Math.ceil),
    placeName: '中山運動中心',
    capacity: 10,
    visibility: 'public',
    note: null,
    status: 'open',
    memberIds: [DEMO_OTHERS[0]?.id ?? ''],
    extraMembers: 2,
  },
  {
    id: 'demo-event-4',
    hostId: DEMO_FRIENDS[2]?.id ?? '',
    sport: 'badminton',
    title: '雙打缺一',
    startsAt: halfHour(nowMs + 5 * 3_600_000, Math.ceil),
    placeName: '大同大學體育館',
    capacity: 4,
    visibility: 'friends',
    note: null,
    status: 'open',
    memberIds: [DEMO_FRIENDS[2]?.id ?? '', DEMO_FRIENDS[0]?.id ?? '', DEMO_FRIENDS[1]?.id ?? ''],
    extraMembers: 1,
  },
  {
    id: 'demo-event-5',
    hostId: DEMO_FRIENDS[0]?.id ?? '',
    sport: 'walking',
    title: '飯後散步',
    startsAt: halfHour(nowMs - 3_600_000, Math.floor),
    placeName: '大同大學操場',
    capacity: 4,
    visibility: 'friends',
    note: null,
    status: 'open',
    memberIds: [DEMO_FRIENDS[0]?.id ?? '', DEMO_USER_ID],
    extraMembers: 0,
  },
];

export type DemoEventSeed = {
  id: string;
  hostId: string;
  sport: EventSport;
  title: string | null;
  startsAt: string;
  placeName: string;
  capacity: number;
  visibility: EventVisibility;
  note: string | null;
  status: EventStatus;
  memberIds: string[];
  extraMembers: number;
};

export const initialDemoSocial = () => ({
  friends: DEMO_FRIENDS.map((f, i) => ({ userId: f.id, isClose: i === 0, since: created })),
  requestsIn: [{ userId: DEMO_OTHERS[0]?.id ?? '', createdAt: '2026-11-28T12:00:00.000Z' }],
  requestsOut: [] as { userId: string; createdAt: string }[],
  blocked: [] as { userId: string; createdAt: string }[],
});

/**
 * F3 圍觀：示範好友正在做的還債任務（模擬另一支手機）。百分比從 App 開啟那刻起慢慢變多。
 * 咪咪關掉「讓好友看見膨脹與還債進度」→ 跟伺服器一樣不會出現在圍觀列。
 */
export const DEMO_WATCH: readonly {
  friend: number;
  kind: 'steps' | 'home_workout' | 'stairs';
  /** 一開始的完成百分比 */
  startPercent: number;
  /** 每分鐘增加幾 %（0＝不動） */
  perMinute: number;
  /** 最多到幾 %（模擬還在進行中） */
  cap: number;
  /** 剩幾小時 */
  hoursLeft: number;
  /** 除了我之外還有幾個人在看 */
  otherWatchers: number;
}[] = [
  {
    friend: 0,
    kind: 'steps',
    startPercent: 38,
    perMinute: 6,
    cap: 96,
    hoursLeft: 5,
    otherWatchers: 2,
  },
  {
    friend: 1,
    kind: 'home_workout',
    startPercent: 50,
    perMinute: 0,
    cap: 50,
    hoursLeft: 3,
    otherWatchers: 0,
  },
  {
    friend: 2,
    kind: 'stairs',
    startPercent: 60,
    perMinute: 4,
    cap: 90,
    hoursLeft: 2,
    otherWatchers: 1,
  },
];

/**
 * F3 加油：我接了會動的還債任務之後，示範好友什麼時候來看、送什麼加油（相對於接任務的時間）。
 * 我關掉「讓好友看見膨脹與還債進度」就不會有人來（跟伺服器一樣）。
 */
export const DEMO_AUDIENCE: readonly {
  afterMs: number;
  friend: number;
  type: 'watch' | 'cheer';
  cheer?: 'fire' | 'clap' | 'muscle';
}[] = [
  { afterMs: 6_000, friend: 0, type: 'watch' },
  { afterMs: 10_000, friend: 1, type: 'cheer', cheer: 'fire' },
  { afterMs: 20_000, friend: 0, type: 'cheer', cheer: 'clap' },
  { afterMs: 32_000, friend: 1, type: 'cheer', cheer: 'muscle' },
];
