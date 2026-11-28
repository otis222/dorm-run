# 04 DESIGN｜視覺、互動與素材規格

> 給兩種人看：Claude Code（做元件與 tokens）、美術／UI 組員（交素材）。
> 色票是從中期簡報（奶油底、蜜桃橘、玫瑰粉、奶油黃、天空藍）抓的近似值，**UI 組員用 Canva 取色後更新本檔與 `src/theme/tokens.ts`**，並重跑對比度檢查。

---

## 1. 視覺方向

- 關鍵字：**暖、圓、可愛、宿舍日常、繪本風 4 頭身角色**。主視覺是使用者的角色（4 頭身，M3 從原本約 2.5 頭身的 Q 版改成）與戴運動頭帶的貓咪小精靈（稿④⑧）。
- 角色正式畫風：**storybook 繪本風**（2026-11-28 從 B 手遊立繪改選；樣張 `docs/art/style_storybook.png`）：柔和色鉛筆質感、點點眼、臉上自帶圓腮紅，1 號衣服是綠米色運動服。由 AI 照樣張重畫各圖層（§7.4）。B 的樣張留在 `docs/art/style_B.png`。
- 以 iOS 為主：沿用 Apple HIG 的結構——大標題、底部 Tab、底部 Sheet、系統字體、SF Symbols 風格圖示、觸覺回饋；個性交給插圖、色彩、動效。Android 用同一套設計（不另做 Material 版）。
- 回饋靠角色外觀與小精靈台詞，不靠紅字與警示色。

---

## 2. Design tokens（`src/theme/tokens.ts`）

```ts
export const colors = {
  bg: '#FFF8F2',          // 奶油底
  surface: '#FFFFFF',
  surfaceAlt: '#FCEFE6',
  text: '#3A2E2B',        // 暖深棕（主要文字）
  textMuted: '#6E5E59',   // 次要文字（bg 上 5.9:1）
  primary: '#F08A5D',     // 蜜桃橘：主按鈕底色（上面放 text 色字，5.3:1）
  primaryText: '#B4532A', // 橘色文字／連結（bg 上 4.7:1）
  rose: '#E8A3AE',        // 社交、摯友
  butter: '#FFE3A3',      // EXP、成就
  sky: '#A9D6EE',         // 運動、步數
  mint: '#8FD3B6',        // 還清、健康
  warm: '#F5B85C',        // 超出、提醒（取代紅色）
  border: '#E6D3C8',      // 裝飾性分隔線（重要邊界另加陰影或 text 色描邊）
  overlay: 'rgba(58,46,43,0.4)',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const; // 8pt 系統
export const radius = { sm: 10, md: 16, lg: 20, pill: 999 } as const;
export const minTouch = 44;
```

**對比度規則（已計算）**
- 主按鈕：`primary` 底＋`text` 字（5.3:1）。**白字放在 primary 上只有 2.5:1，不可用。**
- 所有粉彩色底（rose／butter／sky／mint／warm）上一律放 `text` 色字（皆 > 6:1）。
- 橘色文字用 `primaryText`。`primary` 當圖示色時只能做裝飾，重要圖示用 `text`。
- **不使用紅色**表示超標或警告；需要提醒時用 `warm`＋圖示＋文字。

---

## 3. 字體與字級

- 系統字體：iOS（SF Pro／蘋方-繁）、Android（Roboto／Noto Sans CJK）。
- 選配：標題與小精靈對白用 **jf open 粉圓**（SIL OFL 授權，可商用）；中文字檔很大，要做子集化（只保留用到的字）才放進 App。
- 字級（iOS 慣例，pt／行高）：largeTitle 34/41 粗｜title1 28/34｜title2 22/28｜title3 20/25｜headline 17/22 半粗｜body 17/22｜callout 16/21｜subhead 15/20｜footnote 13/18｜caption 12/16。
- 支援系統字級放大（`allowFontScaling`），版面緊的元件設 `maxFontSizeMultiplier={1.4}`。

