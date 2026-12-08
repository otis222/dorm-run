/**
 * Repo 介面：畫面只透過 features/*\/hooks.ts 使用，不直接呼叫 supabase。
 * Supabase 與 Demo 兩套實作必須符合同一介面（docs/02 §6）。
 *
 * M0：auth／profile／body／game；M2：game（任務）＋activity；
 * M3：meals；M4：social；M5：presence（雷達）、events（動友）。
 */
import type {
  AudienceEntry,
  CheerKind,
  WatchDetail,
  WatchTarget,
  ActivityDay,
  BoardEntry,
  BoardKind,
  ActivitySource,
  BodyInput,
  BodyProfile,
  DeadlineHours,
  FeedPage,
  Friend,
  FriendRequest,
  FriendPresence,
  FriendRequestResult,
  GameState,
  InboxActivity,
  Meal,
  MealItem,
  MealResult,
  MealShare,
  MealSlot,
  MoveInvite,
  NewMeal,
  PhotoSource,
  Presence,
  PresenceStatus,
  ProofOverlay,
  GroupEvent,
  NewEvent,
  Post,
  PostComment,
  Profile,
  ProfileInput,
  PublicProfile,
  ReactionKind,
  Session,
  Task,
  TaskKind,
  TaskProgress,
  TaskResult,
  Visibility,
  WeightLog,
} from '@/domain/types';

export type Credentials = { email: string; password: string };

export interface AuthRepo {
  getSession(): Promise<Session | null>;
  /** 訂閱登入狀態變化；回傳取消訂閱函式 */
  onChange(listener: (session: Session | null) => void): () => void;
  signUp(credentials: Credentials): Promise<Session>;
  signIn(credentials: Credentials): Promise<Session>;
  signOut(): Promise<void>;
}

export interface ProfileRepo {
  getMe(): Promise<Profile | null>;
  /** 建立或更新自己的 profile（只寫 App 允許的欄位） */
  upsertMe(input: ProfileInput): Promise<Profile>;
  isHandleAvailable(handle: string): Promise<boolean>;
}

export interface BodyRepo {
  getBody(): Promise<BodyProfile | null>;
  saveBody(input: BodyInput): Promise<BodyProfile>;
  logWeight(weightKg: number): Promise<WeightLog>;
  latestWeight(): Promise<WeightLog | null>;
}

export type AcceptTasksInput = {
  /** 要接的任務種類（目標由伺服器依目前的債重新計算，不信任 App） */
  kinds: TaskKind[];
  deadlineHours: DeadlineHours;
  mealId?: string;
  /** 揪 1 位好友一起（邀請綁在走路／跟練／樓梯其中一個；兩人都完整完成 → 各自還款 ×1.5） */
  partnerId?: string;
};

/**
 * 遊戲寫入一律走伺服器（Edge Function `game`）；App 只送「意圖」（docs/02 §10）。
 */
export interface GameRepo {
  getState(): Promise<GameState | null>;
  /** 進行中的任務（accepted 且還沒到期） */
  listActiveTasks(): Promise<Task[]>;
  /** 今天（遊戲日，04:00 起）接的所有任務，含已完成／過期；S11 用來扣掉每日跟練／樓梯上限 */
  listTodayTasks(): Promise<Task[]>;
  getTask(id: string): Promise<Task | null>;
  acceptTasks(input: AcceptTasksInput): Promise<Task[]>;
  /** 只能延後一次：+12 小時 */
  postponeTask(taskId: string): Promise<Task>;
  /** 進度只會變多（伺服器拒絕倒退） */
  reportProgress(taskId: string, progress: TaskProgress): Promise<Task>;
  /** partial＝「先還這些」：依目前進度換算點數（無條件捨去）並結束任務 */
  completeTask(taskId: string, opts?: { partial?: boolean }): Promise<TaskResult>;
  /** 單日 ≥ 6,000 步 +15 EXP（每日一次；回傳這次拿到的 EXP，已領過就是 0） */
  claimDailySteps(day: string): Promise<{ exp: number }>;
  /** 回覆「一起動」邀請：接受 → 回傳我的那一份任務；拒絕 → null；失效 → GameRuleError('invite_gone') */
  respondInvite(inviteId: string, accept: boolean): Promise<Task | null>;
  /**
   * 已經接下的任務再邀 1 位好友一起（自己「還債中」的貼文 →「邀請」）。
   * 對方接受後跟接任務時就揪的一樣：兩份任務互指、兩人都完整完成各自 ×1.5。
   * 不行 → GameRuleError：not_active／already_paired（已經有人一起）／bad_partner（不是好友、飲食替代）
   */
  invitePartner(taskId: string, partnerId: string): Promise<void>;
}

export interface ActivityRepo {
  upsertDaily(input: { day: string; steps: number; source: ActivitySource }): Promise<void>;
  getRange(fromDay: string, toDay: string): Promise<ActivityDay[]>;
}

