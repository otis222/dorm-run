# PROGRESS

> Claude Code：每次開工先讀這份；每完成一個任務就更新（新的紀錄寫在最上面）。人類也可以直接改「待人類決定」與「人類待辦」。

## 現況
- 目前里程碑：**M4 社交（基本版進行中：先讓整圈在 Demo 跑通）**；M0–M3 還沒手機驗收、M1–M3 都還沒跑 safety-review
- 視覺：**v2「貼紙＋立體按鈕」**（jf open 粉圓字體、深棕描邊、底部色帶；占位素材改用 SVG 重畫）
- 角色：**3D 公仔換裝**（2026-11-28 人類定案：全照 3D 概念圖，3.5 頭身；上衣、下裝、鞋子分開搭配＋水果頭套＋配件）。App、占位圖、AI 重畫流程、文件都改好了（圖層名稱照 `src/domain/avatarCatalog.json`）；GPT 第 1 輪 145 張已收回、套進 `assets/` 並 commit（人類手機看過）；第 2 輪 58 張（身體 3、奶油色重畫 10、頭套／配件／台座／小精靈／蘋果 45）在 `art-work/handoff/figure3d/JOBS.md`
- Expo SDK：**58**（expo 58.0.26、React Native 0.88.1、expo-router 58）。技術負責人用 Android；iPhone 組員需確認 App Store 的 Expo Go 已是 SDK 58
- Demo 模式：可用（開場 S01–S06 → 主頁 → 拍照占位的「假裝吃了雞排」或「我的 → 製造 4 點債」→ S11 選任務 → S12 走路／跟練／樓梯／飲食替代 → 完成消風＋EXP；可倒數加速、＋1,000 步）
- 最後更新：2026-11-29（M3 T3.0：GPT 第 1 輪 3D 公仔美術 commit；第 2 輪 58 張待畫）

## 待人類決定
- [ ] App 正式名稱與 Logo（暫名「圍觀跑操場」）
- [ ] 期末發表確切日期（用來調整 ROADMAP 週次）
- [ ] 是否購買 Apple Developer Program（影響 iPhone dev build／TestFlight，M7 才需要）
- [ ] 視覺模型供應商（預設 Gemini；可改 Claude、OpenAI）
- [ ] 美術、UI、研究三個角色由誰負責

## 人類待辦
- [ ] 執行 `/safety-review`（M1、M2、M3 都還沒跑：體重、BMI、目標、債、任務、通知文案、AI 提示詞與餐點建議）
- [x] 角色方向：試過 B 手遊立繪、storybook 繪本風後，改成 **3D 公仔換裝**（人類給的兩張拆件表：`art-work/handoff/figure3d/concept_*.jpg`）
- [x] 用 GPT 畫 3D 公仔第 1 輪（145 張：臉、上衣、下裝、鞋子、五官、膨脹臉頰、頭髮）→ 已收回、套進 `assets/`
- [x] 手機確認第 1 輪 3D 公仔 → 人類看過、已 commit
- [ ] 用 GPT 畫第 2 輪 58 張：照 `art-work/handoff/figure3d/GPT指令.md`／`JOBS.md`（身體 3 張先畫；奶油色 10 張直接覆蓋 `outputs/` 同名檔）→ `npm run art -- import --style figure3d` → 看預覽、在 App 試過 → `npm run art -- apply --style figure3d`
- [ ] 有 Supabase 後：`npx supabase db push`（0003 brand 欄位）、`npx supabase secrets set GEMINI_API_KEY=… VISION_PROVIDER=gemini`、`npx supabase functions deploy analyze-meal`
- [ ] M0＋M1＋M2 手機驗收：照下方「M1 手機測試步驟」「M2 手機測試步驟」在 Android（Expo Go）跑一次；有 iPhone 的組員也跑一次（iPhone 要實走 200 步看進度），結果寫進「手機測試結果」
- [ ] 有 Supabase 專案後：`npx supabase functions deploy game`（M2 的伺服器端還沒部署、沒實測）
- [ ] 美術（M2）：台座 4 款、跟練動作卡 8 張（`assets/moves/move_*.png`，768×768）；一樣同名覆蓋占位圖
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
| M2 主頁＋任務＋步數 | 🟨 待手機驗收＋safety-review | | 介面 v2＋S07、S11、S12、跟練、計步、game 函式；Demo 驗收流程在 web 跑通；Edge Function 未部署 |
| M3 拍照 AI＋紀錄 | 🟨 待手機驗收＋safety-review | | S08–S10、S15、analyze-meal、Demo 假 AI、AI 重畫腳本；Demo 流程在 web 跑通；角色改 3D 公仔換裝（App、占位圖、AI 重畫流程完成；GPT 第 1 輪 145 張已套用，第 2 輪 58 張待畫）；Edge Function 未部署 |
| M4 社交 | 🟦 基本版進行中 | | T4.1 好友 ✅ |
| M5 動友＋雷達＋證明 | ⬜ | | |
| M6 打磨＋Demo＋建置 | ⬜ | | |
| M7 延伸 | ⬜ | | 期末後 |

