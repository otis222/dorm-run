# 04 DESIGN｜視覺、互動與素材規格

> 給兩種人看：Claude Code（做元件與 tokens）、美術／UI 組員（交素材）。
> 色票是從中期簡報（奶油底、蜜桃橘、玫瑰粉、奶油黃、天空藍）抓的近似值，**UI 組員用 Canva 取色後更新本檔與 `src/theme/tokens.ts`**，並重跑對比度檢查。

---

## 1. 視覺方向

- 關鍵字：**暖、圓、可愛、宿舍日常、3D 公仔 3.5 頭身角色**。主視覺是使用者的 3D 公仔角色（3.5 頭身，可分開換上衣／下裝／鞋子／水果頭套／配件）與戴運動頭帶的貓咪小精靈（稿④⑧）。
- 角色正式畫風：**figure3d 3D 公仔風**（霧面黏土／乙烯基質感、圓潤立體體積、左上柔光、自然接觸陰影、點點眼、臉上自帶圓腮紅；主色奶油＋墨綠、水果頭套保留各自果色）。兩張拆件概念圖放在 `docs/art/concept_girl.jpg`、`docs/art/concept_boy.jpg`，由 AI 照拆件表與拆件小圖重畫各圖層（§7.4）。先前候選樣張 `docs/art/style_storybook.png`、`docs/art/style_B.png` 保留作參考。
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

### 7.1 角色圖層系統（v2：3D 公仔分件換裝）

- **三方合約**：`src/domain/avatarCatalog.json` 是圖層名稱、表情組合、配件槽位與裁切範圍的唯一來源；App（`src/domain/avatar.ts`）、占位圖產生器（`scripts/gen-placeholders.mjs`）、AI 重畫工作包（`scripts/art/catalog.mjs`）三邊共讀，增改名稱要三邊一起動。
- **畫布與比例**：1024 × 1536 px 透明 PNG，**所有角色圖層同畫布、同對位**（腳底中心 `x=512, y=1480`），App 直接疊圖不做位移。比例為 **3.5 頭身**（頭頂 92、下巴 489、肩 539、胸 648、腰 786、臀 885、胯下 965、膝 1203、腳踝 1401）；`AvatarHead` 裁切區與頭髮擺動支點由產生器自動寫入 `assetMap.ts` 的 `avatarLayout`（`headBox: (292.1, 68.5, 439.8)`、`headCenterY: 303.1`）。
- **圖層順序（下 → 上，見 `src/components/avatar/Avatar.tsx`）**：

| # | 圖層 | 檔名規則 | 數量 | 備註 |
|---|---|---|---|---|
| 1 | 後髮 | `hair_back_{1..19}_fill.png`＋`_line.png` | 19×2 | **戴水果頭套時藏起** |
| 2 | 身體 | `body_{normal, chubby, round}.png` | 3 | 脖子、軀幹皮膚、腿、簡化光腳、素色內搭短褲；**不畫手臂** |
| 3 | 鞋子 | `shoes_{classic, white, green, high, green_high, runner, slipon, dark}.png` | 8 | 含襪子，**三體型共用** |
| 4 | 下裝 | `bottom_<id>_{normal, chubby, round}.png`（14 款） | 42 | 短褲、單車褲、長褲、七分褲、百褶裙 |
| 5 | 上衣 | `top_<id>_{normal, chubby, round}.png`（14 款） | 42 | **手臂畫在上衣圖層**（袖子＋皮膚＋露出來的手），才會在軀幹前面 |
| 6 | 身上配件 | `extra_{wristband, watch, towel, bottle}_{normal, chubby, round}.png` | 12 | 對應各體型的手腕、脖子、右手 |
| 7 | 臉型 | `face_{1..3}.png`（圓臉、鵝蛋臉、方圓臉） | 3 | 含耳朵、小鼻子與圓形粉色腮紅（不再有獨立 `blush` 圖層） |
| 8 | 膨脹臉頰 | `cheeks_puff.png` | 1 | `puff ≥ 2` 時淡入 |
| 9 | 眼睛 | `eyes_{dot, laugh, wink, star, happy, closed}.png` | 6 | 表情（`expr_*` 7 種）在 `avatarCatalog.json` 對應眼睛＋嘴巴 |
| 10 | 嘴巴 | `mouth_{smile, laugh, o, grin, smirk}.png` | 5 | — |
| 11 | 氣色 | `overlay_tired.png`、`overlay_pimples.png`、`overlay_glow.png` | 3 | 保留半透明特效圖層 |
| 12 | 臉上配件 | `extra_glasses.png` | 1 | 畫在臉上、瀏海下面 |
| 13 | 前髮 | `hair_front_{1..19}_fill.png`＋`_line.png` | 19×2 | 與頭套、頭上配件一起隨 `headCenterY` 微幅擺動 |
| 14 | 水果頭套 | `hood_{apple, strawberry, pineapple, peach, orange, grape, watermelon, lemon, dragonfruit, blueberry, kiwi, cherry}.png` | 12 | 包住整顆頭、開口露出臉與瀏海；**戴頭套時藏起後髮與頭上配件** |
| 15 | 頭上配件 | `extra_{headphones, headband, cap}.png` | 3 | 戴頭套時不顯示 |