---

## 4. 版面與元件

- 8pt 格線；頁面左右邊距 20；卡片圓角 20；按鈕高 52、膠囊形；觸控區 ≥ 44×44。
- Tab：expo-router NativeTabs。圖示：主頁 `house`、紀錄 `calendar`、雷達 `dot.radiowaves.left.and.right`、好友 `person.2`、我的 `person.crop.circle`（Android 用對應 Material 圖示）。

| 元件 | 重點 |
|---|---|
| `PrimaryButton` | 膠囊、primary 底、text 字、按下縮 0.97＋輕觸覺 |
| `Segmented` | iOS 風格分段控制（可見範圍、好友頁頂部） |
| `Chip` | 期限選擇、運動項目 |
| `ProgressBar` | EXP（butter）、健康值（mint）、今日攝取（中性→warm，永不紅） |
| `CountdownRing` | 任務倒數；沙漏輕晃，不閃爍 |
| `Avatar` | 圖層合成（第 7 節）；props：config、bodyBase、puff、complexion、size、viewer（self／friend） |
| `AvatarHead` | 只取頭部的圓形頭像（動態、排行、地圖 marker） |
| `Sprite` | 小精靈表情＋對話泡泡 |
| `AppleGauge` | 身高體重頁的蘋果 3 態＋十字輔助線＋數值氣泡 |
| `WeekStrip` | 紀錄頁週列，左右滑 |
| `Podium` | 排行頒獎台：No.1 中、No.2 右、No.3 左（照稿） |
| `PostCard`／`TaskCard`／`MealCard` | 卡片 |
| `EmptyState` | 小精靈插圖＋一句話＋行動按鈕 |

---

## 5. 動效與觸覺

| 情境 | 規格 |
|---|---|
| 膨脹 | 身體圖層 scaleX 最多 1.18、scaleY 1.06，spring（damping 8、stiffness 120）帶 overshoot；puff ≥ 2 疊 `cheeks_puff` |
| 消風 | 先 squash 再回彈，配「嘶～」小字特效 |
| 小精靈 | idle 上下浮動 2 秒一循環；反應時彈跳一次 |
| 開場漸變（S02） | 滑桿驅動體型交叉淡化、膨脹、氣色、背景色，全部用 Reanimated shared value |
| 升級（S14） | Lottie ≤ 1.5 秒＋success 觸覺 |
| 時長 | 微互動 150ms、一般轉場 250ms、慶祝 ≤ 1.5s |
| 減少動態 | 系統開啟「減少動態」時，大動畫改淡入淡出 |
| 觸覺 | 滑桿刻度 selection；反應 light impact；完成任務、升級 success；**不用 warning／error 觸覺** |
| 禁止 | 任何閃爍效果（每秒閃動 3 次以上更是絕對禁止） |

---

## 6. 文案語氣與小精靈台詞庫

**小精靈人設**：戴運動頭帶的貓，嘴硬心軟的室友。愛吐槽、永遠給台階下；不評論身材、不比較、不說教。

| 反應 | 台詞（隨機） |
|---|---|
| proud | 「有青菜！我宣布你是今日蔬菜之光 🥦」「這餐很可以，角色都在發光～」 |
| ok | 「記錄成功，繼續保持～」「今天也有乖乖拍照 📸」 |
| full | 「這餐份量有點大，等等散個步幫消化？」「肚子圓圓，走兩步剛剛好～」 |
| oily | 「糟糕，吃太油啦～要不要一起散步消化一下？」「油亮亮的一餐！下一餐補點青菜？」 |
| sugary | 「糖分在冒泡泡！」「手搖杯又贏一次 🧋 我們扳回一城？」 |
| late | 「宵夜時間的你特別誠實 🌙」「宵夜快樂！明天早點睡就好～」 |
| energy | 「補充能量 +1！好好吃飯也是任務」「有吃飯就是贏！」 |
| cheer（還清） | 「嘶～～消風成功！」「債務歸零，今天的你很可以 ✨」 |
| sleepy（過期） | 「任務睡著了…沒關係，債明天會自動打折」「先休息，想動再找我」 |
| 被圍觀 | 「有人在圍觀你喔 👀」 |

