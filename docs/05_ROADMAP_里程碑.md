# 05 ROADMAP｜里程碑、任務、分工

> 週次以「期末發表約在 2027/1/11–1/15」倒推；實際日期以課程公告為準，確定後請人類更新本表與 PROGRESS.md。
> 任務編號 `T{里程碑}.{序號}`，commit 訊息與 PROGRESS.md 都用這個編號。

---

## 0. 時程總覽

| 週 | 日期 | 里程碑 | 技術（Claude Code） | 美術／UI | 研究／企劃 |
|---|---|---|---|---|---|
| W0 | 11/26–11/29 | 定案＋**M0 骨架** | 專案、Supabase、Demo 模式骨架 | Canva 取色、角色風格定稿 | 定 App 名稱、Demo 腳本初稿 |
| W1 | 11/30–12/6 | **M1 開場＋角色** | S01–S06 | 角色圖層 v1、蘋果 3 態、小精靈 4 表情 | 小精靈台詞、任務文案 |
| W2 | 12/7–12/13 | **M2 主頁＋任務＋步數** | S07、S11、S12、game 函式 | 台座、跟練動作卡 8 張 | 第一輪測試腳本（Q1、Q2） |
| W3 | 12/14–12/20 | **M3 拍照 AI＋紀錄** | S08–S10、S15、analyze-meal | 小精靈全表情、空狀態 | 🧪 第一輪使用者測試 |
| W4 | 12/21–12/27 | **M4 社交** | S16、S17、S21、S22、S23 | 水果頭套 12、配件 8（AI 重畫）、留言貼圖 | 整理回饋 → 調整清單 |
| W5 | 12/28–1/3 | **M5 動友＋雷達＋證明** | S13、S18–S20、成就 | 升級 Lottie、迷因模板 | 🧪 第二輪使用者測試 |
| W6 | 1/4–1/10 | **M6 打磨＋Demo＋建置** | S14、QA、APK | App 圖示、啟動畫面、最終替換 | 簡報、彩排、備援影片 |
| — | 約 1/11–1/15 | 期末發表 | | | |
| 寒假起 | 1 月下旬～ | **M7 延伸**（新一代） | HealthKit、Health Connect… | 展場視覺 | 依回饋改版 |

---

## 1. 分工建議（4 人）

| 角色 | 建議人選 | 負責 |
|---|---|---|
| 技術負責人 | （已定） | 操作 Claude Code、審計畫與程式、Supabase、金鑰、建置、手機測試整合 |
| 角色美術 | （待填） | 角色圖層、小精靈表情、蘋果、頭飾、台座、升級特效（docs/04 §7） |
| UI／視覺 | （待填） | 色票取色與 tokens 確認、圖示、空狀態、跟練動作卡（或拍影片）、迷因模板、App 圖示 |
| 研究／企劃／測試 | （待填） | 小精靈台詞與任務文案、兩輪使用者測試（中期「待查證」四題）、簡報與 Demo 腳本、每週試玩回報 |

**每週節奏**
- 週一：技術負責人用 Claude Code 規劃本週里程碑（plan mode），把「需要美術／企劃提供的東西」貼到群組。
- 週三：中間版本（Expo Go QR）→ 全組手機試玩，回報格式：裝置／畫面編號／步驟／看到什麼／預期什麼／截圖。
- 週日：照驗收清單過一遍 → 更新 PROGRESS.md → `git tag m{n}-done`。

---

## 2. 里程碑

### M0 專案骨架（W0）
| 任務 | 內容 |
|---|---|
| T0.1 | 請人類確認手機上 Expo Go 支援的 SDK（57 或 58）。在暫存資料夾執行 `npx create-expo-app@latest _scaffold --template default@sdk-XX`，把內容搬到 repo 根目錄（**保留** CLAUDE.md、PROGRESS.md、docs/、.claude/、.env.example）。App 暫名「圍觀跑操場」、slug `dorm-run`、scheme `dormrun`、iOS bundleIdentifier／Android package `com.group15.dormrun`。`.gitignore` 加 `.env`。SDK 版本寫進 PROGRESS.md |
| T0.2 | TypeScript strict、`@/` alias、ESLint＋Prettier、jest-expo；scripts：typecheck、lint、test、test:rls、sync:rules |
| T0.3 | 目錄骨架（docs/02 §4）、`theme/tokens.ts`（docs/04 §2）、`i18n/zh-TW.ts`、UI 基本元件（Screen、Text、PrimaryButton、Card、Chip、ProgressBar、Segmented） |
| T0.4 | `supabase init`；`schema_draft.sql` → `0001_init.sql`＋`0002_cron.sql`；`docs/reference/rls_test.mjs` → `supabase/tests/`，`npm run test:rls` 通過；`lib/supabase.ts` |
| T0.5 | Repos 介面＋Supabase／Demo 兩套實作骨架；`EXPO_PUBLIC_DEMO_MODE` 切換；Demo 種子資料檔 |
| T0.6 | AuthGate＋(auth)／(onboarding)／(tabs) 路由；5 個 tab 空白頁（NativeTabs） |