- **哪些分體型**：身體（`body_*`）、上衣（`top_*`）、下裝（`bottom_*`）、身上配件（`extra_{wristband, watch, towel, bottle}_*`）各分 `normal`／`chubby`／`round` 三張；臉、五官、頭髮、鞋子、水果頭套與臉／頭上配件不分體型。
- **膝蓋以下共用**：三種體型的小腿中心都是 `x=512±62`、小腿肚寬 84、腳踝寬 62，大腿從各體型臀部斜接到共用膝蓋、長褲褲口落到共用腳踝，所以**同一張鞋子（含襪子）圖**三種體型都能直接對齊。
- **手臂在上衣**：`body_*` 不畫手臂，手臂與雙手（袖子＋皮膚＋露出來的手）統一畫在 `top_*_<體型>`，確保手臂在軀幹前面、袖長與服裝款式一致。非短版上衣下擺會蓋住所有下裝褲頭，`top_crop` 例外刻意露出軀幹皮膚的腰部。
- **配件位置（slot）**：`avatarCatalog.json` 的 `extras` 定義三種槽位——`face`（`extra_glasses`，臉上／瀏海下）、`head`（`extra_headphones`、`extra_headband`、`extra_cap`，頭上，戴頭套時隱藏）、`body`（`extra_wristband`、`extra_watch`、`extra_towel`、`extra_bottle`，身上分三體型）。
- **髮色可換**：頭髮拆成 `_fill`（純白剪影，App 用 `tintColor` 上色，提供 6 種髮色）＋`_line`（陰影與高光，不上色）兩層。
- **縮圖裁切範圍（`regions`，1024×1536 畫布 px）**：寫在 `avatarCatalog.json`，換裝選項格（`LayerCrop`）裁切與占位圖／AI 重畫邊界檢查共用：

| 區域 | `(x, y, w, h)` | 對應圖層 |
|---|---|---|
| `head` | `(292, 68, 440, 440)` | 臉型、五官、臉上配件、頭像裁切基準 |
| `hood` | `(232, 6, 560, 580)` | 水果頭套、頭上配件（頂端 ≥ 8 px 留在畫布內） |
| `face` | `(352, 262, 320, 250)` | 表情縮圖（眼睛＋嘴巴） |
| `top` | `(180, 500, 664, 540)` | 全部上衣（含三體型手臂） |
| `bottom` | `(270, 770, 484, 650)` | 全部下裝（腰到腳踝） |
| `shoes` | `(360, 1290, 304, 200)` | 鞋子與襪子 |
| `body` | `(180, 470, 664, 1020)` | 身體與身上配件 |

- **眨眼與膨脹**：`eyes_closed` 只畫柔和的向下閉眼弧線（不用膚色補丁），收圖時自動借 `eyes_dot` 的眉毛（眨眼時眉毛不會閃掉），App 在睜眼表情時淡出睜眼、淡入閉眼；膨脹由 App 對身體群組縮放＋`puff ≥ 2` 疊 `cheeks_puff`。`round` 體型一律畫成**圓滾滾、可愛、有精神**（像吹飽的氣球），不畫邋遢。

### 7.2 好友看到的角色（隱私規則）

- 好友、陌生人看到的角色**一律用 `normal` 體型**（`body_normal`、`top_*_normal`、`bottom_*_normal`、身上配件 `*_normal`），只疊膨脹與氣色（對方開 `share_puff` 時）。真實體型（由 BMI 決定）**只有本人看得到**。
- 動態牆、排行、地圖 marker 只用 `AvatarHead`。

