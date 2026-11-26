# PROGRESS

> Claude Code：每次開工先讀這份；每完成一個任務就更新（新的紀錄寫在最上面）。人類也可以直接改「待人類決定」與「人類待辦」。

## 現況
- 目前里程碑：**M1（程式完成，等手機驗收＋/safety-review）**；M0 也還沒手機驗收
- Expo SDK：**58**（expo 58.0.26、React Native 0.88.1、expo-router 58）。技術負責人用 Android；iPhone 組員需確認 App Store 的 Expo Go 已是 SDK 58
- Demo 模式：可用（`EXPO_PUBLIC_DEMO_MODE=1`：註冊／示範帳號 → S02–S06 完整開場 → 主頁看到自己的角色 → 登出再登入回到同一個角色）
- 最後更新：2026-11-26（M1 T1.1–T1.7）

## 待人類決定
- [ ] App 正式名稱與 Logo（暫名「圍觀跑操場」）
- [ ] 期末發表確切日期（用來調整 ROADMAP 週次）
- [ ] 是否購買 Apple Developer Program（影響 iPhone dev build／TestFlight，M7 才需要）
- [ ] 視覺模型供應商（預設 Gemini；可改 Claude、OpenAI）
- [ ] 美術、UI、研究三個角色由誰負責

## 人類待辦
- [ ] 執行 `/safety-review`（M1 動到體重、BMI、目標、文案，里程碑收尾必跑）
- [ ] M0＋M1 手機驗收：照下方「M1 手機測試步驟」在 Android（Expo Go）跑一次；有 iPhone 的組員也跑一次，結果寫進「手機測試結果」
- [ ] 美術：角色圖層 v1、小精靈、蘋果 3 態（檔名照 docs/04 §7；直接同名覆蓋 `assets/avatar|sprite|apple/` 裡的占位圖即可，不用改程式）
- [ ] 建 GitHub repo、Expo 帳號、Supabase 專案（東京或新加坡）
- [ ] 建 `.env`：先複製 `.env.example`（裡面已是 `EXPO_PUBLIC_DEMO_MODE=1`）；之後有 Supabase 再填 URL／anon key、改成 0。沒有 `.env` 時 App 會顯示「還沒設定 Supabase」
- [ ] `npx supabase login`、`npx supabase link`、`npx supabase db push`（推之前先在 Dashboard 啟用 Cron）
- [ ] Supabase Authentication 關閉 email 確認（S01 註冊後才會直接登入）
- [x] 回報手機 Expo Go 支援的 SDK 版本 → Android，採 SDK 58（Play 商店版若還不是 58，可到 expo.dev/go 安裝 SDK 58 的 Expo Go）
- [ ] Claude Code 安裝 Expo plugin：`/plugin install expo@claude-plugins-official`

## 里程碑
| 里程碑 | 狀態 | 完成日 | 備註 |
|---|---|---|---|
| M0 骨架 | 🟨 待手機驗收 | | 程式與自動測試完成；web 預覽與 Android bundle 已驗證 |
| M1 開場＋角色 | 🟨 待手機驗收＋safety-review | | S01–S06 完成；web 預覽（手機尺寸）跑通 Demo 全流程；Supabase 模式未實測 |
| M2 主頁＋任務＋步數 | ⬜ | | |
| M3 拍照 AI＋紀錄 | ⬜ | | |
| M4 社交 | ⬜ | | |
| M5 動友＋雷達＋證明 | ⬜ | | |
| M6 打磨＋Demo＋建置 | ⬜ | | |
| M7 延伸 | ⬜ | | 期末後 |