## 完成紀錄（新的在上）
<!-- 範例：- 2026-12-01 T0.1 建立專案（SDK 58、NativeTabs）commit abc1234 -->
- 2026-11-29 T4.1 好友（S22 基本版）：`SocialRepo`（Supabase 接 send_friend_request／accept_friend_request／remove_friend／set_close_friend＋blocks 表；Demo 用本機好友關係）、只能用完整 ID 搜尋、想加你好友（接受／忽略）、已送出、好友列表（☆ 摯友、移除、封鎖，在 sheet 裡再確認一次）；好友 tab 右上加好友按鈕（有邀請時亮小圓點）；Demo 多了布丁（送邀請給你）與小凱（kai_walks，送出後 4 秒自動接受）；web 預覽走過搜尋→送出→自動接受
- 2026-11-29 T3.0 GPT 第 1 輪 3D 公仔美術 commit（`assets/avatar/` 183 檔：145 張重收、含褲襠細縫清理與閉眼借眉毛；人類手機看過）
- 2026-11-29 T3.0 收回 GPT 第 1 輪 145 張（全部 OK：最低 IoU `hair_front_19` 0.718、五官最大偏移 13.4 px；183 檔都是 1024×1536 透明底、8 雙鞋底都在 y=1480）→ 套進 `assets/`（美術檔另外 commit）；去背 `keyOut` 加第三步（畫裡殘留的明顯螢幕色用旁邊顏色補）＋下裝／身體專用 `cleanSeams`（兩腿貼在一起的細縫：只抓比兩側都偏螢幕色的細線，c≈αF+βK 扣掉底色、保留陰影）→ 9 張下裝的褲襠殘色清掉；`eyes_closed` 收圖時借 `eyes_dot` 的眉毛（眨眼眉毛不再閃）；`body_*` 加進 AI 重畫（共 193 張，綠底、膚色照 face_1）；奶油色下裝／懶人鞋提示詞指定淡象牙白 `#F3EBDD`；export 改成 JOBS.md 只列還沒畫的、`--redo` 列回要重畫的（舊檔備份到 `outputs/_replaced/`），jobs.json 照樣列全部（`todo` 標記）；匯出第 2 輪 58 張；docs/04 §7、docs/06 更新 commit d4d0b6d
- 2026-11-29 T3.0 AI 重畫流程改成 3D 公仔 v2（Gemini 照任務 B 寫、Claude 檢查）：catalog 從 avatarCatalog.json 產生 190 張工作（上衣／下裝／身上配件先畫一般體型再當設計參考）、畫風參考改成兩張拆件表＋102 張附對應拆件小圖、綠色部件指定洋紅底；去背 `keyOut`：原圖解析度處理、只對背景附近去背（綠葉、墨綠衣服不再變灰）、邊緣用最近的畫內顏色重估（去掉顆粒暗點）；健康蘋果占位圖外圈縮進畫布；docs/01 S05、docs/04 §1／§7、ROADMAP、docs/06 更新，概念圖存 `docs/art/concept_*.jpg`；匯出 `art-work/handoff/figure3d/`（190 張）；dry 驗證 190 張全過（最低 IoU 0.926、五官最大偏移 10.5 px）commit e09e717
- 2026-11-28 T3.0 刪掉 35 張不再使用的舊占位圖（outfit_*、acc_*、brows_*、blush、eyes_1–4、mouth_1–4，人類同意）與 manifest 紀錄 commit 2d6c428
- 2026-11-28 T3.0 角色改成 3D 公仔換裝（v2）：`src/domain/avatarCatalog.json` 當 App／占位圖／AI 重畫三方的圖層合約（14 上衣、14 下裝、8 鞋子、12 水果頭套、8 配件、7 表情、19 髮型、3 臉型、縮圖裁切範圍）；AvatarConfig v2（top／bottom／shoes／hood／extra／expression）＋舊資料自動轉換（整套衣服→上衣＋下裝＋鞋子）、本機草稿 migrate；疊圖改成身體→鞋→下裝→上衣→身上配件→臉→表情→眼鏡→前髮→頭套→頭上配件（戴頭套藏後髮）、只有睜眼表情會眨眼；S05 改成 9 個分頁＋部件縮圖；占位圖產生器改 3.5 頭身、膝蓋以下三種體型共用、手臂畫在上衣（Gemini 照任務 A 寫，產生器會檢查 catalog 完整與裁切範圍）；web 預覽走過開場→S05 戴草莓頭套→主頁 commit 32101b7
- 2026-11-28 T3.0 畫風改成 storybook 繪本風：收回流程的五官保留 AI 畫的大小和位置（照構圖參考的取景縮回，改檢查中心偏移 ≤ 20 px），邊框是哪個螢幕色就用哪個去背（修好綠衣服用洋紅底時腿間、手臂旁的殘留）；`catalog.mjs` 加 `STYLE_SETS`（storybook：點點眼描述、臉自帶腮紅 → `blush` 換透明、1 號衣服綠米色＋指定洋紅底）；apply 略過 assets 沒有的資料夾；重新匯出 storybook 工作包（70 張），收回 Codex 畫的 7 張，結果跟 Codex 手動組的一樣；dry 驗證 A、storybook 各 70 張全過（最低 IoU 0.906、五官最大偏移 10.4 px）；B 的 45 張用新流程收回，只有五官大小不同（肉眼看不出）；樣張存 `docs/art/style_storybook.png`
- 2026-11-28 T3.0 占位圖改成二次元畫法：臉頰圓下巴微尖＋小鼻子、大眼睛（漸層虹膜、雙高光、粗上眼線、睫毛）、腮紅斜線、角色與台座細線＋賽璐璐陰影；1 號髮型重畫成尖髮束＋呆毛，全部髮型加光圈、髮尾陰影、瀏海影子；眉毛改畫在前髮上面（App、預覽表、docs/04）；畫風選 B（樣張存 `docs/art/style_B.png`）；匯出 B 圖層工作包，頭部圖層的構圖參考放大畫 commit fc778d4
- 2026-11-28 T3.0 角色改成二次元 4 頭身 commit 7a9822f：頭部圖層整組縮放、身體＋衣服 5×3 重畫（腿變長、褲頭不超出上衣）、口哨移到新胸口；圓形頭像裁切與頭髮擺動支點改讀 `assetMap.ts` 的 `avatarLayout`；樣張提示詞拿掉 chibi、重新匯出樣張工作包；dry 驗證 70 張全過（最低 IoU 0.88，五官變小、細線較吃虧，dry 門檻改 0.85）；web 預覽看過主頁、S02 漸變、S05 衣服／髮型、「我的」頭像
- 2026-11-28 T3.0 補充：畫風樣張改成二次元（A 日系動畫賽璐璐、B 手遊立繪、C VTuber／Live2D 風）、占位圖換成二次元大眼 commit 554c4ab
- 2026-11-27 T3.0 補充：外部 AI 工作包（export／import，白底也能去背、任意長寬比）＋docs/06 生圖代理指南；修正占位圖廚師帽超出畫布、髮箍多一條線
- 2026-11-27 T3.1＋T3.3–T3.5 S08 相機＋離線佇列、S09 結果頁（3 次點擊內修正）、S10 小精靈反應、S15 週曆 commit 76cc79f
- 2026-11-27 T3.2＋T3.6 rules §3b（AI 輸出驗證、禁用詞、mealOutcome）、analyze-meal、MealRepo、0003 brand、Demo 假 AI 7 樣本 commit c4fda8b
- 2026-11-27 T3.0 角色換裝（衣服 5×3、臉型 3）、眨眼／呼吸／頭髮擺動、AI 重畫腳本（dry 驗證 IoU ≥ 0.92）commit 2f0972f、e99d455
- 2026-11-27 T2.6 「我的」個人摘要＋Demo 工具（製造 4 點債、＋1,000 步、倒數加速、真計步器）；跟練改用實際經過時間倒數；部分還款文案；走路面板只顯示距離 commit 998d718
- 2026-11-27 T2.5 S11 選任務（多選、期限 chips、沙漏輕晃）、S12 任務進行（倒數環、走路／跟練／樓梯／飲食替代、延後一次、先還這些、完成消風＋EXP）、跟練播放器、safe goBack commit 0dcae5f
- 2026-11-27 T2.4 S07 主頁（HUD、角色舞台、小精靈輪播台詞、債務膠囊倒數、今天卡片、拍照大按鈕＋補拍）、本機任務通知、Demo 排程補跑；相機占位頁 commit cd9cb0e（lint 修正 f34ee9d）
- 2026-11-27 T2.2＋T2.3 ActivityProvider（Pedometer／Demo）、rules.ts 任務流程（planTasks／postponePlan／completionPlan）、GameRepo／ActivityRepo（Demo＋Supabase）、Edge Function `game` commit a555edb
- 2026-11-27 T2.1 rules.ts 遊戲規則（遊戲日、餐點債與上限、膨脹、減半、健康值、氣色、還債選項、結算、EXP、等級、估算）＋docs/03 §10 全部測試數據 commit 2f8599f
- 2026-11-27 T2.0 介面 v2：設計系統（粉圓字體、立體按鈕、貼紙卡片、圖示、web 底部 tab）2ff70a8；占位素材 v2（SVG→PNG、manifest 保護美術交件）2c752c8；S01–S06 套用新風格 0f2151e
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
- 2026-11-29 M3 第 9 點（3D 公仔第 1 輪）｜人類看過、同意 commit（裝置與各項細節沒有回報；M3 其他步驟還沒驗收）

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