`profiles.avatar`（AvatarConfig v2，見 `src/domain/types.ts` 的 `DEFAULT_AVATAR`）只存外觀選擇，不存體型與狀態；v1 舊資料讀入時由 `normalizeAvatar` 自動轉成最接近的 v2：
```json
{
  "v": 2,
  "face": "face_1",
  "expression": "expr_smile",
  "hair": "hair_1",
  "hairColor": "#6B4A3A",
  "top": "top_raglan",
  "bottom": "bottom_trim_shorts",
  "shoes": "shoes_classic",
  "hood": null,
  "extra": null,
  "platform": "platform_basic"
}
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

美術人力不夠時，用 Gemini 或 OpenAI 的生圖模型（或外部生圖代理，見 `docs/06`）照選定畫風重畫，**維持分層、可換頭髮／臉型／上衣／下裝／鞋子／水果頭套／配件**：

1. **金鑰**：存成 `%USERPROFILE%\.dorm-run\gemini-key.txt`（或 `openai-key.txt`）。不要放進專案、不要貼在對話裡；腳本只在執行時讀，不印出。
2. `npm run art -- probe`：列出帳號可用的生圖模型，畫一張小圖確認格式（約 1 張圖的費用）。
3. `npm run art -- style`：需要另挑畫風時，用占位角色畫候選樣張 → `art-work/style/sheet.png`；`figure3d` 已定案直接用兩張拆件表（`concept_girl.jpg`、`concept_boy.jpg`）作畫風參考。
4. `npm run art -- layers --style figure3d`（或 `export --style figure3d` → 外部生圖 → `import --style figure3d`）：每張圖層附上「畫風參考（兩張拆件表）＋已畫好的相依設計參考＋對應拆件小圖＋占位構圖參考」重畫 → 去背 → 對位回 1024×1536 畫布 → 頭髮拆 `_fill`／`_line` → 臉、手與握水壺膚色統一 → `art-work/out/figure3d/preview.png` 預覽表。不合格項目會列出，可單張重畫覆蓋。
5. 看過預覽、在 App 試過沒問題 → `npm run art -- apply --style figure3d` 同名覆蓋 `assets/`。之後跑占位圖產生器不會再動它們（雜湊不同）；要還原用 `git checkout assets/`。

- **AI 重畫的範圍（約 193 張）**：臉 3、身體 3（`body_*`：脖子、軀幹、腿、光腳、內搭短褲，膚色照 `face_1`）、上衣 42（14×3）、下裝 42（14×3）、鞋子 8、眼睛 6、嘴巴 5、膨脹臉頰 1、前髮 19、後髮 19（共 38→76 檔）、水果頭套 12、配件 16（頭臉 4＋身上 4×3）、台座 4、小精靈 10、蘋果 3，合計 193 張。`overlay_*` 保留占位圖；跟練動作卡加 `--group moves` 才畫。
- **奶油色**：奶油色下裝／懶人鞋的提示詞指定淡象牙白（約 `#F3EBDD`），明講不要桃色／膚色（第一輪畫得跟光腿同色，看起來像沒穿）。
- **收圖的自動修正**：去背後畫裡殘留的明顯螢幕色用旁邊顏色補；下裝與身體另外清「兩腿貼在一起的細縫」混到的底色（保留陰影深淺）。
- **`figure3d` 參考結構**：畫風參考為兩張拆件表（`concept_girl.jpg`、`concept_boy.jpg`），各部件再附對應拆件小圖（`refs/`，約 100 px，僅供設計參考）；上衣／下裝／身上配件先畫 `normal`，`chubby`／`round` 拿 `normal` 當設計參考；後髮拿同編號前髮當設計參考。
- **收回時的對位（五官保留大小）**：眼睛與嘴巴設 `keepSize: true`，保留 AI 畫的大小和位置（照頭部放大的取景縮回畫布），只檢查中心偏移（超過 20 px 標記重畫）；其他圖層照占位圖外框對位。圖的長寬比須與構圖參考一致（2:3），五官大小才準。
- **去背改進（`scripts/art/image.mjs` `keyOut`）**：
  - 外部 AI 圖以原圖解析度處理（長邊上限 2048 px、不低於工作尺寸），避免先縮再放變糊。
  - 只對距離「確定是背景」約 3 px 內的邊緣帶做去背、扣色與壓溢色，**保護畫的內部顏色**（綠葉、墨綠服裝、彩虹台座綠圈不會被壓灰）。
  - 邊緣帶像素視為「最近畫內像素」與背景色的混合，用向量投影重算透明度並還原為畫內顏色（殘差 ≤ 60 才替換），消除顆粒狀暗點與白邊且不傷輪廓線。
  - 有綠色元素的圖層（墨綠服裝／鞋／配件、有葉子或綠皮的頭套）指定洋紅底（`#FF00FF`）；粉紅／紫色為主的頭套（水蜜桃、火龍果、葡萄、藍莓）指定綠底（`#00FF00`）。
- 中間檔都在 `art-work/`（已 gitignore）；`--dry` 用假模型跑整個流程，不連網、不花錢。
- 交件前照 `/art-drop` 的檢查清單看一次（尺寸、透明背景、膨脹時有沒有錯位）。
- **沒有 API 金鑰**：用 `npm run art -- export --style figure3d` 產生工作包，交給 ChatGPT／Gemini／Codex／Gemini CLI 自己畫，再 `npm run art -- import --style figure3d` 收回（規則見 `docs/06_ART_AGENT_生圖代理指南.md`）。

---

## 8. 無障礙

- 文字對比 ≥ 4.5:1（第 2 節已檢查）；重要圖形 ≥ 3:1。
- VoiceOver／TalkBack：角色要有描述（例：「你的角色，膨脹 2 級，氣色普通」）；圖示按鈕要有 `accessibilityLabel`。
- 狀態不能只靠顏色：徽章一律「圖示＋文字」（🏃 還債中、✅ 還清了）。
- 支援系統字級放大、減少動態。