## 完成紀錄（新的在上）
<!-- 範例：- 2026-12-01 T0.1 建立專案（SDK 58、NativeTabs）commit abc1234 -->
- 2026-11-26 T1.7 S05 捏臉（右側圓鈕＋底部 sheet 即時頭像預覽、6 髮色、頭飾鎖定、隨機、Finish）＋S06 權限說明（相機→通知→動作；全拒也能用；完成時才寫入頭像）commit 1c70ca5
- 2026-11-26 T1.6 S04 BMI 結果（計算中 1 秒、國健署分級中性色、健康範圍、理想體重、模式、減重目標 ±0.5 夾在 [18.5×m², 目前體重]）commit bf31ab9
- 2026-11-26 T1.5 S03 身高體重（直向／橫向 ValueSlider、數值氣泡、每 cm／kg 觸覺、蘋果 3 態、點數字輸入、選填欄位）commit c38d011
- 2026-11-26 T1.4 S02 漸變開場（滑桿驅動體型／膨脹／氣色／背景、每 10% 觸覺、>90% 自動補滿＋光效、SlideToConfirm）commit 99654c9
- 2026-11-26 T1.3 S01 登入／註冊（註冊即建 profile、預設 ID、友善錯誤、Demo 示範帳號）＋補建 profile 頁＋開場續接路由 commit cd723ee
- 2026-11-26 T1.2 Avatar／AvatarHead／Sprite／AppleGauge＋72 張同名占位素材（scripts/gen-placeholders.mjs）commit fc623f7
- 2026-11-26 T1.1 rules.ts 身體計算＋docs/03 §10 測試數據 commit 7427a20
- 2026-11-26 T0.6 AuthGate（Stack.Protected＋redirectTo）、(auth)／(onboarding)／(tabs)、5 個 NativeTabs 占位頁 commit ed42633
- 2026-11-26 T0.5 Repos 介面（auth／profile／body／game）＋Demo（AsyncStorage）／Supabase 實作、進入判斷 commit 60093da
- 2026-11-26 T0.4 supabase init、0001_init＋0002_cron、RLS 測試 68/68、lib/supabase.ts commit 9235750
- 2026-11-26 T0.3 目錄骨架、tokens（含對比度測試）、zh-TW、UI 元件 7 個 commit 25d3336
- 2026-11-26 T0.2 TS strict、ESLint＋Prettier、jest-expo、scripts（typecheck／lint／test／test:rls／sync:rules） commit 2336f97
- 2026-11-26 T0.1 Expo SDK 58 專案、app.json（圍觀跑操場／dorm-run／dormrun／com.group15.dormrun）、git init commit 6b9779e

## 手機測試結果
<!-- 範例：- 2026-12-06 M1｜iPhone 15（Expo Go）✅｜Pixel 8（Expo Go）⚠️ S03 滑桿在大字級時重疊 -->

## M1 驗收自查
- [x] fixtures 全過：docs/03 §10 BMI／目標 6 列、BMR／預算 4 列、minTarget、未滿 18 歲（`npm test` 68 項）
- [x] 身體資料只有本人讀得到：body_profiles／weight_logs 的 RLS 情境在 `npm run test:rls`（68/68）；好友看到的角色一律 `body_normal`（Avatar viewer='friend'、AvatarHead）
- [x] Demo 模式從頭跑得完（web 手機尺寸）：註冊 → S02 → S03 → S04 → S05 → S06 → 主頁 → 登出 → 登入回到同一個角色
- [ ] 新帳號 2 分鐘內完成開場：web 上約 1 分鐘，**待手機實測**
- [ ] 註冊 → 登出 → 登入回到同一個角色（**Supabase 模式**）、密碼錯誤不閃退：待 Supabase 專案建好實測
- [ ] 觸覺回饋、手勢手感、系統字級最大、減少動態：只能手機測

## M1 手機測試步驟
1. 專案根目錄：`Copy-Item .env.example .env`（Demo 模式）→ `npm run start` → Expo Go 掃 QR
2. **S01**：預設在「註冊」；空白直接按「建立帳號」→ 三個欄位都出現 ⚠︎ 提示（不是紅字）。填暱稱、任意 Email、6 碼以上密碼 → 進 S02
3. **S02**：灰暖背景、角色圓滾滾有黑眼圈；拖滑桿 → 角色變標準、背景變亮，每 10% 震一下。放手超過 90% 會自動補滿並出現黃色光圈 →「Are you ready?」由淡變清楚 → 往右滑到底 → S03。右上「略過」也能進 S03
4. **S03**：左側直向身高、下方橫向體重，拖曳時每 1 cm／1 kg 震一下、氣泡數字跟著動；體重拉高 → 蘋果變「咬一口」再變「完整大蘋果」。點下方數字可直接輸入（輸入 250 會提示範圍）。展開「讓建議更準」選性別、出生年、活動量 → START
5. **S04**：先「計算中…」約 1 秒；BMI、分級（米色膠囊，不是紅色）、健康範圍、理想體重。試三組：165/58（維持，可改減重，目標不會高於 58）、165/80（建議減重、目標 72.0）、160/45（只有能量模式）；出生年填 2010 → 只有能量模式
6. **S05**：右側 7 顆圓鈕 → 底部 sheet 有頭像預覽可選；髮色 6 種；頭飾只有「無」＋鎖定說明；🎲 隨機；Finish
7. **S06**：按「好」→ 系統依序跳相機、通知、動作權限（**全部拒絕**也要能進主頁）；或按「之後再說」→ 主頁看到剛捏的角色
8. 中途關 App：在 S04 之後、S06 之前殺掉 App 再開 → 應回到 S05，剛選的外觀還在
9. 系統字級最大：S01 表單、S04 卡片、S06 清單不破版；開「減少動態」→ 小精靈不浮動
- **Android 要看**：系統返回鍵在 S02–S05 是回上一頁、不會回到登入頁；S03 兩個滑桿拖曳時頁面不會跟著捲動；S06 通知權限（Android 13+ 才會跳）
- **iPhone 要看**：S01 鍵盤不遮住按鈕；S03 直向滑桿與頁面捲動不打架；S06 動作與健身權限有跳出

