# AGENTS.md — 給 Gemini、Codex 等其他 AI agent 的共用守則

> 本專案（dorm-run，Expo App）由 Claude 負責架構與整合，畫面、動畫、Demo 假資料、測試等工作會交給其他 agent。
> 你收到的會是一張**任務單**（`docs/handoff/<代號>.md`，舊的在 `art-work/handoff/tasks/`）。**只做任務單寫的範圍**（任務單寫「只讀不改」就真的不要改檔），做完照最後的格式回報；由人類（或 Claude 有額度時）檢查、commit。
> 專案規則以 [CLAUDE.md](CLAUDE.md) 的「硬性規則」為準，下面只列重點和你跟 Claude 不同的地方。生圖任務另見 [docs/06_ART_AGENT_生圖代理指南.md](docs/06_ART_AGENT_生圖代理指南.md)。

## 開工前
1. 讀任務單，再讀 [PROGRESS.md](PROGRESS.md) 的「現況」（不用全讀）和任務單指定的文件段落（`docs/01` 畫面規格、`docs/04` 視覺規格…）。
2. 先看同類的既有程式照著寫（例如做新畫面就先看 `app/` 裡現有的畫面、`src/components/`、`src/features/`）。
3. 看不懂、文件互相矛盾、需要改產品決策 → **停下來寫在回報裡問**，不要自己決定。

## 絕對不要做
- **不要動 git**：不 `add`、`commit`、`push`、`stash`、`reset`、`checkout`、`clean`、不切分支。這個資料夾可能同時有 Claude 在改別的檔案，這些指令會毀掉別人的進度。
- **不要刪檔、不要改任務單沒列的檔案**；不要對整個專案跑格式化（`prettier --write .`），只格式化你改的檔。
- **不要加套件**（除非任務單明寫）。真的需要就在回報裡提，由 Claude 判斷能不能在 Expo Go 跑。允許時一律用 `npx expo install <pkg>`。
- **不要讀取或印出 `.env`**，不要把任何金鑰寫進程式或回報。需要新環境變數就改 `.env.example` 並在回報說明。
- **以下只有 Claude 能改**（任務單明寫才例外）：
  - `supabase/**`（資料表、RLS、RPC、Edge Function）
  - `src/domain/rules.ts`（健康計算與安全規則）
  - `src/data/repos/types.ts`（repo 介面）
  - 導覽結構（`app/_layout.tsx`、分頁設定）、`package.json`
  - `CLAUDE.md`、`AGENTS.md`、`PROGRESS.md`、`docs/**`

## 寫程式的規則
- TypeScript strict，禁止 `any`；路徑別名 `@/` → `src/`。
- 畫面**不直接呼叫 supabase**：一律經過 `src/data/repos/`（Supabase 與 Demo 兩種實作、同一介面）。介面不夠用 → 回報，請 Claude 加。
- **Demo 模式必須能跑**（`EXPO_PUBLIC_DEMO_MODE=1`）：新功能要有 Demo 實作與假資料，不連網也能走完整流程。
- UI 文字全放 `src/i18n/zh-TW.ts`（繁體中文、台灣用語）；程式識別字用英文。
- 樣式用 `StyleSheet` + `src/theme/tokens.ts`，不寫死顏色與數字。
- 純邏輯放 `src/domain/`（不可 import React Native），而且要有 jest 測試。
- 觸控目標 ≥ 44pt；圖示按鈕一定要有 `accessibilityLabel`；系統字級放大不破版。
- 動畫用 react-native-reanimated（shared value 用 `.get()`／`.set()`），並尊重「減少動態」。
- 影響 EXP、債、等級、任務狀態的資料只能由伺服器寫；App 只送「意圖」（呼叫 repo 的方法）。

## 健康與隱私（不可妥協）
- BMI、理想體重、熱量一律用 `src/domain/rules.ts` 算，不要自己寫公式。
- 文案與功能都**不准**：建議「不吃」「少吃一餐」「餓一下」；稱讚吃很少；做「吃了 X 要跑 Y 公里抵銷」的換算；用閃爍的紅色警報。圓滾滾的角色要可愛，不能醜化或羞辱。
- AI 辨識的熱量一律標「估計」。
- 身高、體重、BMI 只有本人看得到；**別人看到的角色一律畫 `normal` 體型**（`Avatar` 的 `viewer="friend"`）。
- 位置只給好友、模糊到約 300 公尺、預設關閉、60 分鐘失效；陌生人永遠看不到。

## 做完
1. 跑 `npm run typecheck && npm run lint && npm test`。失敗的地方如果不在你改的檔案裡（可能是別人正在改），不要去修，寫進回報。
2. 照下面格式回報（用繁體中文）：

```text
## 回報：<任務代號>
1. 改了哪些檔：新增 …／修改 …
2. 做了什麼、怎麼確認的：
3. typecheck／lint／test：通過／失敗（附錯誤訊息）
4. 手機手動測試步驟：要點哪裡、預期看到什麼；iPhone、Android 各要注意什麼
5. 沒做完、有疑問、需要 Claude 或人類決定的事：
```
