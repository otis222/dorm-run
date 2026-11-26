# 先看我｜第 15 組 App 製作規劃＋Claude Code 企畫書

這包是「重生之全宿舍都在圍觀我跑操場」App 的完整製作規劃，格式設計成**直接丟進專案資料夾給 Claude Code 照著做**。人看這份 README；Agent 看 `CLAUDE.md` 和 `docs/`。

```
CLAUDE.md                     Agent 每次開工自動讀的守則
PROGRESS.md                   進度紀錄（Agent 每完成任務就更新）
.env.example                  環境變數範本
.claude/commands/             自訂指令：/milestone、/bug、/art-drop、/safety-review
.claude/agents/               獨立審查員：safety-reviewer（健康安全＋隱私）
docs/01_PRD_產品需求.md         24 個畫面的規格（S01–S24）、研究依據、Demo 腳本
docs/02_ARCHITECTURE_技術架構.md Expo＋Supabase 架構、AI 辨識、計步、建置
docs/03_GAME_RULES_…          BMI／熱量／還債點／EXP 公式＋測試數據（已用獨立程式逐項驗算）
docs/04_DESIGN_視覺與素材規格.md  色票（已算對比度）、元件、動效、台詞庫、美術交件規格
docs/05_ROADMAP_里程碑.md       W0–W6 時程、M0–M7 任務與驗收、分工、風險、成本
docs/schema_draft.sql          資料表＋權限（已在 Postgres 跑過 68 個隱私情境測試）
docs/reference/rls_test.mjs    上面那 68 個測試
docs/sketches/                 5 張手繪稿（Agent 可以直接看圖）
```

---

## 一、製作規劃總覽（給全組看）

**技術選擇**：Expo（React Native）一份程式同時做 iOS 和 Android，設計照 iOS 風格。後端用 Supabase（帳號、資料庫、照片、AI 辨識的伺服器程式）。不需要 Mac：大家手機裝 **Expo Go** 掃 QR 就能試玩（iPhone 也免費）。

**期末範圍（P0）**：登入 → 漸變開場 → 身高體重（蘋果）→ BMI → 捏臉 → 主頁 → 拍照 AI 辨識 → 小精靈反應＋角色膨脹 → 選還債任務 → 還債 → 消風升級；紀錄週曆；好友、動態牆、排行榜、我的。
**排進時程但可延（P1）**：5 秒證明影音遮臉、升級特效、動友揪團、地圖雷達、收件匣、成就造型。
**已依 11/25 定案刪除**：早餐組合建議、20:00 來電警告／大人模式、折價券、模式切換。

**依研究結果建議調整的 5 件事**（細節在 PRD §4）
1. 開場不寫「胖、醜、fat/ugly」，改「沒精神 → 有活力」，胖的狀態畫成可愛圓滾——受訪者說「變胖動畫要有警覺但不可過醜」。
2. 稿上 158 cm 的「理想體重 45 kg」其實是 BMI 18.0（過輕）；改用國健署標準：理想＝22 × 身高²（54.9 kg）。補充稿的「KPI 26 適中」應該是 BMI，26 屬「過重」，用公式算、不用 AI。
3. 12 小時倒數改成 3／6／12／24 小時自選＋可延後一次，拿掉閃爍警報——A、B 覺得 12 小時太逼人，紅字警報會讓人想刪 App。
4. Level 由行為累積、不由體重決定；好友看到的角色一律是標準體型——否則好友能從等級或體型反推體重。
5. 好友牆的 ⚠ 改成 🏃「還債中」＋「揪他一起動」；膨脹榜改成自願加入，預設榜單是「還債王」。

**時程**（以期末發表約 1/11–1/15 倒推）

