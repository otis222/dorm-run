# 02 ARCHITECTURE｜技術架構

> 本文件的事實性資訊（Expo 版本、Expo Go 狀況、Apple 帳號限制）查證於 2026-11-26。開工時若與官方文件不符，以官方文件為準並更新本檔。

---

## 1. 架構總覽

```
┌───────────────────── 手機（Expo / React Native, TypeScript）─────────────────────┐
│ app/（expo-router 畫面）                                                           │
│   └─ features/*/hooks.ts（TanStack Query）─ data/repos ─┬─ Supabase 實作 ──────────┼──► Supabase
│                                                          └─ Demo 實作（本機假資料） │
│ stores/（Zustand：session、onboarding 草稿、偏好、待上傳佇列）                     │
│ lib/activity（Pedometer｜Demo｜M7: HealthKit、Health Connect）                     │
│ lib/media（相機、壓縮、影片） lib/location  lib/notifications                       │
│ domain/rules.ts（BMI、預算、還債點、EXP…純函式，唯一真相來源）                     │
└───────────────────────────────────────────────────────────────────────────────────┘

Supabase
  Auth（Email）｜Postgres＋RLS（docs/schema_draft.sql）｜Storage（meal-photos、post-media）
  Edge Functions：analyze-meal（→ 視覺模型 API）、game（任務／EXP／邀請／成就）
  Realtime（invites、post_reactions、post_comments）｜Cron（每日 04:00 減債、任務過期）
```

**資料寫入原則**：App 只寫「意圖」（新增餐點、按讚、發文、上傳步數）。凡是會影響 EXP、債、等級、任務狀態的東西，都由 `game`／`analyze-meal` 用 service role 寫入，或由 RPC 處理。欄位層級權限已在 schema 鎖死（App 寫不進去）。

---

## 2. 技術選型與理由

| 決策 | 選擇 | 理由 | 沒選的 |
|---|---|---|---|
| App 框架 | **Expo（React Native＋TS）** | 一份程式跑 iOS／Android；Windows 也能開發；手機裝 Expo Go 就能免費測（含 iPhone）；EAS 雲端建置；Expo 有官方 Claude Code skills | Flutter（iPhone 免費實機測試較麻煩）、Unity（表單、動態牆、地圖、健康 API 都不是強項，App 體積大） |
| 導覽 | expo-router | 檔案路由、原生 tabs／modal | — |
| 後端 | **Supabase** | 好友／排行／活動是關聯資料；RLS 能把「體重只有本人看」寫死在資料庫；SQL 可測；免費方案夠課堂使用 | Firebase（隱私規則與排行查詢較難寫、難測） |
| AI | 視覺模型 API 經 Edge Function | 金鑰不進 App；可換供應商；可限流 | 在 App 內直接呼叫（金鑰外洩） |
| 動畫 | Reanimated＋Lottie | 都在 Expo Go 內；UI thread 動畫順 | Rive（需 dev build） |

---

## 3. 開發與測試的現實（重要）

**Expo 版本**：最新是 SDK 58（2026-10-15 發布，React Native 0.88，以 iOS 27 SDK 建置，需 Node 22.13+／24.3+）。官方說 SDK 58 的商店版 Expo Go「幾週內」上架，而且新版只支援 SDK 58；在那之前 create-expo-app 預設產生 SDK 57 專案。
→ **M0 規則**：請人類打開手機上的 Expo Go 看支援的 SDK，用對應模板（`--template default@sdk-58` 或 `@sdk-57`）。如果開發途中商店版 Expo Go 升級，用 `expo-upgrade` skill 升級專案（約半天）。

**iPhone 測試**：
- Expo Go：免費、不需 Apple 帳號，Windows 也行 → M0–M6 主力。
- Dev build（M7 的 HealthKit 等）：沒有 Mac 時，要裝到 iPhone 需付費 Apple Developer Program（US$99／年）；有 Mac＋免費 Apple ID 可本機簽，但描述檔 7 天過期、最多 3 個 App。

