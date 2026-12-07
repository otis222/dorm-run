# CLAUDE.md — 重生之全宿舍都在圍觀我跑操場（代號 dorm-run）

> 給 Claude Code 的常駐守則，每次開工自動載入。保持精簡：細節在 `docs/`，需要時再讀對應段落，不要一次全讀。

## 專案一句話
把「吃東西與還債」變成大學生的輕社交遊戲：**拍照記錄 → 角色膨脹（欠債）→ 自選還債任務（走路／居家跟練／飲食替代）→ 角色消風＋升級 → 好友圍觀、揪團、排行**。
大同大學媒設系「數位創作與整合」第 15 組專案。**設計以 iOS 為主，同一份程式也要在 Android 跑。**
核心洞察（來自訪談）：*人們不是不在意健康，而是不想被健康工具責備* → 用角色與朋友取代紅字與說教。

## 文件地圖
| 需要什麼 | 讀哪裡 |
|---|---|
| 現在做到哪、下一步、待人類決定 | `PROGRESS.md`（**每次開工第一個讀**） |
| 這個里程碑的任務與驗收條件 | `docs/05_ROADMAP_里程碑.md` |
| 畫面（S01–S24）與互動規格 | `docs/01_PRD_產品需求.md` |
| 架構、目錄、資料流、Edge Function、Provider | `docs/02_ARCHITECTURE_技術架構.md` |
| 資料表＋RLS（已測過 68 個情境） | `docs/schema_draft.sql`、`docs/reference/rls_test.mjs` |
| BMI／熱量／還債點／EXP 公式與測試數據 | `docs/03_GAME_RULES_遊戲規則與健康計算.md` |
| 視覺 tokens、元件、動效、素材檔名 | `docs/04_DESIGN_視覺與素材規格.md` |
| 手繪稿原圖（可直接看圖） | `docs/sketches/`（說明在 `docs/sketches/README.md`） |
| AI 重畫素材（交給 GPT／Gemini 生圖） | `docs/06_ART_AGENT_生圖代理指南.md`、`scripts/art/` |

## 技術棧（已定案；要改先問人類）
- **Expo（React Native + TypeScript strict）+ expo-router**；SDK 版本＝團隊手機上 Expo Go 支援的版本（M0 決定，寫進 PROGRESS.md）
- 狀態：TanStack Query（伺服器資料）＋ Zustand（本機狀態，AsyncStorage 持久化）
- 動畫：react-native-reanimated、react-native-gesture-handler、lottie-react-native、expo-haptics
- 後端：**Supabase**（Postgres + RLS、Auth、Storage、Edge Functions、Realtime、Cron）
- AI 食物辨識：Edge Function `analyze-meal` → 視覺模型 API（供應商可切換，**金鑰只在伺服器**）
- 遊戲規則寫入：Edge Function `game`（接任務、回報進度、完成、接受邀請…）
- 測試：jest-expo（純邏輯必測）＋ `npm run test:rls`（資料庫權限情境）

## 常用指令
```bash
npm run start            # npx expo start → 手機 Expo Go 掃 QR
npm run typecheck        # tsc --noEmit
npm run lint             # eslint .
npm test                 # jest
npm run test:rls         # node supabase/tests/rls_test.mjs supabase/migrations（PGlite，不需 Docker）
npm run sync:rules       # src/domain/rules.ts → supabase/functions/_shared/rules.ts
npx expo install <pkg>   # 裝套件一律用這個（自動對齊 SDK），不要 npm install
npx supabase db push     # 推 migration（人類需先 supabase login / link）
npx supabase functions deploy <name>
```

## 每個任務的工作流程
1. 讀 `PROGRESS.md` → 讀 ROADMAP 中目前里程碑的任務 → 只讀這個任務需要的 PRD／架構段落。
2. **先給計畫**：要新增／修改的檔案、做法、風險、需要人類提供的東西。人類同意才開始寫。
3. 一個任務一個 commit（Conventional Commits：`feat(meal): …`、`fix(radar): …`、`chore: …`）。
4. 收尾必跑 `npm run typecheck && npm run lint && npm test`（動到 SQL 再加 `npm run test:rls`），**全過才算完成**。
5. UI 任務：寫「手機手動測試步驟」給人類（你不能點手機），並列出 iOS／Android 各要看什麼。
6. 更新 `PROGRESS.md`：完成項、決策、已知問題、下一步、需要人類做的事。
7. 文件互相矛盾或需求不清 → 寫進 PROGRESS.md「待人類決定」並停下來問。不要自己改產品決策。