/**
 * 餐點（拍照 AI）。熱量、品項、債由伺服器（Edge Function analyze-meal）計算；
 * App 只建立餐點（餐別、時間、照片、備註）並送出「分析／我改了品項」的意圖（docs/02 §9）。
 */
export interface MealRepo {
  /** 建立餐點並上傳照片（id 由 App 產生；離線重送同一個 id 不會重複建立） */
  create(input: NewMeal): Promise<Meal>;
  /** AI 分析（analyze 模式）；不是食物 → meal.status='failed'，畫面切手動輸入 */
  analyze(mealId: string): Promise<MealResult>;
  /** 使用者改品項或手動輸入（recompute 模式：伺服器重算熱量、標籤、債的差額） */
  recompute(mealId: string, items: MealItem[]): Promise<MealResult>;
  /** App 可以直接改的欄位：餐別、備註（改了餐別要再 recompute）；時間建立後不能改（0006 只開放 slot、note） */
  updateMeta(mealId: string, meta: { slot?: MealSlot; note?: string | null }): Promise<Meal>;
  get(mealId: string): Promise<Meal | null>;
  /** eaten_at 在 [fromIso, toIso) 之間的餐（舊到新） */
  listRange(fromIso: string, toIso: string): Promise<Meal[]>;
  /** 顯示用照片（Supabase：1 小時簽名網址；Demo：本機檔或樣本圖） */
  photo(meal: Meal): Promise<PhotoSource | null>;
}

/**
 * 好友（S22）。寫入走 RPC（send_friend_request…）或本人可寫的表（blocks）；
 * 只能用完整 ID（handle）找人，不提供模糊搜尋（避免列出所有使用者）。
 */
export interface SocialRepo {
  /** 已接受的好友（暱稱排序） */
  listFriends(): Promise<Friend[]>;
  /** 別人送給我、還沒處理的邀請（新到舊） */
  listRequests(): Promise<FriendRequest[]>;
  /** 我送出、對方還沒接受的邀請 */
  listSent(): Promise<PublicProfile[]>;
  /** 用完整 ID 找人；找不到、是自己、或我封鎖了對方 → null */
  findByHandle(handle: string): Promise<PublicProfile | null>;
  /** 對方已經邀請我 → 直接成為好友（回傳 'accepted'） */
  sendRequest(handle: string): Promise<FriendRequestResult>;
  acceptRequest(userId: string): Promise<void>;
  /** 忽略：刪掉對方送來的邀請（不通知對方） */
  ignoreRequest(userId: string): Promise<void>;
  removeFriend(userId: string): Promise<void>;
  /** 設為摯友：對方看得到我「摯友」範圍的動態 */
  setCloseFriend(userId: string, close: boolean): Promise<void>;
  /** 封鎖：同時解除好友，之後互相看不到動態、不能互加 */
  block(userId: string): Promise<void>;
  unblock(userId: string): Promise<void>;
  listBlocked(): Promise<PublicProfile[]>;

  /**
   * S09 分享：每餐最多一則動態（照片直接引用餐點照片，不複製）。
   * 再分享一次＝改可見範圍／說明；visibility＝null（不分享）會刪掉已分享的那則。
   */
  shareMeal(input: {
    mealId: string;
    visibility: Visibility | null;
    caption: string | null;
  }): Promise<MealShare | null>;
  /** 這餐分享過的動態（S09 顯示目前的可見範圍） */
  mealShare(mealId: string): Promise<MealShare | null>;
  /** S16：看得到的動態（好友＋自己），新到舊、每頁 20 則；cursor＝上一頁的 nextCursor */
  feed(cursor: string | null): Promise<FeedPage>;
  /** 顯示用照片或影片（Supabase：1 小時簽名網址；Demo：樣本圖或本機檔） */
  postPhoto(post: Post): Promise<PhotoSource | null>;
  /**
   * S13 證明：上傳照片或 5 秒影片（≤ 5 MB，超過 → SocialError('too_large')）＋遮臉貼紙位置，
   * 建立 repay_proof／duo_photo 動態並綁在這個任務上（徽章由伺服器依任務狀態算）。
   */
  shareProof(input: {
    taskId: string;
    kind: 'repay_proof' | 'duo_photo';
    media: { uri: string; type: 'image' | 'video' };
    overlay: ProofOverlay;
    visibility: Visibility;
    caption: string | null;
  }): Promise<{ postId: string }>;

  /** 按／收回反應（每種最多按一次）；🤨 遇到對方吐槽強度 0 → SocialError('roast_off') */
  setReaction(postId: string, kind: ReactionKind, on: boolean): Promise<void>;
  /** 留言（舊到新，最多 200 則） */
  listComments(postId: string): Promise<PostComment[]>;
  /** 文字留言（1–200 字） */
  addComment(postId: string, body: string): Promise<PostComment>;
  /** 刪除：自己的留言，或自己貼文下的任何留言 */
  deleteComment(commentId: string): Promise<void>;