**Android 測試**：Expo Go；或 `eas build -p android --profile preview` 產生 APK 直接安裝（免費）。

**功能 × 執行環境**

| 功能 | Expo Go | Dev build（M7） |
|---|---|---|
| 相機、相簿、5 秒影片、QR 掃描 | ✅ expo-camera、expo-image-picker | ✅ |
| 圖片壓縮、影片播放 | ✅ expo-image-manipulator、expo-video | ✅ |
| 地圖、前景定位 | ✅ react-native-maps、expo-location | ✅（Android 正式版需自己的 Google Maps API key；沒有就改顯示自己畫的雷達） |
| 步數：iOS 區間查詢 | ✅ Pedometer（CoreMotion） | ✅ ＋ HealthKit |
| 步數：Android 區間查詢 | ❌ 只能前景即時計步 | ✅ Health Connect |
| 本機通知 | ✅ expo-notifications | ✅ |
| 遠端推播 | 不採用 | ✅（iOS 需付費帳號） |
| 動畫、觸覺 | ✅ Reanimated、Lottie、expo-haptics | ✅ |
| 截圖分享 | ✅ react-native-view-shot、expo-sharing | ✅ |
| 主畫面小工具、Siri／捷徑、自動人臉偵測 | ❌ | ✅ |

---

## 4. 目錄結構

```
app/
  _layout.tsx                  # Providers：QueryClient、Theme、SafeArea、AuthGate
  (auth)/sign-in.tsx           # S01
  (onboarding)/_layout.tsx
  (onboarding)/intro.tsx       # S02
  (onboarding)/body.tsx        # S03
  (onboarding)/result.tsx      # S04
  (onboarding)/avatar.tsx      # S05
  (onboarding)/permissions.tsx # S06
  (tabs)/_layout.tsx           # 5 個 tab
  (tabs)/index.tsx             # S07 主頁
  (tabs)/log.tsx               # S15 紀錄
  (tabs)/radar.tsx             # S20 雷達
  (tabs)/social/_layout.tsx    # 頂部 Segmented：動態／排行／動友
  (tabs)/social/index.tsx      # S16
  (tabs)/social/ranking.tsx    # S17
  (tabs)/social/buddies.tsx    # S18
  (tabs)/me.tsx                # S21
  meal/camera.tsx              # S08（modal）
  meal/[id]/index.tsx          # S09
  meal/[id]/reaction.tsx       # S10
  meal/[id]/repay.tsx          # S11
  task/[id]/index.tsx          # S12
  task/[id]/proof.tsx          # S13
  level-up.tsx                 # S14（modal）
  event/new.tsx                # S19
  event/[id].tsx               # S19
  friends.tsx                  # S22
  inbox.tsx                    # S23
  share/meme.tsx               # S24
src/
  components/ui/               # Text、Button、Card、Chip、ProgressBar、Segmented、Sheet、Screen
  components/avatar/           # Avatar（圖層合成）、Sprite（小精靈）、AppleGauge、AvatarHead（頭貼）
  components/                  # WeekStrip、Podium、PostCard、TaskCard、MealCard、RadarOverlay…
  domain/rules.ts              # ★ 純函式、零 import（會被複製到 Edge Function）
  domain/rules.test.ts
  domain/achievements.ts       # 成就定義（id、條件、解鎖物件）
  domain/types.ts              # MealItem、AvatarConfig、TaskOption…（App 與 repos 共用）
  data/repos/types.ts          # Repo 介面
  data/repos/supabase/*.ts
  data/repos/demo/*.ts         # Demo 實作＋種子資料
  data/repos/index.ts          # 依 EXPO_PUBLIC_DEMO_MODE 選實作
  features/<feature>/hooks.ts  # useMeals、useGameState、useFeed…
  lib/supabase.ts              # client（AsyncStorage session、AppState 自動刷新）
  lib/activity/                # ActivityProvider 與各實作
  lib/media.ts lib/location.ts lib/notifications.ts lib/time.ts（Asia/Taipei）
  stores/                      # Zustand
  theme/tokens.ts
  i18n/zh-TW.ts
assets/
  avatar/ sprite/ apple/ lottie/ placeholders/   # 檔名規則見 docs/04
supabase/
  migrations/0001_init.sql 0002_cron.sql
  functions/_shared/rules.ts   # 自動產生，勿手改（npm run sync:rules）
  functions/analyze-meal/index.ts
  functions/game/index.ts
  tests/rls_test.mjs           # 從 docs/reference 複製
scripts/sync-rules.mjs
```