## M2 驗收自查
- [x] Demo「欠 4 點」→ 接走路任務 → 加步數 → 完成 → 消風＋EXP（web 手機尺寸實跑：債 4→0、EXP 0→40、主頁膠囊變「今天很輕盈」）
- [x] 跟練任務：播放器完成一組 → 1/3 組、已還 2/6；「先還這些」→ 債 8→6、EXP +30
- [x] 過期不懲罰：rules 與 Demo repo 測試（過期只改 expired、不扣 EXP、不加債）
- [x] 單元測試 134 項（docs/03 §10 全部數據）、RLS 68 項、iOS／Android bundle 編譯成功
- [ ] iPhone 實走 200 步進度會動：**待手機實測**（Expo Go 的 Pedometer 區間查詢）
- [ ] Android「開始走路」可計步：**待手機實測**（前景 watchStepCount）
- [ ] 本機通知（到期前 1 小時、到期時）：web 不支援，**待手機實測**
- [ ] Supabase 模式（Edge Function `game`、Cron）：未部署、未實測

## M2 手機測試步驟
1. `npm run start` → Expo Go 掃 QR（`.env` 的 `EXPO_PUBLIC_DEMO_MODE=1`）
2. **主頁**：上方等級徽章、EXP、健康值；角色站在台座上，小精靈每 6 秒換一句台詞；點角色會彈一下並換台詞；下拉可以重新整理
3. **製造債**：按「拍照記錄」→「Demo：假裝吃了一份雞排」（或「我的 → 製造 4 點債」）→ 角色臉頰、身體鼓起來，主頁膠囊變暖橘色「還債點 4」
4. **S11**：預設選「走路 4,000 步」、期限 12 小時；可多選；「更多方式」有爬樓梯；沙漏輕晃（不閃爍）；「先不要」下面有每日減半提示
5. **S12 走路**：倒數環；iPhone（非 Demo 或「我的 → 用手機真的計步器」）實走 200 步，進度數字會在 4 秒內跟上；Android 按「開始走路」後走動，數字增加，按「先停一下」停止
6. **完成**：達標後「完成！還債」變亮 → 完成畫面：角色消風（先壓扁再彈回）、+EXP 徽章、還了幾點；回主頁 EXP 增加
7. **跟練**：選「居家跟練」→「開始跟練」→ 5 個動作 × 40 秒（「我的 → 倒數加速」開著時 10 倍速）；完成一組回到任務頁是 1/N 組
8. **延後**：「延後 12 小時」只能按一次（之後變灰「已經延後過了」）
9. **通知**：S06 有允許通知時，接任務後在系統設定看得到排程；倒數加速時 12 小時任務約 12 分鐘到期 → 收到「任務時間到囉…」溫和通知
10. **過期**：倒數加速＋3 小時期限 → 等 3 分鐘 → 任務頁顯示睡著的小精靈、EXP 沒有被扣、債沒有增加
- **Android 要看**：返回鍵在 S11／S12／跟練是回上一頁；通知權限（Android 13+）；「開始走路」在螢幕關掉後會停（Expo Go 限制，正常）
- **iPhone 要看**：S11 是從下往上的 sheet；動作與健身權限有跳出、走路進度會自動更新；字級最大時 S12 按鈕不破版

