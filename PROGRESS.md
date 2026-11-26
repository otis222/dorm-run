# PROGRESS

> Claude Code：每次開工先讀這份；每完成一個任務就更新（新的紀錄寫在最上面）。人類也可以直接改「待人類決定」與「人類待辦」。

## 現況
- 目前里程碑：**M0（尚未開始）**
- Expo SDK：（M0 填入，需與手機 Expo Go 一致）
- Demo 模式：（M0 後填「可用／不可用」）
- 最後更新：2026-11-26（企畫書建立）

## 待人類決定
- [ ] App 正式名稱與 Logo（暫名「圍觀跑操場」）
- [ ] 期末發表確切日期（用來調整 ROADMAP 週次）
- [ ] 是否購買 Apple Developer Program（影響 iPhone dev build／TestFlight，M7 才需要）
- [ ] 視覺模型供應商（預設 Gemini；可改 Claude、OpenAI）
- [ ] 美術、UI、研究三個角色由誰負責

## 人類待辦
- [ ] 建 GitHub repo、Expo 帳號、Supabase 專案（東京或新加坡）
- [ ] 填 `.env`（照 `.env.example`）
- [ ] `npx supabase login`、`npx supabase link`
- [ ] Supabase Authentication 關閉 email 確認
- [ ] 回報手機 Expo Go 支援的 SDK 版本
- [ ] Claude Code 安裝 Expo plugin：`/plugin install expo@claude-plugins-official`

## 里程碑
| 里程碑 | 狀態 | 完成日 | 備註 |
|---|---|---|---|
| M0 骨架 | ⬜ 未開始 | | |
| M1 開場＋角色 | ⬜ | | |
| M2 主頁＋任務＋步數 | ⬜ | | |
| M3 拍照 AI＋紀錄 | ⬜ | | |
| M4 社交 | ⬜ | | |
| M5 動友＋雷達＋證明 | ⬜ | | |
| M6 打磨＋Demo＋建置 | ⬜ | | |
| M7 延伸 | ⬜ | | 期末後 |

## 完成紀錄（新的在上）
<!-- 範例：- 2026-12-01 T0.1 建立專案（SDK 58、NativeTabs）commit abc1234 -->

## 手機測試結果
<!-- 範例：- 2026-12-06 M1｜iPhone 15（Expo Go）✅｜Pixel 8（Expo Go）⚠️ S03 滑桿在大字級時重疊 -->

## 已知問題

## 下一步
- M0：T0.1 建立專案（先等人類回報 Expo Go 的 SDK 版本）

## 決策紀錄
- 2026-11-26：技術棧 Expo＋Supabase；iOS 風格為主、Android 同步（docs/02 §2）
- 2026-11-26：依中期研究調整 8 項設計（docs/01 §4）；健康安全守則（docs/03 §9）
- 2026-11-26：M0–M6 只用 Expo Go 內建模組；HealthKit／Health Connect／小工具延到 M7