---

## 5. 環境變數

**App（`.env`，會被打包進 App，只能放公開值）**
```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=      # 新版 Dashboard 叫 Publishable key
EXPO_PUBLIC_DEMO_MODE=0             # 1＝全離線示範
```

**Supabase secrets（人類自己在終端機執行，不要貼進對話）**
```
npx supabase secrets set VISION_PROVIDER=gemini      # gemini | anthropic | openai
npx supabase secrets set VISION_MODEL=<模型名稱>       # 依供應商文件，選便宜、支援圖片與 JSON 輸出的型號
npx supabase secrets set GEMINI_API_KEY=<金鑰>        # 或 ANTHROPIC_API_KEY / OPENAI_API_KEY
npx supabase secrets set ANALYZE_DAILY_LIMIT=30
```
開發期建議先用 Gemini API（Google AI Studio 有給測試用的免費額度，但有速率限制）。供應商、型號都由環境變數決定，程式不寫死型號名稱。

---

## 6. 資料層：Repos 與 Demo 模式

```ts
// src/data/repos/types.ts（示意）
export interface Repos {
  auth: AuthRepo;        // signUp / signIn / signOut / session
  profile: ProfileRepo;  // getMe / upsert / searchByHandle
  body: BodyRepo;        // getBody / saveBody / logWeight（只有本人）
  meals: MealRepo;       // createDraft / uploadPhoto / analyze / recompute / listByDay / get
  game: GameRepo;        // getState / acceptTasks / reportProgress / completeTask / postpone / respondInvite / claimDailySteps
  social: SocialRepo;    // friends / requests / closeFriend / block / feed / post / react / comment / invite / board
  events: EventRepo;     // list / create / join / leave / report
  presence: PresenceRepo;// share / stop / listFriends
  activity: ActivityRepo;// upsertDaily / getRange
}
export const repos: Repos = DEMO_MODE ? createDemoRepos() : createSupabaseRepos(supabase);
```

- 畫面只透過 `features/*/hooks.ts` 使用 repos；Query key 慣例：`['meals', day]`、`['game','state']`、`['feed']`、`['board', board]`。
- **Demo 實作**：記憶體＋AsyncStorage；種子資料含 3 位好友、10 則動態、2 個活動；假 AI 用 `src/mocks/mealSamples.ts`（麥當勞套餐、全糖珍奶、雞排、自助餐、沙拉、便當）；`DEMO_TIME_SCALE`（倒數加速，例如 60 倍）；「＋1,000 步」按鈕。Demo 的債與 EXP 也用 `rules.ts` 算，確保和正式版一致。

---

## 7. 資料模型摘要（完整定義見 `schema_draft.sql`）

| 表 | 用途 | 誰能讀 | 誰能寫 |
|---|---|---|---|
| profiles | 暱稱、handle、角色設定、等級、隱私開關 | 所有登入者 | 本人（等級／EXP 除外） |
| body_profiles、weight_logs | 身高、體重、模式、目標 | **只有本人** | 本人 |
| game_state | 未還債點、膨脹度、健康值、連續天數 | 本人（0013 起；好友只能用 `friends_puff()` 看膨脹級數，對方要開 share_puff） | 伺服器 |
| meals | 餐點（照片、品項、熱量、標籤、建議、債） | 本人 | App：slot／時間／照片／備註；其餘伺服器 |
| tasks | 還債任務 | 本人＋雙人夥伴 | 伺服器 |
| debt_ledger、exp_ledger | 流水帳（排行、除錯） | 本人 | 伺服器 |
| activity_daily | 每日步數 | 本人 | 本人 |
| friendships、blocks、reports | 好友、封鎖、檢舉 | 雙方／本人 | RPC／本人 |
| posts、post_reactions、post_comments | 動態牆 | 依可見範圍 | 本人 |
| events、event_members、invites | 動友、揪團、邀請 | 依可見範圍／當事人（封鎖雙向：看不到對方主辦的活動、成員名單不列對方，0015） | 本人／RPC／伺服器 |
| presence | 雷達模糊位置 | 本人＋好友（未過期） | 本人（trigger 強制模糊） |
| achievements | 成就 | 本人＋好友 | 伺服器 |