- 數字格式：「約 720 大卡（估計）」、千分位「5,000 步」。
- **介面文案禁用**：醜、肥豬、胖子、罪、懲罰、警告、失敗。
- **AI 輸出過濾**（伺服器，命中就換預設句）：醜、肥豬、胖子、不吃、少吃一餐、斷食、節食、催吐、瀉藥。
- 例外：國健署的官方分級名稱（過輕、健康體位、過重、輕度／中度／重度肥胖）只出現在 S04 與 S21 的身體資料（只有本人看得到），用中性色顯示。
- 「還債」是遊戲比喻，介面可以用；「贖罪」只留在簡報標語，App 內不用。

---

## 7. 角色與素材規格（美術組員看這節）

### 7.1 角色圖層系統

- **畫布**：1024 × 1536 px、透明 PNG。**所有角色圖層都用同一張畫布大小、同一個對位**（腳底中心在 x=512、y=1480），App 直接疊圖，不做位移。
- **比例：4 頭身**。頭頂約 y=92、下巴約 y=439、腳底 y=1480（頭約佔全身 1/4）；身體大約：肩 481、胸 585、腰 717、胯下 925、膝 1178、腳踝 1418。數字由 `scripts/gen-placeholders.mjs` 的 `HEADS` 算出，占位圖就是對位參考。
- **頭部區域**：大約 (320, 72)–(704, 456)，`AvatarHead` 會裁這塊做圓形頭像（確切數字在 `assetMap.ts` 的 `avatarLayout`，跟著 `HEADS` 自動算）。
- **圖層順序（下 → 上）**：

| # | 圖層 | 檔名 | MVP 數量 |
|---|---|---|---|
| 1 | 後髮 | `hair_back_{1..6}_fill.png`＋`_line.png` | 6 |
| 2 | 身體＋衣服 | `outfit_{1..5}_{normal, chubby, round}.png`（穿好衣服的整個身體）；`body_{normal, chubby, round}.png` 只在衣服缺檔時備用 | 15＋3 |
| 3 | 臉型／膚色 | `face_{1..3}.png`（圓臉、鵝蛋臉、方圓臉） | 3 |
| 4 | 膨脹臉頰 | `cheeks_puff.png` | 1 |
| 5 | 眼睛／嘴巴 | `eyes_{1..4}`、`eyes_closed`（眨眼）、`mouth_{1..4}`、`mouth_smile`、`mouth_o` | 5／6 |
| 6 | 腮紅 | `blush.png`（storybook 的臉自帶腮紅，這層套用透明圖） | 1 |
| 7 | 氣色 | `overlay_tired.png`（黑眼圈）、`overlay_pimples.png`、`overlay_glow.png` | 3 |
| 8 | 前髮 | `hair_front_{1..6}_fill.png`＋`_line.png` | 6 |
| 9 | 眉毛 | `brows_{1..3}`（畫在前髮上面：二次元慣例，眉毛透過瀏海看得到） | 3 |
| 10 | 頭飾（成就） | `acc_{chef_hat, star_clip, shoe_clip, broccoli_hat, moon_mask, whistle, duo_band, crown}.png` | 8 |

