/**
 * App 與 repos 共用的領域型別（camelCase）。DB 欄位對應見 supabase/migrations/0001_init.sql。
 * 純型別，不可 import React Native。
 */
import type {
  ActivityLevel,
  GoalMode,
  MealItem,
  MealSlot,
  MealTagOrSlot,
  SpriteReaction,
  Settlement,
  Sex,
  TaskKind,
  TaskProgress,
  TaskTarget,
} from './rules';

export type { ActivityLevel, GoalMode, Sex } from './rules';

export type UserId = string;

export type Session = {
  userId: UserId;
  email: string | null;
};

/**
 * profiles.avatar（v3：整隻斜側面公仔）：只存選了哪一隻（domain/avatar.ts 的 CHARACTERS）與台座。
 * 體型、膨脹、氣色不存（由身體資料與遊戲狀態決定）。v1／v2（拆件換裝）讀進來時由 normalizeAvatar 轉換。
 */
export type AvatarConfig = {
  v: 3;
  character: string;
  platform: string;
};

export type RoastLevel = 0 | 1 | 2;

export type Profile = {
  id: UserId;
  handle: string;
  displayName: string;
  /** null＝還沒捏臉（S05 未完成；DB 預設 '{}'） */
  avatar: AvatarConfig | null;
  /** 伺服器寫入 */
  level: number;
  /** 伺服器寫入 */
  exp: number;
  roastLevel: RoastLevel;
  sharePuff: boolean;
  joinPuffBoard: boolean;
  createdAt: string;
};

/** App 可以寫的 profile 欄位（level／exp 只能由伺服器寫） */
export type ProfileInput = Pick<Profile, 'handle' | 'displayName'> &
  Partial<Pick<Profile, 'avatar' | 'roastLevel' | 'sharePuff' | 'joinPuffBoard'>>;

/** 身體資料：只有本人讀得到（RLS） */
export type BodyProfile = {
  userId: UserId;
  heightCm: number;
  sex: Sex;
  birthYear: number | null;
  activityLevel: ActivityLevel;
  goalMode: GoalMode;
  targetWeightKg: number | null;
  updatedAt: string;
};

export type BodyInput = Omit<BodyProfile, 'userId' | 'updatedAt'>;

export type WeightLog = {
  id: string;
  weightKg: number;
  loggedAt: string;
};

/** 伺服器寫入；App 只讀 */
export type GameState = {
  debtPoints: number;
  puffLevel: 0 | 1 | 2 | 3;
  healthScore: number;
  streakDays: number;
  updatedAt: string;
};

/** 預設角色：蘋果（S02 開場也用它） */
export const DEFAULT_AVATAR: AvatarConfig = {
  v: 3,
  character: '01_apple',
  platform: 'platform_basic',
};

// ---------------------------------------------------------------------------
// M2：還債任務、每日步數
// ---------------------------------------------------------------------------
export type {
  DeadlineHours,
  Settlement,
  TaskKind,
  TaskOption,
  TaskProgress,
  TaskTarget,
} from './rules';

export type TaskStatus = 'offered' | 'accepted' | 'completed' | 'expired' | 'declined';

/** tasks 表（伺服器寫入；App 只送意圖） */
export type Task = {
  id: string;
  kind: TaskKind;
  title: string;
  target: TaskTarget;
  progress: TaskProgress;
  repayPoints: number;
  status: TaskStatus;
  sourceMealId: string | null;
  partnerId: string | null;
  acceptedAt: string | null;
  deadlineAt: string | null;
  postponed: boolean;
  completedAt: string | null;
};

/** 完成任務的結果（給完成動畫：消風＋EXP 跳字＋升級） */
export type TaskResult = {
  task: Task;
  settlement: Settlement;
  gameState: GameState;
  level: number;
  exp: number;
  leveledUp: boolean;
};

export type ActivitySource = 'healthkit' | 'healthconnect' | 'pedometer' | 'manual' | 'demo';

export type ActivityDay = {
  /** 台北日曆日 YYYY-MM-DD */
  day: string;
  steps: number;
  source: ActivitySource;
};

// ---------------------------------------------------------------------------
// M3：餐點（拍照 AI）
// ---------------------------------------------------------------------------
export type { MealAnalysis, MealItem, MealSlot, MealTagOrSlot, SpriteReaction } from './rules';

/** analyzing＝已建立、等分析｜ready＝AI 完成｜failed＝不是食物或 AI 失敗（可手動輸入）｜manual＝手動輸入 */
export type MealStatus = 'analyzing' | 'ready' | 'failed' | 'manual';

/** meals 表（只有本人讀得到；品項、熱量、債由伺服器寫入） */
export type Meal = {
  id: string;
  slot: MealSlot;
  eatenAt: string;
  /** Storage 路徑（meal-photos/{userId}/{id}.jpg）；Demo＝本機 uri 或 sample:<id> */
  photoPath: string | null;
  note: string | null;
  status: MealStatus;
  /** 店名（AI 認得出才有，如「麥當勞」） */
  brand: string | null;
  items: MealItem[];
  kcal: number | null;
  proteinG: number | null;
  fatG: number | null;
  carbsG: number | null;
  tags: MealTagOrSlot[];
  suggestion: string | null;
  impact: string | null;
  spriteReaction: SpriteReaction | null;
  /** 這一餐算進總債的還債點 */
  debtPoints: number;
  userEdited: boolean;
  createdAt: string;
};