**M0 要做的事**：把 `schema_draft.sql` 拆成 `0001_init.sql`（PART A–F2）與 `0002_cron.sql`（PART G，取消註解），把 `docs/reference/rls_test.mjs` 複製到 `supabase/tests/`，`npm i -D @electric-sql/pglite`，加 script `"test:rls": "node supabase/tests/rls_test.mjs supabase/migrations"`（會自動略過 cron 檔）。改 schema 時同步在測試加情境。

---

## 8. RPC（SQL，給 App 直接呼叫）

| 函式 | 說明 |
|---|---|
| `send_friend_request(target_handle text) → 'pending'\|'accepted'` | 對方已邀請我時直接成為好友 |
| `accept_friend_request(requester uuid)` | |
| `remove_friend(other uuid)`、`set_close_friend(friend uuid, make_close bool)` | |
| `join_event(e uuid)`、`leave_event(e uuid)` | 檢查可見性、狀態、名額 |
| `weekly_board(board text)` | `'repay'`／`'steps'`／`'puff'`；自己＋好友；週一 00:00（台北）起算 |
| `feed_page(before timestamptz, page_size int)` | S16 一頁動態（M4，0004）：沿用 posts RLS，帶作者公開資料、徽章（`private.post_badge`：依這餐的任務算，發文者關 share_puff 時別人看到 null）、反應數、我的反應、留言數。S13 證明的遮臉貼紙（`posts.overlay`）不在裡面：App 對這頁的證明貼文另外查 `posts.id, overlay`（一樣走 posts RLS），不必為了加欄位 drop 函式 |
| `my_invites()` | S23（M4，0005）：送給我、還沒回覆的「一起動」邀請＋對方任務的種類／目標／點數／期限（接受前讀不到對方的任務） |
| `inbox_activity(lim int)` | S23（M4，0005）：別人對我動態的反應與留言（新到舊，封鎖的人不列） |

`private.apply_daily_debt_decay()`、`private.expire_overdue_tasks()` 只給 cron，App 不能呼叫。

---

## 9. Edge Function：`analyze-meal`

**請求** `POST { mealId, mode: 'analyze' | 'recompute', items?: MealItem[] }`（`supabase.functions.invoke`，帶使用者 JWT）

**analyze 流程**
1. 驗證 JWT，確認 `meals.user_id` 是呼叫者；當日已分析數 ≥ `ANALYZE_DAILY_LIMIT` → 429。
2. 用 service role 從 Storage 下載照片 → 呼叫 `VisionProvider.analyzeMeal(bytes, mime, { slot, localTime })`。
3. 用 `rules.sanitizeMealAnalysis` 驗證輸出（見下方 schema；Demo 與伺服器共用、jest 有測，不另外引入 zod）；`is_food=false` → `status='failed'`，回傳 200 讓 App 切手動模式（failed 可以「再分析一次」）。
4. 伺服器重算：總熱量＝品項加總（不信任模型的總數）；`tags`＝品項 flags 聯集＋餐別（宵夜）。
5. 讀 body_profiles＋最新體重 → `rules.goalModeEligibility()`（**伺服器重新判斷能量模式，不信任 App 傳來的模式**）→ `dailyBudget()` → `mealDebtPoints()`（套用單日新增上限）→ `spriteReaction()`。
6. 依序寫入：meals（status ready、brand＝店名，0003 新增欄位）、debt_ledger（+）、game_state（總債上限 15、膨脹度）、exp_ledger（meal_logged +10，每日最多 5 次）。
7. 回傳 `{ meal, debtAdded, gameState, taskOptions: rules.repayOptions(debt), expGained }`。

