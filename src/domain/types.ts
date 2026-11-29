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
 * profiles.avatar（v2：3D 公仔換裝）：只存外觀選擇，不存體型與狀態（docs/04 §7.2）。
 * 選項名稱見 domain/avatarCatalog.json；v1（整套衣服）讀進來時由 normalizeAvatar 轉換。
 */
export type AvatarConfig = {
  v: 2;
  face: string;
  /** 表情＝眼睛＋嘴巴的組合（expr_smile…） */
  expression: string;
  hair: string;
  hairColor: string;
  /** 上衣、下裝：每件有 normal／chubby／round 三種體型的圖 */
  top: string;
  bottom: string;
  /** 鞋子（含襪子）：三種體型共用 */
  shoes: string;
  /** 水果頭套（可關）：戴著時藏起後髮與頭上的配件 */
  hood: string | null;
  /** 其他配件（可關）：眼鏡、耳機、頭帶、帽子、護腕、手錶、毛巾、水壺 */
  extra: string | null;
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

/** 預設外觀（跟 avatarCatalog.json 的 default 一致，avatar.test.ts 有檢查） */
export const DEFAULT_AVATAR: AvatarConfig = {
  v: 2,
  face: 'face_1',
  expression: 'expr_smile',
  hair: 'hair_1',
  hairColor: '#6B4A3A',
  top: 'top_raglan',
  bottom: 'bottom_trim_shorts',
  shoes: 'shoes_classic',
  hood: null,
  extra: null,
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

/** 別人送給我、還沒處理的好友邀請 */
export type FriendRequest = { from: PublicProfile; createdAt: string };

/** 送出好友邀請的結果：對方已經邀請過我 → 直接成為好友 */
export type FriendRequestResult = 'pending' | 'accepted';

/** 我跟某人的關係（搜尋結果顯示對應按鈕） */
export type Relation = 'self' | 'friend' | 'sent' | 'received' | 'none';

/** 動態的可見範圍：私人（只有自己）／摯友（我設成 ☆ 的人）／好友 */
export type Visibility = 'private' | 'close_friends' | 'friends';

export type PostKind = 'meal' | 'repay_proof' | 'duo_photo' | 'level_up' | 'meme_card';

/**
 * 徽章由伺服器依任務狀態算（0004 private.post_badge）：🏃 還債中／✅ 還清了。
 * 發文者關掉「讓好友看見膨脹狀態」時，別人看到的一律是 null。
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

export type Post = {
  id: string;
  author: PublicProfile;
  kind: PostKind;
  visibility: Visibility;
  caption: string | null;
  media: PostMedia | null;
  mealId: string | null;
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
  /** repay＝點數、steps＝步數、puff＝膨脹度 × 100＋債（畫面只顯示膨脹度） */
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
