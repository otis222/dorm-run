---
description: 用獨立審查員檢查健康安全與隱私（每個里程碑收尾必跑）
argument-hint: <比較範圍，例如 m1-done..HEAD；留空＝最近的 m*-done tag 到現在>
---
請用 `safety-reviewer` subagent 審查這段變更：$ARGUMENTS（留空時用最近一個 `m*-done` tag 到 HEAD）。

審查依據：`docs/03_GAME_RULES_遊戲規則與健康計算.md` §9、`CLAUDE.md` 的「機密與隱私」「健康安全」、`docs/04_DESIGN_視覺與素材規格.md` §6 禁用詞與 §7.2。

把結果整理成 🚫 必須修正／⚠️ 建議修正／✅ 已確認。🚫 的項目逐一修好（每項一個 commit），修完再跑一次審查，最後把結果摘要寫進 `PROGRESS.md`。