/** 拍照後建立餐點（id 由 App 產生：離線重送不會重複） */
export type NewMeal = {
  id: string;
  slot: MealSlot;
  eatenAt: string;
  /** 壓縮後的本機照片（file:// 或 Demo 的 sample:<id>）；沒有照片＝手動輸入 */
  photoUri: string | null;
  note?: string | null;
};

/** analyze／recompute 的結果（給 S09、S10） */
export type MealResult = {
  meal: Meal;
  /** 總債變化（改品項時可能是負的） */
  debtDelta: number;
  gameState: GameState;
  /** 這次拿到的 EXP（meal_logged＋連續記錄） */
  expGained: number;
  level: number;
  leveledUp: boolean;
};

/** 顯示照片：遠端／本機網址，或打包進 App 的圖（Demo 樣本） */
export type PhotoSource = { uri: string } | number;

// ---------------------------------------------------------------------------
// M4：社交（好友、動態、反應、邀請、排行）
// ---------------------------------------------------------------------------

/**
 * 別人看得到的公開資料：頭像、暱稱、ID、等級、吐槽強度。
 * 不含身高體重；畫別人的角色一律用一般體型（真實體型會洩漏 BMI 分級）。
 */
export type PublicProfile = Pick<
  Profile,
  'id' | 'handle' | 'displayName' | 'avatar' | 'level' | 'roastLevel'
>;

/** 已成為好友（isClose＝我把他設為摯友：他看得到我「摯友」範圍的動態） */
export type Friend = PublicProfile & { isClose: boolean; since: string };

// ---- F3 圍觀＋加油（0011_cheers.sql） ----

/** 加油：🔥 fire、👏 clap、💪 muscle（只能選，不能自己打字） */
export type CheerKind = 'fire' | 'clap' | 'muscle';

/** 圍觀列與圍觀頁上的好友（一律畫一般體型） */
export type WatchPerson = Pick<PublicProfile, 'id' | 'handle' | 'displayName' | 'avatar' | 'level'>;

/**
 * 好友正在做的還債任務（走路／跟練／樓梯）。只有種類與完成百分比，
 * 沒有目標數字與點數（免得反推債）；對方關掉「讓好友看見膨脹與還債進度」就不會出現。
 */
export type WatchTarget = {
  taskId: string;
  person: WatchPerson;
  kind: TaskKind;
  /** 0–100 整數 */
  percent: number;
  deadlineAt: string;
  /** 我已經送過幾次加油（上限 CHEER_LIMIT） */
  myCheers: number;
};

/** 圍觀頁：再加上「現在幾個人在看」（10 分鐘內，含我） */
export type WatchDetail = WatchTarget & { watchers: number };

/** 任務主人看到的觀眾：在看的人（watch）與收到的加油（cheer，舊到新） */
export type AudienceEntry = {
  type: 'watch' | 'cheer';
  person: Pick<PublicProfile, 'id' | 'displayName' | 'avatar'>;
  cheer: CheerKind | null;
  at: string;
};

/** 別人送給我、還沒處理的好友邀請 */
export type FriendRequest = { from: PublicProfile; createdAt: string };

/** 送出好友邀請的結果：對方已經邀請過我 → 直接成為好友 */
export type FriendRequestResult = 'pending' | 'accepted';

/** 我跟某人的關係（搜尋結果顯示對應按鈕） */
export type Relation = 'self' | 'friend' | 'sent' | 'received' | 'none';

/** 動態的可見範圍：私人（只有自己）／摯友（我設成 ☆ 的人）／好友 */
export type Visibility = 'private' | 'close_friends' | 'friends';

export type PostKind =
  | 'meal'
  | 'repay_proof'
  | 'duo_photo'
  | 'level_up'
  | 'meme_card'
  /** M5 揪團團體照（0010） */
  | 'event_photo';

/**
 * 徽章由伺服器依任務狀態算（0004 private.post_badge）：🏃 還債中／✅ 還清了。
 * 發文者關掉「讓好友看見膨脹與還債進度」時，別人看到的一律是 null。
 */
export type PostBadge = 'repaying' | 'repaid' | 'level_up';

/** 👍 讚、😂 笑、🔥 加油、👀 圍觀、🤨 質疑（對方吐槽強度 0 時不能按） */
export type ReactionKind = 'like' | 'lol' | 'fire' | 'watching' | 'sus';

export type PostMedia = {
  bucket: 'meal-photos' | 'post-media';
  /** Storage 路徑；Demo＝本機 uri 或 sample:<id> */
  path: string;
  type: 'image' | 'video';
};

