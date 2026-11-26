---
description: 回報並修正手機上發現的問題
argument-hint: <裝置／畫面編號／步驟／看到什麼／預期什麼>
---
問題回報：$ARGUMENTS

1. 先重述問題，列出 2–3 個可能原因，不要直接改程式。
2. 找根因：讀相關程式，必要時加最少量的 log，或先寫一個能重現問題的測試。
3. 修正，並補一個防止再犯的測試（純邏輯用 jest；權限問題加進 `supabase/tests/rls_test.mjs`）。
4. 跑 `npm run typecheck && npm run lint && npm test`；更新 `PROGRESS.md` 的「已知問題」與「完成紀錄」。
5. 告訴我在手機上怎麼確認修好了（iPhone／Android 分開寫）。