  /** S23：別人送給我、還沒回覆的「一起動」邀請 */
  listInvites(): Promise<MoveInvite[]>;
  /** S23：別人對我的動態按的反應與留言（新到舊，最多 30 則） */
  inboxActivity(): Promise<InboxActivity[]>;
  /** 收件匣有新東西時通知（Supabase：Realtime；Demo：不需要，畫面定時重抓）；回傳取消訂閱 */
  subscribeInbox(onChange: () => void): () => void;

  /** S14 升級：分享成動態（kind level_up、徽章「升級了」，沒有照片） */
  shareLevelUp(input: { level: number; visibility: Visibility; caption: string }): Promise<void>;

  /** S17 本週排行（自己＋好友；週一 00:00 台北重置）；名次小的在前 */
  board(kind: BoardKind): Promise<BoardEntry[]>;
}

/** 只有 Demo 模式有：重置假資料、製造債、補跑排程 */
/**
 * S20 雷達：分享我的模糊位置 60 分鐘、看好友的模糊位置（docs/02 §14）。
 * 座標上傳前就模糊到約 300 m（DB trigger 再強制一次）；關掉分享＝刪除。
 */
/**
 * S18／S19 動友與揪團。看得到：自己主辦或參加的、好友主辦的「好友」活動、所有「公開」活動
 * （RLS：events_read；封鎖的人互相看不到）。加入／退出走 RPC（名額、狀態由伺服器檢查）。
 */
export interface EventsRepo {
  /** 還沒開始、或開始後 24 小時內的活動（取消的不列） */
  list(): Promise<GroupEvent[]>;
  get(id: string): Promise<GroupEvent | null>;
  /** 主辦人自動加入（trigger） */
  create(input: NewEvent): Promise<GroupEvent>;
  /** 額滿／結束／找不到 → EventError('full' | 'closed' | 'not_found') */
  join(id: string): Promise<void>;
  /** 主辦人不能退出（改用 cancel） */
  leave(id: string): Promise<void>;
  cancel(id: string): Promise<void>;
  report(id: string, reason: string): Promise<void>;
  /**
   * 開始後 24 小時內上傳團體照（每個活動一次）→ 參加的人各 +25 EXP（event_joined，伺服器發）。
   * 回傳我拿到的 EXP；規則不符 → GameRuleError（event_not_started、not_member、photo_done…）
   */
  groupPhoto(id: string, photoUri: string): Promise<{ exp: number; leveledUp: boolean }>;
}

export interface PresenceRepo {
  /** 我正在分享的位置（沒分享或已過期 → null） */
  getMine(): Promise<Presence | null>;
  /**
   * 開始或更新分享。沒給 expiresAt＝開新的一次（60 分鐘）；
   * 更新位置／狀態時帶目前的 expiresAt，到期時間不會延長。
   */
  share(input: {
    lat: number;
    lng: number;
    status: PresenceStatus;
    todaySteps: number | null;
    expiresAt?: string;
  }): Promise<Presence>;
  /** 關掉分享：立即刪除 */
  stop(): Promise<void>;
  /** 好友正在分享的模糊位置（陌生人、封鎖、過期的都不會出現） */
  listFriends(): Promise<FriendPresence[]>;
}

/** F3 圍觀＋加油（0011_cheers.sql） */
export interface CheersRepo {
  /** 動態牆圍觀列：好友正在做的還債任務（每人一個） */
  watching(): Promise<WatchTarget[]>;
  /** 打開圍觀頁（順便記「我正在看」）。看不到 → CheerError('not_watchable') */
  watch(taskId: string): Promise<WatchDetail>;
  /** 送加油，回傳還剩幾次。超過 → CheerError('cheer_limit') */
  send(taskId: string, kind: CheerKind): Promise<number>;
  /** 我的任務：10 分鐘內在看的人與收到的加油（舊到新）；不是我的任務 → 空陣列 */
  audience(taskId: string): Promise<AudienceEntry[]>;
  /** 有人送加油給我（Realtime）→ onCheer；回傳取消訂閱 */
  subscribe(onCheer: () => void): () => void;
}

export interface DevRepo {
  reset(): Promise<void>;
  /** 「製造 4 點債」：跑驗收流程用（Demo 沒有拍照 AI 前的替代） */
  addDebt(points: number): Promise<GameState>;
  /** 補做 App 關著期間的 04:00 減半與任務到期（正式版由 Supabase Cron 做） */
  runSchedules(): Promise<void>;
  /** 「模擬好友揪我一起」：小星星送來一個走路的一起動邀請（測收件匣） */
  simulateInvite(): Promise<void>;
}

export interface Repos {
  mode: 'demo' | 'supabase';
  auth: AuthRepo;
  profile: ProfileRepo;
  body: BodyRepo;
  game: GameRepo;
  activity: ActivityRepo;
  meals: MealRepo;
  social: SocialRepo;
  presence: PresenceRepo;
  cheers: CheersRepo;
  events: EventsRepo;
  dev?: DevRepo;
}