- **髮色可換**：頭髮拆成 `_fill`（純白填色，App 用 tintColor 上色）＋`_line`（線稿與陰影，不上色）兩層。App 提供 6 種髮色。頭髮的陰影、光圈（天使環）要用半透明深色／白色畫在 `_line`，換髮色後才看得到。
- **占位圖畫法（二次元）**：角色與台座用細線（6 px）、背光側一層賽璐璐陰影；臉頰圓、下巴微尖、有小鼻子；大眼睛（漸層虹膜、雙高光、粗上眼線）。占位圖也是 AI 重畫的構圖參考：五官只定位置（大小照畫風，例如 storybook 的點點眼比占位圖小），其他圖層的位置和外框都照它。
- **衣服（M3 起可換）**：5 套（運動 T 恤＋短褲、帽 T＋運動褲、宿舍睡衣、吊帶褲、針織背心＋裙子）× 3 種體型。每張衣服圖層都是**穿好衣服的整個身體（脖子以下：脖子、衣服、手、腿、鞋）**，自己就完整——這樣手腳和袖子、褲管一定對得齊；App 只畫衣服圖層，缺檔才退回 `body_*`（內搭背心短褲）。成就造型仍放頭飾或台座。
- **眨眼**：`eyes_closed` 只畫閉眼的弧線與睫毛（不要膚色補丁）；App 眨眼時把張開的眼睛淡出、閉眼線淡入，換畫風也不會有色塊。
- **膨脹**：MVP 由 App 對身體圖層做縮放＋疊 `cheeks_puff`。美術有餘力再畫 `outfit_*_puff{1..3}.png` 取代縮放。
- **體型的設計原則**：`round` 要畫成**圓滾滾、可愛、有精神**（像吹飽的氣球），不畫邋遢、不畫醜；沒精神感交給 `overlay_tired`。

### 7.2 好友看到的角色（隱私規則）

- 好友、陌生人看到的角色**一律用 `normal` 體型**（`outfit_*_normal`），只疊膨脹與氣色（對方開 share_puff 時）。真實體型（由 BMI 決定）**只有本人看得到**。
- 動態牆、排行、地圖 marker 只用 `AvatarHead`。

`profiles.avatar`（AvatarConfig）只存外觀選擇，不存體型與狀態（舊資料沒有 `outfit` 時 App 補 `outfit_1`）：
```json
{ "v": 1, "face": "face_1", "eyes": "eyes_2", "brows": "brows_1", "mouth": "mouth_1",
  "hair": "hair_3", "hairColor": "#6B4A3A", "outfit": "outfit_1", "acc": null,
  "platform": "platform_basic" }
```

### 7.3 其他素材清單

| 類別 | 規格 | 數量 | 對應畫面 |
|---|---|---|---|
| 台座 `platform_{basic, rainbow, gold, star}` | 1024 × 320 透明 PNG | 4 | S07、S21 |
| 小精靈 `sprite_{idle, proud, ok, full, oily, sugary, late, energy, cheer, sleepy}` | 512 × 512 透明 PNG（idle 可改 Lottie） | 10 | S05、S07、S10、S12 |
| 蘋果 `apple_{0_whole, 1_bite, 2_healthy}` | 768 × 768 透明 PNG | 3 | S03 |
| 升級特效 `levelup.json` | Lottie，≤ 300 KB，≤ 1.5 秒 | 1 | S14 |
| 跟練動作卡 `move_{march, jack_low, squat, lunge, plank, climber, leg_raise, stretch}` | 768 × 768 PNG（或團隊自拍 ≤ 10 秒循環影片、720p、靜音） | 8 | S12 |
| 迷因圖卡模板 `meme_{confession, redeemed, kidnapped}` | 1080 × 1920，上下各留 250 px 安全區 | 3 | S24 |
| 空狀態 `empty_{meals, friends, events, offline}` | 小精靈插圖 768 × 768 | 4 | 各頁 |
| App 圖示 | 1024 × 1024、**不透明**（iOS 要求）；Android adaptive 前景 1024 × 1024，主體在中央 66% | 1＋1 | — |
| 啟動畫面 | 置中圖示＋底色 `bg` | 1 | — |

- 檔名：全小寫英文＋底線，不用中文、不用空白。
- 交件：照 `assets/avatar/`、`assets/sprite/`、`assets/apple/`… 的資料夾結構放到共用雲端，技術組員複製進專案即可替換。
- **Placeholder 規則**：M1 時 Claude Code 會先產生同名的簡單色塊占位圖。美術交件＝同名覆蓋，不用改程式。