**recompute**：App 傳使用者修改後的 items → 驗證 → 重算總熱量、tags、債 → 與原本債的差額寫 `debt_ledger(reason='meal_edit')`；`user_edited=true`。

**VisionProvider 介面**：`analyzeMeal(image: Uint8Array, mime: string, ctx): Promise<RawMealAnalysis>`；實作 gemini／anthropic／openai 三選一，用各家的「JSON／結構化輸出」功能。

**System prompt（繁中）**
```
你是台灣大學生飲食記錄 App 的營養估算助手。看照片辨識食物與份量，估計熱量與三大營養素。
規則：
1. 只輸出符合 schema 的 JSON，不要其他文字。
2. 用台灣常見份量估計（便當、手搖飲 700ml、雞排一片、超商飯糰…）；看得出品牌就填 brand。
3. 不確定時降低 confidence，但仍給最合理的估計；不是食物時 is_food=false、items 為空陣列。
4. flags 只能用：fried, sugary_drink, dessert, veggie, no_sugar, high_protein, processed。
5. suggestion：一句具體、做得到的「替換或加法」（30 字內），語氣可愛、不說教。
   禁止建議不吃、少吃一餐、斷食、催吐、吃瀉藥或任何極端方法。
6. impact：常吃這類食物的一般健康影響（60 字內），衛教口吻、不恐嚇、不診斷疾病。
7. 不評論外貌、身材、體重。
```
使用者訊息：照片＋「餐別：午餐；當地時間 12:40」。

**輸出 schema**
```json
{
  "is_food": true,
  "brand": "麥當勞",
  "items": [
    { "name": "薯條（中）", "portion": "1 份", "kcal": 330, "protein_g": 4, "fat_g": 16, "carbs_g": 42,
      "flags": ["fried"], "confidence": 0.8 }
  ],
  "suggestion": "薯條可以換成玉米杯，飲料改無糖～",
  "impact": "常吃油炸配含糖飲料，熱量和油脂容易超標，也比較容易覺得累。"
}
```
伺服器驗證：items ≤ 12；每項 kcal 0–3000、名稱 ≤ 20 字；flags 白名單；suggestion／impact 過「AI 輸出過濾」清單（docs/04 §6：醜、肥豬、胖子、不吃、少吃一餐、斷食、節食、催吐、瀉藥）→ 命中就換成預設句。

**錯誤**：400 參數錯｜403 不是本人｜429 超過每日上限｜502 供應商錯誤（meals.status='failed'，App 顯示手動輸入）。

---

## 10. Edge Function：`game`

`POST { action, ...payload }`，全部需要登入，寫入用 service role，回傳最新 `gameState`。

| action | payload | 做什麼 |
|---|---|---|
| `acceptTasks` | `{ mealId?, kinds: TaskKind[], deadlineHours: 3\|6\|12\|24, partnerId?: string }` | 建立 tasks（accepted、deadline）；有夥伴（M4：只配 1 位好友）就建立 invite（move_together），綁在走路＞跟練＞樓梯其中一個，飲食替代不能雙人 |
| `postponeTask` | `{ taskId }` | 只能一次，deadline +12h |
| `reportProgress` | `{ taskId, progress }` | 存進度（步數、完成組數、樓層）；`progress` 單調遞增 |
| `completeTask` | `{ taskId, partial?, proofPostId? }` | 用 rules 檢查達標 → completed → 還債（不能變負；超額轉 EXP）→ EXP → 升級 → 成就；雙人：兩人都完整完成（「先還這些」不算）→ 後完成的人這次 ×1.5，先完成的人由 `duoTopUp` 補發差額＋30 EXP |
| `eventPhoto` | `{ eventId, postId }` | S19 團體照（M5，0010）：App 先上傳照片、建 `event_photo` 貼文（`event_id` 綁活動）→ 檢查是參加的人、開始後 24 小時內、活動沒取消 → 條件更新 status open → done（同時上傳只有第一張成功，其餘 `photo_done`）→ 每位參加者 +25 EXP（`event_joined`，ref_id＝活動，每人一次）；被拒時 App 把貼文和檔案收回 |
| `respondInvite` | `{ inviteId, accept }` | 接受 move_together → 幫受邀者建立同內容、同期限的任務（partner_id、pair_task_id 互指）；已經有人一起／任務結束／不是好友 → `invite_gone` |
| `claimDailySteps` | `{ day }` | 讀 activity_daily，≥ 6,000 步給 +15 EXP（每日一次） |

