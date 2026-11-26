# PROGRESS

> Claude Code：每次開工先讀這份；每完成一個任務就更新（新的紀錄寫在最上面）。人類也可以直接改「待人類決定」與「人類待辦」。

## 現況
- 目前里程碑：**M0（程式完成，等手機驗收）**
- Expo SDK：**58**（expo 58.0.26、React Native 0.88.1、expo-router 58）。技術負責人用 Android；iPhone 組員需確認 App Store 的 Expo Go 已是 SDK 58
- Demo 模式：可用（`EXPO_PUBLIC_DEMO_MODE=1`：Demo 登入 → 略過開場 → 5 個 tab → 登出／重置）
- 最後更新：2026-11-26（M0 T0.1–T0.6）

## 待人類決定
- [ ] App 正式名稱與 Logo（暫名「圍觀跑操場」）
- [ ] 期末發表確切日期（用來調整 ROADMAP 週次）
- [ ] 是否購買 Apple Developer Program（影響 iPhone dev build／TestFlight，M7 才需要）
- [ ] 視覺模型供應商（預設 Gemini；可改 Claude、OpenAI）
- [ ] 美術、UI、研究三個角色由誰負責

## 人類待辦
- [ ] 建 GitHub repo、Expo 帳號、Supabase 專案（東京或新加坡）
- [ ] 建 `.env`：先複製 `.env.example`（裡面已是 `EXPO_PUBLIC_DEMO_MODE=1`）；之後有 Supabase 再填 URL／anon key、改成 0。沒有 `.env` 時 App 會顯示「還沒設定 Supabase」
- [ ] `npx supabase login`、`npx supabase link`
- [ ] Supabase Authentication 關閉 email 確認
- [x] 回報手機 Expo Go 支援的 SDK 版本 → Android，採 SDK 58（Play 商店版若還不是 58，可到 expo.dev/go 安裝 SDK 58 的 Expo Go）
- [ ] M0 手機驗收：Android（Expo Go）跑一次下方「M0 手機測試步驟」；有 iPhone 的組員也跑一次
- [ ] Claude Code 安裝 Expo plugin：`/plugin install expo@claude-plugins-official`

## 里程碑
| 里程碑 | 狀態 | 完成日 | 備註 |
|---|---|---|---|
| M0 骨架 | 🟨 待手機驗收 | | 程式與自動測試完成；web 預覽與 Android bundle 已驗證 |
| M1 開場＋角色 | ⬜ | | |
| M2 主頁＋任務＋步數 | ⬜ | | |
| M3 拍照 AI＋紀錄 | ⬜ | | |
| M4 社交 | ⬜ | | |
| M5 動友＋雷達＋證明 | ⬜ | | |
| M6 打磨＋Demo＋建置 | ⬜ | | |
| M7 延伸 | ⬜ | | 期末後 |

## 完成紀錄（新的在上）
<!-- 範例：- 2026-12-01 T0.1 建立專案（SDK 58、NativeTabs）commit abc1234 -->
- 2026-11-26 T0.6 AuthGate（Stack.Protected＋redirectTo）、(auth)／(onboarding)／(tabs)、5 個 NativeTabs 占位頁 commit ed42633
- 2026-11-26 T0.5 Repos 介面（auth／profile／body／game）＋Demo（AsyncStorage）／Supabase 實作、進入判斷 commit 60093da
- 2026-11-26 T0.4 supabase init、0001_init＋0002_cron、RLS 測試 68/68、lib/supabase.ts commit 9235750
- 2026-11-26 T0.3 目錄骨架、tokens（含對比度測試）、zh-TW、UI 元件 7 個 commit 25d3336
- 2026-11-26 T0.2 TS strict、ESLint＋Prettier、jest-expo、scripts（typecheck／lint／test／test:rls／sync:rules） commit 2336f97
- 2026-11-26 T0.1 Expo SDK 58 專案、app.json（圍觀跑操場／dorm-run／dormrun／com.group15.dormrun）、git init commit 6b9779e

## 手機測試結果
<!-- 範例：- 2026-12-06 M1｜iPhone 15（Expo Go）✅｜Pixel 8（Expo Go）⚠️ S03 滑桿在大字級時重疊 -->

## 已知問題
- web 預覽時 NativeTabs 的 tab 列畫在上方、蓋住大標題；web 不是目標平台，手機上是原生底部 tab，先不處理
- 主頁 EXP 進度條目前固定 0%（升級門檻公式在 M2 T2.1 才做）
- `(onboarding)/intro` 的「先進主頁看看（Demo）」只在 Demo 模式出現，M1 做完 S02–S06 後移除；Supabase 模式在 M1 前到不了主頁（正常）
- Supabase 模式尚未實測（等人類建專案、填 `.env`）；`0002_cron.sql` 本機略過，推上 Supabase 前要先啟用 Cron
- `supabase/config.jsonc` 保留 `supabase init` 預設值（project_id 為資料夾名），沒有改

## M0 手機測試步驟
1. 專案根目錄：`Copy-Item .env.example .env`（Demo 模式）→ `npm run start`
2. **Android**：Expo Go 掃 QR。要看：啟動畫面是奶油色 → 「歡迎來到圍觀跑操場」→ 按「用 Demo 帳號進入」→「角色誕生前的準備」→ 按「先進主頁看看（Demo）」→ 底部 5 個 tab（主頁、紀錄、雷達、好友、我的）都有 Material 圖示、可切換；主頁卡片顯示「我 Lv.1」、健康值 70、「目前欠 0 點」；好友頁的分段控制可切換（有觸覺回饋）；系統返回鍵不會回到登入頁
3. **iPhone**：同上，另外確認 tab 圖示是 SF Symbols、選中時變實心；大標題沒被瀏海遮住
4. 「我的」→ 登出 → 回到登入頁；重新進入後按「重置 Demo 資料」→ 回到登入頁、要重新略過開場
5. 系統字級調到最大：按鈕文字不被截掉
6. 關掉 App 再開：Demo 登入狀態仍保留（AsyncStorage）

## 下一步
- 人類：照「M0 手機測試步驟」驗收 M0，結果寫進「手機測試結果」；建 GitHub repo 並 push
- M1：`/milestone M1`（T1.1 rules.ts 身體計算＋測試數據 → S01–S06）

## 決策紀錄
- 2026-11-26：技術棧 Expo＋Supabase；iOS 風格為主、Android 同步（docs/02 §2）
- 2026-11-26：依中期研究調整 8 項設計（docs/01 §4）；健康安全守則（docs/03 §9）
- 2026-11-26：M0–M6 只用 Expo Go 內建模組；HealthKit／Health Connect／小工具延到 M7
- 2026-11-26：採 Expo SDK 58（npm latest；技術負責人用 Android，可從 expo.dev/go 裝對應 Expo Go）
- 2026-11-26：路由維持 docs/02 §4 的根目錄 `app/`（SDK 58 模板預設是 `src/app/`，未採用）；未搬入模板的 AGENTS.md 與範例元件
- 2026-11-26：Reanimated shared value 用 `.get()／.set()`（React Compiler 的 lint 規則不允許直接改 `.value`）
- 2026-11-26：Repos 先只定義 auth／profile／body／game；meals、social、events、presence、activity 在 M2–M5 各自加入
- 2026-11-26：`supabase/tests/rls_test.mjs` 與 docs/reference 保持一致，不套 ESLint／Prettier
