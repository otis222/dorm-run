---
description: 開始或繼續一個里程碑（例：/milestone M2）
argument-hint: <M0~M7>
---
開始或繼續里程碑 $ARGUMENTS。

1. 讀 `PROGRESS.md`，再讀 `docs/05_ROADMAP_里程碑.md` 裡 $ARGUMENTS 的任務、驗收條件、人類待辦。
2. 只讀這些任務需要的段落（PRD 對應的畫面編號、ARCHITECTURE、GAME_RULES、DESIGN）；需要時看 `docs/sketches/` 的原圖。
3. 先輸出計畫：任務順序、每個任務要新增／修改的檔案、風險、需要人類提供的東西（素材、設定、金鑰）。**停下來等我確認。**
4. 確認後依序做。每個任務：實作 → `npm run typecheck && npm run lint && npm test`（動到 SQL 再加 `npm run test:rls`）→ commit（`feat(範圍): 說明 [T編號]`）→ 更新 `PROGRESS.md`。
5. 每個 UI 任務最後附「手機手動測試步驟」，分別寫 iPhone 與 Android 要看什麼。
6. 全部完成後，逐條對照驗收條件自查，列出未達成的項目，並提醒我執行 `/safety-review`。