## M3 手機測試步驟
1. 主頁「拍照記錄」→ 允許相機 → 取景框、閃光燈、快門 → 確認頁選餐別 →「用這張」→ S09（Demo：假 AI 依「我的 → 拍照時假 AI 回傳」）
2. 拒絕相機 → 仍可「從相簿選」「手動輸入」；Demo 樣本 chips 可直接選
3. S09：點品項 → ×0.5（2 次點擊）總熱量變少、債退回；「＋新增品項」；改餐別會重算；數字都有「估計」
4. 「看小精靈怎麼說」→ 貼紙飛向角色、角色膨脹 → 點任意處 → 有債進 S11
5. 選「（測試）不是食物」→「看不太出來」→ 點一個常見食物 → 手動輸入結果
6. 飛航模式拍一張 → S09 顯示「還沒上傳」→ 關飛航 → 回前景後自動分析、照片不見不得
7. 紀錄頁：週列左右滑換週、點日期；跨午夜的宵夜算在隔天；週摘要沒有體重
8. 角色（3D 公仔 v2 占位圖）：S05 九個分頁都能換、縮圖對得上部件；戴水果頭套時後髮藏起來、開口露出臉和瀏海；三種體型（開場 S02 漸變、膨脹 3 級）上衣、下裝、鞋子都對得齊；大笑／瞇眼笑表情不會眨眼；「我的」圓形頭像臉在正中間；舊帳號（v1 頭像）打開後自動換成最接近的新衣服
9. 3D 公仔第 1 輪（GPT 畫的）：S02 拖滑桿圓→一般時兩套身體交疊有沒有重影／顏色跳；S05 九個分頁縮圖都有、6 種髮色上色後還有立體感（第一次開分頁會慢一點）；S07 用「我的 → 製造 4 點債」膨脹 0→3 級，手臂、褲子、鞋子有沒有錯位或露縫、膨脹 2 級以上臉頰位置、眨眼時眉毛不會閃、頭髮擺動時瀏海接縫；S10 驚訝的小嘴看不看得出來；S12 平面的發光特效疊在 3D 角色上搭不搭；S21 64 px 頭像裁切；綠色衣服邊緣有沒有白邊／色邊
- **Android 要看**：相機權限、相簿選圖、返回鍵；**iPhone 要看**：相機／相簿權限文字、EXIF 時間（相簿補拍）