### 7.4 AI 重畫畫風（M3，`scripts/art/gen-art.mjs`）

美術人力不夠時，用 Gemini 或 OpenAI 的生圖模型照選定畫風重畫，**維持分層、可換頭髮／臉型／衣服**：

1. **金鑰**：存成 `%USERPROFILE%\.dorm-run\gemini-key.txt`（或 `openai-key.txt`）。不要放進專案、不要貼在對話裡；腳本只在執行時讀，不印出。
2. `npm run art -- probe`：列出帳號可用的生圖模型，畫一張小圖確認格式（約 1 張圖的費用）。
3. `npm run art -- style`：用目前的占位角色當參考，畫 3 張 4 頭身的畫風樣張（A 日系動畫賽璐璐、B 手遊立繪、C VTuber／Live2D 風；`--custom "<描述>"` 可加自訂）→ `art-work/style/sheet.png`，**人類挑一個**。
4. `npm run art -- layers --style A`：每張圖層把「選定樣張＋占位圖（構圖參考）」送給模型重畫 → 螢幕色去背 → 對位回同一張畫布 → 頭髮拆 `_fill`／`_line` → 臉、脖子、手腳膚色統一 → `art-work/out/A/preview.png` 預覽表。IoU 低的會列出來，用 `--only "<名稱>" --force` 單張重畫。
5. 看過預覽、在 App 試過沒問題 → `npm run art -- apply --style A` 同名覆蓋 `assets/`。之後跑占位圖產生器不會再動它們（雜湊不同）；要還原用 `git checkout assets/`。

- **AI 重畫的範圍**：臉型、衣服（15）、五官、膨脹臉頰、頭髮（12 → 24 檔）、頭飾、台座、小精靈、蘋果，約 70 張（Flash 級模型約 US$3、Pro 級約 US$10）。`body_*`、`blush`、`overlay_*` 保留占位圖（storybook 的 `blush` 換成透明圖）；跟練動作卡 `--group moves` 才畫。
- **收回時的對位**：五官（眼睛、眉毛、嘴巴）保留 AI 畫的大小和位置（照構圖參考的取景縮回畫布），只檢查中心偏移（超過 20 px 要重畫）；其他圖層照占位圖的外框對齊。圖的長寬比要跟構圖參考一樣（2:3），五官大小才準。
- **去背**：圖的邊框是哪個螢幕色就用哪個去背（AI 常自己換，例如衣服是綠的就改用洋紅底）；只有白底這種一般底色才從邊框往內淹水。
- **畫風專屬描述**：`scripts/art/catalog.mjs` 的 `STYLE_SETS`（storybook：點點眼、臉自帶腮紅、1 號衣服綠米色並指定洋紅底）；沒列的畫風用預設的二次元描述。
- 中間檔都在 `art-work/`（已 gitignore）；`--dry` 用假模型跑整個流程，不連網、不花錢。
- 交件前照 `/art-drop` 的檢查清單看一次（尺寸、透明背景、膨脹時有沒有錯位）。
- **沒有 API 金鑰**：用 `npm run art -- export` 產生工作包，交給 ChatGPT／Gemini／Codex／Gemini CLI 自己畫，再 `npm run art -- import` 收回（步驟與給 AI 的規則見 `docs/06_ART_AGENT_生圖代理指南.md`）。

---

## 8. 無障礙

- 文字對比 ≥ 4.5:1（第 2 節已檢查）；重要圖形 ≥ 3:1。
- VoiceOver／TalkBack：角色要有描述（例：「你的角色，膨脹 2 級，氣色普通」）；圖示按鈕要有 `accessibilityLabel`。
- 狀態不能只靠顏色：徽章一律「圖示＋文字」（🏃 還債中、✅ 還清了）。
- 支援系統字級放大、減少動態。
