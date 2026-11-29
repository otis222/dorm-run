# 交接：Claude 額度不足期間，剩下的工作交給 Gemini／Codex

> 2026-11-29。M0–M4 基本版、角色 v3（整隻斜側面公仔）都已完成並 commit。下面的任務單每張都能**單獨**交給一個 agent 做。
> 規則照 [AGENTS.md](../../AGENTS.md)（agent 不碰 git、不刪檔、只改任務單列的檔案）；任務單裡寫的「可以改」就是例外授權。

## 怎麼交

1. 用 Antigravity（Gemini）或 Codex 開這個資料夾 `H:\dorm-run-agent-kit\dorm-run-agent-kit`。
2. 跟它說：「請先讀 `AGENTS.md`，再照 `docs/handoff/<任務單>.md` 做，做完照 AGENTS.md 最後的格式回報。」
3. 一次只交一張；同一時間不要讓兩個 agent 改同一批檔案。

## 做完之後（Claude 不在時由你做）

1. 看回報，跑 `npm run typecheck && npm run lint && npm test`（任務動到 `supabase/` 再加 `npm run test:rls`）。全過才收。
2. 照回報的「手機手動測試步驟」用 Expo Go 看一次。
3. 沒問題就 commit（訊息照 Conventional Commits，例：`feat(social): QR code add friend [T4.1]`），並在 `PROGRESS.md` 的「交接任務」把那一張打勾。
4. 不確定、有爭議、回報說「需要 Claude 決定」的 → 先不要 commit，等 Claude 有額度再看。

## 任務單（建議順序）

| 代號 | 給誰 | 內容 | 動到伺服器？ |
|---|---|---|---|
| [R1](R1_安全審查.md) | Gemini 或 Codex | M1–M4 健康安全與隱私審查（**只讀不改**，列出問題） | 否 |
| [G1](G1_QR加好友.md) | Gemini | S22 加好友：我的 QR Code＋掃描加好友 | 否（要加 1 個套件） |
| [G2](G2_留言貼圖.md) | Gemini | 留言貼圖＋吐槽貼圖要對方「放飛」才能用 | 是（0007 migration） |
| [G3](G3_我的身體資料完整版.md) | Gemini | 「我的」改身高／模式／目標、體型進化動畫、每週量體重提醒 | 否 |
| [G4](G4_檢舉貼文.md) | Gemini | 動態牆檢舉貼文＋檢舉後可封鎖 | 否（用既有 reports 表） |
| [A1](A1_非角色素材3D化.md) | Codex（畫圖）＋你 | 小精靈、蘋果、台座、跟練動作卡改成 3D 公仔畫風 | 否 |

## 等 Claude 有額度再做（需要架構或伺服器判斷）

- 動態牆上的「揪他一起動」（要改 `feed_page` 與 Edge Function `respondInvite` 的方向）。
- M5：雷達（S20 位置分享）、動友與揪團（S18／S19）、證明影音（S13）、成就與衣櫃。
- M6：升級 Lottie、Demo 劇本一鍵載入、APK 建置、素材壓縮與字體子集化。
- Supabase 實測（人類建好專案、`db push`、部署 `game` 函式之後）。