**驗收**：iPhone 與 Android 用 Expo Go 都能開、看到 5 個 tab；typecheck／lint／test／test:rls 全過；Demo 模式能切換。
**人類**：GitHub repo、Expo 帳號、Supabase 專案（區域選東京或新加坡）、填 `.env`、`npx supabase login` 與 `link`、Supabase Auth 關閉 email 確認、回報 Expo Go 的 SDK 版本。

### M1 開場＋角色（W1）— S01–S06
| 任務 | 內容 |
|---|---|
| T1.1 | `rules.ts` 身體計算（docs/03 §2）＋ §10 的 BMI／BMR 測試數據 |
| T1.2 | `Avatar`、`AvatarHead`、`Sprite`、`AppleGauge`；產生同名占位素材（docs/04 §7） |
| T1.3 | S01 登入註冊＋建立 profile（handle 驗證） |
| T1.4 | S02 漸變動畫（Reanimated，滑桿驅動體型／膨脹／氣色／背景） |
| T1.5 | S03 身高體重（雙滑桿、數值氣泡、觸覺 tick、蘋果 3 態、選填欄位） |
| T1.6 | S04 BMI 結果、三種模式、目標下限 |
| T1.7 | S05 捏臉（右側圓鈕＋sheet、隨機、Finish）＋S06 權限說明 |

**驗收**：新帳號 2 分鐘內完成開場；身體資料只有本人讀得到；fixtures 全過；Demo 模式從頭跑得完。
**人類**：角色圖層 v1（可分批）；確定 App 名稱。

### M2 主頁＋任務＋步數（W2）— S07、S11、S12
| 任務 | 內容 |
|---|---|
| T2.1 | `rules.ts`：債、膨脹、減半、健康值、氣色、還債選項、EXP、等級＋測試 |
| T2.2 | ActivityProvider：Pedometer（iOS 區間查詢、Android 前景即時）＋Demo；每日步數上傳 |
| T2.3 | Edge Function `game`：acceptTasks、postponeTask、reportProgress、completeTask、claimDailySteps；`sync:rules` |
| T2.4 | S07 主頁（角色、小精靈、Lv／EXP、健康值、債務膠囊、任務卡、拍照鈕） |
| T2.5 | S11 選任務＋本機通知；S12 任務進行（走路、跟練播放器、樓梯、飲食替代、延後、先還這些、完成動畫） |
| T2.6 | `0002_cron.sql` 套用（每日減半、過期） |

**驗收**：Demo 模式「欠 4 點」→ 接走路任務 → 加速 → 完成 → 消風＋EXP；iPhone 實走 200 步進度會動；Android「開始走路」可計步；過期不懲罰。
**人類**：Supabase 啟用 Cron；美術交台座與跟練動作卡。

### M3 拍照 AI＋紀錄（W3）— S08–S10、S15
| 任務 | 內容 |
|---|---|
| T3.1 | S08 相機／相簿／壓縮／上傳；離線待上傳佇列 |
| T3.2 | Edge Function `analyze-meal`：provider 介面、prompt、zod 驗證、禁用詞過濾、每日上限、債與能量模式判斷、recompute |
| T3.3 | S09 結果頁（可修正品項、建議／影響卡、可見範圍與分享） |
| T3.4 | S10 小精靈反應＋膨脹動畫 → S11 |
| T3.5 | S15 紀錄週曆＋補拍 |
| T3.6 | Demo 假 AI（6 種台灣常見餐點樣本） |

**驗收**：實拍 5 種食物（便當、珍奶、雞排、麥當勞、沙拉）結果合理、≤ 10 秒；錯誤 3 次點擊內修正；能量模式不產生債；斷網照片不遺失。
**人類**：申請視覺模型 API 金鑰並自行 `npx supabase secrets set`；🧪 第一輪使用者測試（中期待查證 Q1 拍照 vs 手動、Q2 角色動畫的接受度）。

### M4 社交（W4）— S16、S17、S21、S22、S23
| 任務 | 內容 |
|---|---|
| T4.1 | S22 加好友：handle 搜尋、QR、邀請、摯友、封鎖 |
| T4.2 | 發文（從 S09 分享）＋S16 動態牆（無限捲動、簽名網址圖片、徽章） |
| T4.3 | 反應（含質疑與吐槽強度）＋留言貼圖 |
| T4.4 | 揪他一起動：invites → game.respondInvite → 雙人任務；S23 收件匣（Realtime） |
| T4.5 | S17 排行榜（還債王／步數／膨脹榜、頒獎台、我的名次） |
| T4.6 | S21 我的（身體資料、隱私設定、求助資訊、衣櫃骨架、登出） |

**驗收**：3 個帳號驗證可見範圍（好友／摯友／陌生人／封鎖）；邀請 → 接受 → 雙方都有任務；排行正確。
**人類**：準備 3 個測試帳號。