/**
 * S13 證明的遮臉貼紙（角色頭貼）。座標相對於 3:4 的證明畫面（cover 裁切）：
 * x、y＝貼紙中心（0–1）、size＝貼紙寬度占畫面寬度的比例。貼紙不燒進影片，播放時才疊上去。
 */
export type ProofSticker = { avatar: AvatarConfig; x: number; y: number; size: number };
export type ProofOverlay = { v: 1; stickers: ProofSticker[] };

export type Post = {
  id: string;
  author: PublicProfile;
  kind: PostKind;
  visibility: Visibility;
  caption: string | null;
  media: PostMedia | null;
  mealId: string | null;
  /** S13 證明（repay_proof／duo_photo）的遮臉貼紙；其他貼文是 null */
  overlay: ProofOverlay | null;
  badge: PostBadge | null;
  /** 各反應的人數 */
  reactions: Partial<Record<ReactionKind, number>>;
  /** 我按過的反應 */
  myReactions: ReactionKind[];
  commentCount: number;
  createdAt: string;
};

/** S16 一頁動態；nextCursor＝下一頁從哪裡接（null＝沒有更多） */
export type FeedPage = { posts: Post[]; nextCursor: string | null };

/** S09：這餐分享成的動態（每餐最多一則） */
export type MealShare = { postId: string; visibility: Visibility; caption: string | null };

/** S23：別人送給我的「一起動」邀請（接受 → 我也有一份同內容、同期限的任務） */
export type MoveInvite = {
  id: string;
  from: PublicProfile;
  createdAt: string;
  message: string | null;
  /** 對方要一起還的任務（種類、目標、點數、期限） */
  task: {
    kind: TaskKind;
    target: TaskTarget;
    repayPoints: number;
    deadlineAt: string | null;
  } | null;
  /** 還能不能接（任務進行中、沒過期、還沒有人一起） */
  open: boolean;
};

/** S23：別人對我的動態按的反應、留言 */
export type InboxActivity = {
  kind: 'reaction' | 'comment';
  postId: string;
  actor: PublicProfile;
  reaction: ReactionKind | null;
  body: string | null;
  createdAt: string;
};

/** S17 排行榜：還債王（本週還債點，預設）／步數（本週）／膨脹榜（只列自願加入且公開膨脹狀態的人） */
export type BoardKind = 'repay' | 'steps' | 'puff';

/** 排行的一列（weekly_board RPC）；同分同名次 */
export type BoardEntry = {
  userId: string;
  displayName: string;
  avatar: AvatarConfig | null;
  level: number;
  /** repay＝點數、steps＝步數、puff＝膨脹度 × 100（不含債的點數；畫面只顯示膨脹度） */
  score: number;
  rank: number;
};

/** 留言（文字；貼圖在完整版） */
export type PostComment = {
  id: string;
  postId: string;
  author: PublicProfile;
  body: string | null;
  sticker: string | null;
  createdAt: string;
};

/** S20 雷達：分享位置時的狀態（想動／運動中；idle＝只是開著分享） */
export type PresenceStatus = 'idle' | 'want_move' | 'moving';

/**
 * 分享中的位置（已模糊到約 300 m；60 分鐘後自動失效）。
 * 只放步數不放大卡：大卡＝步數 × 體重，好友比對排行的步數就能反推體重。
 */
export type Presence = {
  lat: number;
  lng: number;
  status: PresenceStatus;
  todaySteps: number | null;
  updatedAt: string;
  expiresAt: string;
};

/** 雷達上的好友（一律用公開資料；頭像畫一般體型） */
export type FriendPresence = Presence & { person: PublicProfile };

// ---------------------------------------------------------------------------
// M5 S18／S19 動友與揪團
// ---------------------------------------------------------------------------

/** 運動項目（events.sport 存 id；畫面文字在 i18n） */
export type EventSport =
  'badminton' | 'basketball' | 'jogging' | 'walking' | 'gym' | 'yoga' | 'other';

/** 好友＝主辦人的好友看得到；公開＝所有人（陌生人只看得到活動本身，看不到任何人的位置） */
export type EventVisibility = 'friends' | 'public';
export type EventStatus = 'open' | 'cancelled' | 'done';

/** 揪團活動（地點只有名稱，必須是公共場所；不存任何人的位置） */
export type GroupEvent = {
  id: string;
  host: PublicProfile;
  sport: EventSport;
  title: string | null;
  startsAt: string;
  placeName: string;
  capacity: number;
  visibility: EventVisibility;
  note: string | null;
  status: EventStatus;
  /** 目前人數（含主辦人） */
  memberCount: number;
  /** 看得到的成員（主辦人在第一個） */
  members: PublicProfile[];
  joined: boolean;
  isHost: boolean;
  /** 已經有人上傳團體照（每個活動一次） */
  hasPhoto: boolean;
};

export type NewEvent = {
  sport: EventSport;
  title: string | null;
  startsAt: string;
  placeName: string;
  capacity: number;
  visibility: EventVisibility;
  note: string | null;
};