所有規則數字來自 `_shared/rules.ts`（由 `src/domain/rules.ts` 同步）。CI／收尾檢查：`npm run sync:rules && git diff --exit-code supabase/functions/_shared`。

---

## 11. Storage

| bucket | 路徑 | 說明 |
|---|---|---|
| meal-photos（私有） | `{userId}/{mealId}.jpg` | 拍照後壓縮上傳；分享成動態時 post 直接引用此路徑（不複製） |
| post-media（私有） | `{userId}/{uuid}.jpg｜.mp4` | 證明影片、雙人合照、迷因卡 |

- 讀取：本人；或「看得到的貼文」引用的檔案（policy 已處理）。顯示用 `createSignedUrl`（1 小時）＋ expo-image 快取。
- 上傳前壓縮：圖片長邊 1024 px、JPEG 0.7；影片 720p、≤ 5 秒。

---

## 12. 活動資料：ActivityProvider

```ts
interface ActivityProvider {
  id: 'healthkit' | 'healthconnect' | 'pedometer' | 'demo';
  capabilities: { rangeQuery: boolean; liveSteps: boolean; distance: boolean; activeEnergy: boolean };
  isAvailable(): Promise<boolean>;
  requestPermission(): Promise<'granted' | 'denied'>;
  getSteps(start: Date, end: Date): Promise<number | null>;     // 不支援回 null
  watchSteps(onSteps: (sinceStart: number) => void): () => void;  // 前景即時
}
```
選擇順序：HealthKit（iOS dev build）→ Health Connect（Android dev build）→ Pedometer（Expo Go）→ Demo。
- iOS＋Pedometer：`getStepCountAsync(start, end)` 可查區間 → 任務進度、每日步數都能自動算。
- Android＋Pedometer：**不支援區間查詢**，只能前景 `watchStepCount` → S12 的「開始走路」模式；每日步數以 App 開著時累計為準。
- 距離、活動熱量若裝置沒提供，用 `rules.ts` 的估算（標「估計」）。
- M7：`@kingstinct/react-native-healthkit`、`react-native-health-connect`（兩者都有 Expo config plugin，都需要 dev build）。

---

## 13. 通知、即時、排程

- **本機通知**（expo-notifications）：任務到期前 1 小時與到期時；完成或延後時取消／重排；Android 建立 `tasks` channel。
- **Realtime**：App 開著時訂閱自己的 invites、post_reactions、post_comments → 收件匣紅點＋toast。
- **Cron（0002_cron.sql）**：每日 20:00 UTC（台北 04:00）`apply_daily_debt_decay`；每 10 分鐘 `expire_overdue_tasks`。需先在 Supabase Dashboard 啟用 Cron。

---

## 14. 位置與地圖