## M4 手機測試步驟（基本版）
1. S22 加好友：好友 tab 右上 👤＋ → 看到「我的 ID」；輸入 `kai_walks` 搜尋 → 加好友 →「已送出」→ 約 4 秒後關掉再打開，小凱變成好友；輸入 `kai` 找不到（只能完整 ID）；布丁的邀請按接受／忽略；好友列 ☆ 切換摯友；「⋯」→ 移除好友／封鎖 都會再確認一次；封鎖後搜尋不到對方
- **Android 要看**：鍵盤的搜尋鍵能送出、返回鍵關掉 sheet；**iPhone 要看**：從下往上的 modal 能下滑關閉、字級放大時列不破版

## 已知問題
- M4 基本版：S22 還沒有 QR Code（要新增套件，完整版再做）
- M3：分享到動態（S09 可見範圍）等 M4；web 預覽沒有相機（走無權限畫面）
- 3D 公仔第 1 輪：身體（腿、脖子、短版上衣露的腰）、水果頭套、配件、台座、小精靈、蘋果還是平面占位圖（等第 2 輪）；奶油色下裝 9 張＋懶人鞋畫成膚色（第 2 輪重畫）；角色素材從 6.6 MB 變 23 MB（Expo Go 沒問題，M7 打包前另存壓縮版）；一般體型的綠色上衣比胖／圓體型深一點（S02 漸變時看得出來）；`mouth_o` 很小
- M3：web 預覽的 Sheet 在隱藏視窗動畫會卡住（只影響預覽）
- web 預覽：計時器會被瀏覽器節流、圖片載入較慢（只影響預覽，手機上不會）
- 收件匣鈴鐺、「找朋友一起」、雙人 ×1.5 在 M4 才接；拍照（S08–S10）在 M3
- 健康值目前固定在預設 70：計算需要「近 3 天記錄幾餐」，等 M3 有餐點後才開始重算（避免沒有餐點時一律算成疲憊）
- 連續記錄（streak）EXP 也等 M3 有餐點後才算
- Edge Function `game` 依序寫入多張表、沒有交易；中途失敗可能少記一筆（之後可改成 SQL function）
- 每日步數 EXP：伺服器以 exp_ledger 當天有沒有 daily_steps 判斷「每日一次」
- 小精靈、蘋果、台座、跟練卡還是 v2 占位圖（SVG 繪製），等美術交件同名覆蓋
- 角色改 4 頭身後頭變小：主頁角色寬 180pt 時臉寬約 57pt（原本約 89pt）；圓形頭像大小不變。手機上太小再調主頁角色寬度
- storybook、B 的工作包與收回結果留在 `art-work/`，但 `scripts/art` 的工作清單已經是 v2，不能再用它們 import／apply
- S02 的「拖拖看」滑桿在 web 預覽用滑鼠拖不動（手勢在 web 的限制；手機要實測）