### M5 動友＋雷達＋證明（W5）— S13、S18–S20
| 任務 | 內容 |
|---|---|
| T5.1 | S20 雷達：地圖、分享 60 分鐘、模糊位置、頭像 marker、掃描動畫、邀請 |
| T5.2 | S18／S19 動友與揪團：公開活動、名額、檢舉 |
| T5.3 | S13 證明拍攝：5 秒影片、照片、雙人合照、頭貼遮臉框、overlay 播放 |
| T5.4 | 成就與衣櫃（`achievements.ts`、解鎖、穿戴） |

**驗收**：資料庫裡位置都是 0.003° 的倍數；關分享立即消失；陌生人帳號看不到任何位置；影片 ≤ 5 MB 且播放有貼紙。
**人類**：🧪 第二輪使用者測試（Q3 彈性任務、Q4 互坑接受度）；美術交頭飾、升級 Lottie。

### M6 打磨＋Demo＋建置（W6）— S14（S24 有空才做）
| 任務 | 內容 |
|---|---|
| T6.1 | S14 升級特效＋本週統計 |
| T6.2 | 換上全部正式素材；動效、觸覺、減少動態 |
| T6.3 | Demo 劇本：一鍵載入 PRD §9 的情境、加速、重置 |
| T6.4 | QA：手動測試清單逐條跑（iPhone＋Android）；修 P0 bug；無障礙檢查 |
| T6.5 | 建置：Android APK（EAS preview）；iPhone 用 Expo Go（有付費帳號再考慮 TestFlight）；錄備援影片 |
| T6.6 | （P2）S24 迷因圖卡 |

**驗收**：PRD §9 的 Demo 腳本在兩個平台各連續跑 2 次不當機；APK 可安裝。

### M7 延伸（期末後、新一代）
- HealthKit（`@kingstinct/react-native-healthkit`）與 Health Connect（`react-native-health-connect`）provider；需要 dev build（iPhone 沒有 Mac 時需付費帳號）。
- 社群登入（Google、Apple、LINE；上架 App Store 時注意審核準則 4.8）。
- 主畫面小工具（SDK 58 起支援 Android 主畫面小工具）、iOS 捷徑／Siri（App Intents，alpha）。
- 電子發票載具匯入（先研究財政部電子發票平台的 API 申請條件）。
- 自動人臉追蹤遮臉（ML Kit）、遠端推播。
- 用食藥署「食品營養成分資料集」（政府開放資料）校正常見台灣食物的熱量。

---

## 3. 手動測試清單（每個里程碑驗收時跑，結果記在 PROGRESS.md）

- [ ] 冷啟動：Expo Go 掃 QR → 進到正確的畫面（未登入／開場中／主頁）
- [ ] 本里程碑的每個畫面：正常、空狀態、載入中、錯誤（關網路試一次）
- [ ] 拒絕權限時仍可操作
- [ ] 系統字級調到最大，畫面不破版；開「減少動態」大動畫改淡入
- [ ] iPhone 與 Android 各跑一次
- [ ] Demo 模式從頭跑一次
- [ ] 隱私：用另一個帳號確認看不到不該看的（體重、私人貼文、位置）

---

## 4. 風險與對策

| 風險 | 影響 | 對策 |
|---|---|---|
| 商店版 Expo Go 換 SDK（57 → 58） | iPhone 突然開不了專案 | M0 對齊版本；換版時用 `expo-upgrade` skill；Android 可用 APK 撐著 |
| 沒有 Mac 或付費 Apple 帳號 | iPhone 裝不了 dev build | M0–M6 全用 Expo Go；HealthKit 等放 M7 |
| AI 慢、錯、額度用完 | 核心流程卡住 | 壓縮圖片、每日上限、可修正、手動輸入、Demo 假 AI |
| Supabase 免費專案一週沒活動會暫停 | Demo 當天連不上 | Demo 前一天打開一次；Demo 模式離線備援 |
| 隱私疑慮（體重、位置、陌生人） | 使用者不敢用、評審質疑 | RLS＋欄位權限＋模糊位置＋可見範圍＋檢舉封鎖（已有 68 個 RLS 測試） |
| 健康爭議（減重、羞辱感） | 老師、評審質疑 | docs/03 安全守則、研究證據對應、能量模式 |
| 範圍太大 | 做不完 | P0／P1／P2 分級；週日驗收落後就砍 P1 |
| 素材延遲 | 畫面不好看 | 同名占位圖，交件即替換 |
| Demo 現場網路不穩 | 當場失敗 | Demo 模式＋備援影片 |

---

## 5. 成本

| 項目 | 費用 | 必要性 |
|---|---|---|
| Expo／EAS 免費方案 | 0 | 必要（雲端建置有排隊） |
| Supabase 免費方案 | 0 | 必要（2 個專案、閒置一週會暫停） |
| 視覺模型 API | 開發期用免費額度；超量才付費 | 必要 |
| Apple Developer Program | US$99／年 | 選配：iPhone dev build、TestFlight |
| Google Play 開發者帳號 | 一次性註冊費 | 期末不需要（APK 直接安裝） |