## 硬性規則

### Expo Go 相容（M0–M6 全程）
- 團隊用手機上的 **Expo Go** 測試（iPhone 也免費）。M6 前只能用 Expo Go 內建的原生模組（Expo 文件標示 *Included in Expo Go*）。
- 需要自訂原生碼的功能（HealthKit、Health Connect、主畫面小工具、自動人臉偵測…）一律寫成 adapter 放到 M7，Expo Go 裡自動退回替代實作。判斷：`Constants.executionEnvironment === ExecutionEnvironment.StoreClient`（expo-constants）。
- 新增套件前先確認 Expo Go 可用；不確定就問。

### 機密與隱私
- App 內只允許 `EXPO_PUBLIC_SUPABASE_URL`、`EXPO_PUBLIC_SUPABASE_ANON_KEY`（新版 Dashboard 叫 publishable key，本來就公開、靠 RLS 保護）、`EXPO_PUBLIC_DEMO_MODE`。
- AI 金鑰只放 Supabase secrets；絕不進 App、不進 git、不要請人類貼在對話裡。**不要讀取或印出 `.env`**；要新變數就改 `.env.example` 並告訴人類。
- 每張表都開 RLS。**身高、體重、BMI 只有本人能讀**；好友只看得到頭像、暱稱、等級、他選擇公開的動態、膨脹狀態（可關）。別人看到的角色一律畫 `normal` 體型（真實體型會洩漏 BMI 分級）。
- 位置：DB trigger 強制模糊到約 300 公尺、只給好友、預設關閉、60 分鐘自動失效；陌生人永遠看不到彼此位置。
- 影響 EXP／債／等級／任務狀態的欄位只能由伺服器寫（Edge Function 或 RPC）。App 只送「意圖」。

### 健康安全（不可妥協，細節見 docs/03）
- BMI、理想體重、熱量預算一律用 `src/domain/rules.ts` 計算，**不交給 AI**。分級用衛福部國健署成人標準。
- 目標體重不得低於 BMI 18.5；**BMI < 18.5 或未滿 18 歲 → 能量模式：不開減重、餐點不產生債**。
- 熱量建議 ≥ max(BMR, 1200)；不准出現「不吃」「少吃一餐」「餓一下」等建議；不稱讚吃很少；不做「吃了 X 要跑 Y 公里抵銷」的換算。
- 債有上限（單餐 6、單日新增 10、總額 15）且每天 04:00 自動減半；任務自選、可延後一次、進度可累積；**不做閃爍紅色警報**。
- AI 辨識結果一律標「估計值」，使用者 3 次點擊內可修正。
- 例外：S03 蘋果角色跟 BMI 連動（含果核、表情隨 BMI），是人類 2026-12-07 的決定（PRD S03、docs/03 §9-13），不要改回；其他畫面照上面規則。

### 程式風格
- TypeScript strict，禁止 `any`；路徑別名 `@/` → `src/`。
- UI 文字全放 `src/i18n/zh-TW.ts`（繁體中文）；程式識別字用英文。
- 樣式用 `StyleSheet` + `src/theme/tokens.ts`，不寫死顏色與數字。
- 畫面不直接呼叫 supabase：一律經過 `src/data/repos/`（Supabase 與 Demo 兩種實作同一介面）。
- 純邏輯放 `src/domain/`，不可 import React Native；`rules.ts` 單檔、零 import（要複製給 Edge Function 用）。
- 觸控目標 ≥ 44pt；圖示按鈕必有 `accessibilityLabel`；支援系統字級放大不破版。

### Demo 模式（期末保命符）
- `EXPO_PUBLIC_DEMO_MODE=1`：不連網也能跑完整流程（本機假資料、假 AI 結果、假步數、可加速倒數）。
- 每個里程碑結束時 Demo 模式都必須能跑。

## 先問再做
新增付費服務／破壞性 migration（drop、改型別）／加入需原生碼的套件／改導覽結構或 docs 裡的產品決策／刪除檔案／降低任何隱私或健康安全規則。

## Expo 官方 skills
預期已安裝官方 plugin（`/plugin install expo@claude-plugins-official`，內含 Expo MCP）。Expo 問題優先用它的 skills（expo-router、expo-native-ui、expo-animation、expo-upgrade、eas-app-stores…）與官方文件（網址加 `.md` 可取 Markdown）。不要憑記憶寫過時的 Expo／React Native API。