- 外部 AI 交回的圖不是 2:3 時，五官會退回外框對位（被撐成占位圖大小），import 會標「長寬比跟構圖參考不同」→ 重畫成 1024×1536

- `npm run art -- layers`（API 自動畫）會沿用之前畫過的暫存圖；占位圖改過之後要加 `--force`，不然會拿舊比例的圖對位
- 粉圓字體整包約 4.5 MB：Expo Go 第一次開較慢；M6 打包前要做子集化（只留常用字）
- Supabase 模式尚未實測（等人類建專案、填 `.env`）；`0002_cron.sql` 本機略過，推上 Supabase 前要先啟用 Cron
- expo-notifications 在 Android Expo Go 裡不支援遠端推播（可能出現提示）；本專案只用本機通知，權限請求照常
- S06 的「好」在 web 上可能被瀏覽器擋，所以 web 只驗了「之後再說」路徑；「好」要手機測
- `supabase/config.jsonc` 保留 `supabase init` 預設值（project_id 為資料夾名），沒有改

## 下一步
- 人類：`/safety-review`（M1＋M2）；手機驗收 M0–M2；有 Supabase 後部署 `game` 函式並啟用 Cron
- 人類：用 GPT 畫第 2 輪 58 張 → import → 看預覽、在 App 試 → apply；M3 手機驗收；safety-review（M1–M3）
- M4：`/milestone M4`（社交）