| 週 | 日期 | 做完什麼 |
|---|---|---|
| W0 | 11/26–11/29 | 專案骨架、帳號、色票與角色風格定稿 |
| W1 | 11/30–12/6 | 開場、身高體重、BMI、捏臉 |
| W2 | 12/7–12/13 | 主頁、還債任務、計步 |
| W3 | 12/14–12/20 | 拍照 AI、紀錄頁 ＋ 第一輪使用者測試 |
| W4 | 12/21–12/27 | 好友、動態牆、排行、我的 |
| W5 | 12/28–1/3 | 動友、雷達、證明影音 ＋ 第二輪使用者測試 |
| W6 | 1/4–1/10 | 打磨、Demo 彩排、Android 安裝檔 |

**分工**：技術（操作 Claude Code）｜角色美術｜UI／視覺｜研究／企劃／測試。每個人每週要交什麼在 ROADMAP §0、§1；美術交件規格在 DESIGN §7。

**費用**：期末前可以 0 元（Expo、Supabase、AI API 都用免費方案）。只有想在 iPhone 裝「非 Expo Go」版本或用 TestFlight 時，才需要 Apple Developer Program（US$99／年）。

---

## 二、開工前準備（技術負責人）

- [ ] 電腦：Node.js（SDK 58 需要 22.13 以上或 24.3 以上）、Git、Claude Code
- [ ] 帳號：GitHub、[expo.dev](https://expo.dev)、[supabase.com](https://supabase.com)、視覺模型 API（預設 Google AI Studio 的 Gemini API）
- [ ] 全組手機安裝 **Expo Go**，確認它支援的 SDK 版本（57 或 58；版本不合時 Expo Go 掃碼會直接提示）
- [ ] Supabase 建專案（區域選東京或新加坡）→ Authentication 設定裡關閉 email 確認（Demo 才不會卡在收信）

## 三、第一次開工

1. 建一個空資料夾當專案根目錄，把這包解壓縮進去，`git init`。
2. 在資料夾裡啟動 `claude`。
3. 安裝 Expo 官方 plugin（讓 Agent 用最新的 Expo 寫法）：
   ```
   /plugin install expo@claude-plugins-official
   ```
4. 貼上第一句：
   ```
   請先讀 CLAUDE.md、PROGRESS.md，再讀 docs/05_ROADMAP_里程碑.md 的 M0。
   用 plan mode 規劃 M0：列出你會建立／修改的檔案，以及需要我先完成的事
   （帳號、.env、Expo Go 的 SDK 版本）。等我確認後再開始，每完成一個任務就 commit 並更新 PROGRESS.md。
   ```
5. 之後每個里程碑用 `/milestone M1`、`/milestone M2`…；手機上發現問題用 `/bug`；美術交件用 `/art-drop`；里程碑收尾跑 `/safety-review`。

## 四、金鑰怎麼給（重要）

- `.env` 自己用編輯器填（照 `.env.example`），**不要貼進 Claude Code 對話**。
- AI 金鑰只放 Supabase：在終端機自己執行
  `npx supabase secrets set GEMINI_API_KEY=你的金鑰`（其他變數見 ARCHITECTURE §5）。
- Supabase 的 anon／publishable key 本來就是公開用的，可以放 `.env`；service_role／secret key **絕對不要**放進 App 或 git。

## 五、手機測試

- 開發中：`npm run start` → 手機 Expo Go 掃 QR。iPhone 和 Android 都能免費測。
- Android 安裝檔：`eas build -p android --profile preview` → 拿到 APK 連結直接裝。
- Demo 保命：`.env` 設 `EXPO_PUBLIC_DEMO_MODE=1`，不連網也能跑完整流程（假資料、假 AI、可加速步數）。

## 六、常見問題

- **Expo Go 說 SDK 不相容**：商店版 Expo Go 一次只支援一個 SDK。叫 Agent 用 `expo-upgrade` skill 升級專案到 Expo Go 的版本。
- **Supabase 連不上**：免費專案一週沒活動會自動暫停，到 Dashboard 按 Resume。Demo 前一天記得打開一次。
- **想接 Apple 健康／Android Health Connect**：那是 M7，需要 dev build；iPhone 沒有 Mac 的話要付費開發者帳號。
- **Agent 想改產品決策**：CLAUDE.md 規定它要先問。照 PRD 和研究依據判斷，有改就請它更新文件。