## 已知問題
- web 預覽時 NativeTabs 的 tab 列畫在上方、蓋住大標題；web 不是目標平台，手機上是原生底部 tab，先不處理
- 主頁目前只是占位＋角色預覽；EXP 進度條固定 0%（升級門檻公式在 M2 T2.1）
- 角色、小精靈、蘋果都是程式產生的色塊占位圖，等美術交件同名覆蓋
- Supabase 模式尚未實測（等人類建專案、填 `.env`）；`0002_cron.sql` 本機略過，推上 Supabase 前要先啟用 Cron
- expo-notifications 在 Android Expo Go 裡不支援遠端推播（可能出現提示）；本專案只用本機通知，權限請求照常
- S06 的「好」在 web 上可能被瀏覽器擋，所以 web 只驗了「之後再說」路徑；「好」要手機測
- `supabase/config.jsonc` 保留 `supabase init` 預設值（project_id 為資料夾名），沒有改

## 下一步
- 人類：`/safety-review`；手機驗收 M0＋M1；美術開始交角色圖層
- M2：`/milestone M2`（T2.1 rules.ts 債／膨脹／EXP／等級 → 主頁、任務、計步、game 函式）

## 決策紀錄
- 2026-11-26：技術棧 Expo＋Supabase；iOS 風格為主、Android 同步（docs/02 §2）
- 2026-11-26：依中期研究調整 8 項設計（docs/01 §4）；健康安全守則（docs/03 §9）
- 2026-11-26：M0–M6 只用 Expo Go 內建模組；HealthKit／Health Connect／小工具延到 M7
- 2026-11-26：採 Expo SDK 58（npm latest；技術負責人用 Android，可從 expo.dev/go 裝對應 Expo Go）
- 2026-11-26：路由維持 docs/02 §4 的根目錄 `app/`（SDK 58 模板預設是 `src/app/`，未採用）；未搬入模板的 AGENTS.md 與範例元件
- 2026-11-26：Reanimated shared value 用 `.get()／.set()`（React Compiler 的 lint 規則不允許直接改 `.value`）
- 2026-11-26：Repos 先只定義 auth／profile／body／game；meals、social、events、presence、activity 在 M2–M5 各自加入
- 2026-11-26：`supabase/tests/rls_test.mjs` 與 docs/reference 保持一致，不套 ESLint／Prettier
- 2026-11-26（M1）：開場續接＝補 profile → S02（無身體資料）→ S05（無頭像）；`profiles.avatar` 為 `{}` 代表還沒捏臉；頭像只在 S06 完成時寫入，因此主頁要等 S06 才開放
- 2026-11-26（M1）：S01 註冊時同時建 profile（預設 ID＝Email 前綴＋4 位數字）；失敗就導到補建頁，暱稱預填
- 2026-11-26（M1）：Demo 的「註冊」＝全新的示範使用者（清掉本機角色與身體資料）；「登入」回到同一個角色
- 2026-11-26（M1）：手勢用 react-native-gesture-handler v3 的 hook API（`usePanGesture`＋`GestureDetector`）；自製 ValueSlider／SlideToConfirm（Expo Go 內建、可做直向與每格觸覺）
- 2026-11-26（M1）：減重目標初始值也夾在 [18.5×m², 目前體重]（健康體位改選減重時，理想體重可能高於目前體重）
- 2026-11-26（M1）：頭飾在開場只有「無」，其他 8 款等 M5 成就解鎖