## 決策紀錄
- 2026-11-29（M4）：先做「整圈跑得通」的基本版（人類同意 7 個任務）；決定：①貼文徽章只在發文者開「讓好友看見膨脹狀態」時顯示 ②一個任務只配 1 位夥伴，邀請綁走路（沒選就跟練／樓梯），飲食替代不能雙人 ③兩人都完整完成才有雙人加成，「先還這些」不算 ④只能用完整 ID 加好友 ⑤S14 升級小卡從 M6 提前做簡易版；延到完整版：QR Code、留言貼圖、動態上的揪他一起動、身高／模式／目標修改與體型進化、每週量體重提醒、衣櫃、檢舉、反應與留言的 Realtime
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
- 2026-11-27（M2）：介面改成 v2「貼紙＋立體按鈕」風格（人類同意）：字體 jf open 粉圓（`@expo-google-fonts/huninn`）、`@expo/vector-icons`、占位素材用 `@resvg/resvg-js`（只在開發機）從 SVG 轉 PNG；色票不變
- 2026-11-27（M2）：`assets/placeholders.manifest.json` 記錄占位圖的雜湊；重跑產生器只更新「還沒被換掉」的檔案，美術交件不會被覆蓋
- 2026-11-27（M2）：任務流程（接任務、延後、結算、過期）寫成 rules.ts 純函式，Demo repo 與 Edge Function 共用；伺服器一律依「目前的債」重算任務目標，不信任 App
- 2026-11-27（M2）：「先還這些」有進度 → completed、照實際點數結算（含 20 基本 EXP）；沒有進度 → declined、不加不減
- 2026-11-27（M2）：同時進行的任務最多 4 個（MAX_ACTIVE_TASKS）
- 2026-11-27（M2）：S11 先做成獨立路由 `/repay`（可帶 mealId）；M3 從 S10 進來時沿用
- 2026-11-27（M2）：Demo 倒數加速＝1 分鐘當 1 小時（任務期限、延後），跟練 10 倍速；Demo 計步預設用假步數，可改用手機真的計步器
- 2026-11-27（M2）：走路任務面板只顯示距離（估計），不在還債任務旁邊顯示熱量（docs/03 §7 精神）
- 2026-11-27（M2）：T2.2 與 T2.3 合併成一個 commit（資料層互相依賴）
- 2026-11-27（M3）：角色維持分層紙娃娃（不嵌 Keshin2D），加衣服 5 套×3 體型；衣服圖層＝穿好衣服的整個身體，body_* 只當備用
- 2026-11-27（M3）：AI 輸出驗證寫在 rules.ts（Demo 與伺服器共用、jest 有測），沒有用 zod
- 2026-11-27（M3）：T3.2＋T3.6、T3.1＋T3.3–T3.5 各合併成一個 commit（每個 commit 都能單獨通過檢查）
- 2026-11-28（M3）：角色畫風選 **B 手遊立繪**（人類從 GPT 畫的 A／B／C 樣張挑）；占位圖也改成二次元畫法，讓 AI 重畫的構圖參考更接近樣張；眉毛畫在前髮上面（二次元慣例）；4 頭身的頭太小，頭部圖層的構圖參考放大畫，收回時照外框縮回原位
- 2026-11-28（M3）：角色比例從約 2.5 頭身 Q 版改成**二次元 4 頭身**（人類決定，選 4 不選 3.5）。畫布 1024×1536、腳底 (512,1480)、台座不變；頭部圖層原稿保留大頭座標、產生時以頭頂為準整組縮放（`HEADS` 一個常數），頭像裁切區＝原頭部區域跟著縮
- 2026-11-28（M3）：角色畫風從 B 改成 **storybook 繪本風**（人類看過 Codex 照參考圖畫的試作，選「自動修正後收回」的版本）；B 已收回的 45 張留在 `art-work/handoff/B/`、`art-work/out/B/`，不刪。收回流程改成五官保留 AI 畫的大小和位置、邊框是哪個螢幕色就用哪個去背（兩種畫風都適用）。storybook：1 號衣服用 Codex 畫的綠米色運動服（仍是「運動 T 恤＋短褲」），2–5 號照 docs/04 原設計（人類參考圖裡的運動外套、polo 衫沒採用）；臉自帶腮紅，App 的二次元斜線腮紅換成透明圖；眉毛仍畫在前髮上面
- 2026-11-28（M3）：角色改成 **3D 公仔換裝**（人類：全照 3D 概念圖）。3.5 頭身；上衣、下裝、鞋子分開搭配（上衣、下裝、身上配件每種體型一張，鞋子共用、膝蓋以下三種體型一樣）；水果頭套 12＋配件 8 取代舊的 8 個成就頭飾（先全部開放，M5 再決定哪些靠成就解鎖）；不分男女（兩張拆件表的髮型、衣服都在同一個選單）；眉毛併進表情；臉型維持 3 種。圖層名稱以 `avatarCatalog.json` 為準。分工：架構與 App 由 Claude 做，占位圖產生器（任務 A）與美術流程、文件（任務 B）交給 Gemini（人類要省 token）
- 2026-11-29（M3）：figure3d 的畫風參考直接用兩張拆件表（不另畫樣張），每個部件附拆件小圖當設計參考；去背改成只處理背景附近＋邊緣重估（3D 沒有外框、綠色多，舊的整張壓溢色會把綠色變灰）；有綠色的部件用洋紅底、粉紫色頭套用綠底
- 2026-11-29（M3）：奶油色畫成膚色，量過跟底色無關（洋紅底的奶油百褶裙一樣偏暖，只是有綠條紋分得開）→ 不換底色，提示詞指定色號；閉眼直接借點點眼的眉毛、不請 GPT 重畫（眉毛完全一致才不會閃）；身體也交給 AI 畫（平面占位腿跟 3D 上衣、褲子放一起最突兀）