- expo-location 前景權限、Balanced 精度；只在雷達頁開著時追蹤位置，分享中移動 > 200 m 才重新上傳 presence。
- 第二個用定位的地方：走路畫面 `app/walk.tsx`（2026-12-09）。`src/features/walk/useWalkTrack.ts` 用 BestForNavigation、每 5 m／2 秒一點，只在畫面開著且沒暫停時追蹤；路線只放記憶體，不存不上傳。開始時查天氣（`src/features/walk/weather.ts`，Open-Meteo）只送小數一位經緯度（約 10 公里）。路線圖：`src/lib/maps.ts` 的 `MAP_AVAILABLE` 為真用地圖，否則 SVG 縮圖。
- 分享一次 60 分鐘：打開開關時 `expires_at`＝現在 + 60 分鐘，之後更新位置／狀態都帶同一個 `expires_at`（`sessionExpiresAt`），不會延長。
- 精確位置不離開手機：上傳前先在 App 模糊到 0.003°（`src/domain/presence.ts` 的 `fuzz`）；DB trigger 再四捨五入一次並把期限壓到 ≤ 60 分鐘（0006）；關閉分享＝刪除 presence。
- 小卡只放步數（`today_steps`，0008）；`today_active_kcal` 停用：App 只拿得到 presence 的部分欄位寫入權限（0008 用 column grant 限縮）。
- 地圖：`src/components/radar/RadarMap.native.tsx`。iOS（Apple 地圖）與 Expo Go 一律用地圖；自己打包的 Android 只有在 app config 的 `react-native-maps` plugin 填了 `androidGoogleMapsApiKey` 才用地圖，否則（以及 web）用 `RadarScope` 自己畫的雷達。
- Marker 用小尺寸頭像圖（`AvatarHead`），載入後 `tracksViewChanges={false}` 以免耗電。
- 陌生人活動只顯示「地點名稱＋活動座標」，與個人位置無關。

---

## 15. 登入

- Supabase Auth：Email＋密碼（開發期關閉 email 確認，或改 6 位數 OTP）。Session 存 AsyncStorage；依 Supabase 的 Expo 指南在 AppState 前景時 `startAutoRefresh`、背景時 `stopAutoRefresh`。
- 社群登入（P2／M7）：若要上 App Store，提供 Google、LINE 等第三方登入時，需同時提供符合 Apple 審核準則 4.8 的隱私友善登入選項（Sign in with Apple 符合）。

---

## 16. 錯誤處理與離線

- TanStack Query 重試 2 次；離線時頂部顯示「離線中，照片會先存起來」。
- 待上傳佇列（Zustand 持久化＋快取資料夾檔案）：恢復連線自動補傳、補分析。
- Edge Function 錯誤碼 → 友善文案（`src/i18n/zh-TW.ts` 的 `errors.*`）。
- 全域 ErrorBoundary：顯示小精靈「我跌倒了，再試一次？」＋重新載入。

---

## 17. 建置與發佈（EAS）

| profile | 用途 |
|---|---|
| `development` | M7 的 dev client（HealthKit／Health Connect） |
| `preview` | 內部測試：Android 產 APK（直接安裝）；iOS 需付費帳號（ad hoc，`eas device:create` 註冊裝置） |
| `production` | 上架用（期末不需要） |

- 期末 Demo：Android 用 APK；iPhone 用 Expo Go（免費）。有付費帳號再考慮 TestFlight。
- App 識別碼先用 placeholder（`com.group15.dormrun`），要上架前再改。
- 若改用 Android Google 地圖的 dev／正式版，需在 app config 填 Google Maps API key。

---

## 18. 測試策略

| 層 | 工具 | 內容 |
|---|---|---|
| 純邏輯 | jest | `rules.ts` 全部函式，用 docs/03 的測試數據；時間工具（台北日界線） |
| 資料庫權限 | `npm run test:rls` | 隱私情境（體重、可見範圍、位置、封鎖、伺服器欄位）；改 schema 就加情境 |
| Edge Function | jest 測共用純函式；手動 `curl` 測整合 | 輸出驗證、禁用詞過濾、債的差額計算 |
| 元件 | @testing-library/react-native（少量） | Avatar 圖層組合、任務選項、可見範圍選擇器 |
| 手機實測 | 每個里程碑的手動測試清單 | 1 支 iPhone（Expo Go）＋1 支 Android |
| 使用者測試 | 研究組員主持 | W3、W5 各一輪（見 05_ROADMAP） |
