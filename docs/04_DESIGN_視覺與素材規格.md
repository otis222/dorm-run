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
| 膨脹 | v3 整隻圖：膨脹 2 級換胖一號、3 級再胖一號的圖（不拉寬，頭不變形）；換圖時淡入淡出＋橫向彈一下（scaleX 1.06 → spring damping 6 回 1）；減少動態時只淡入 |
| 消風 | 先 squash 再回彈，配「嘶～」小字特效 |
| 食物小山（`FoodHill`／`useHill`） | 一層 0.3 秒、整段最多 0.9 秒：加層＝從上面掉下來、角色被頂起跳一下；減層＝往左右滑走、角色降下來。三層起左右晃 0.8／1.4／2 度、單程 1.7 秒。角色會縮小一點讓位，矮螢幕（< 740 pt）舞台總高度不變。減少動態時直接換、不晃。只有本人看得到 |
| 彈跳 | 一律 `withSpring(值, spring(damping))`（`tokens.ts`）。Reanimated 4 預設質量 4、硬度 900，只給 damping 會晃十秒以上 |
| 小精靈 | idle 上下浮動 2 秒一循環；反應時彈跳一次 |
| 開場漸變（S02） | 滑桿驅動體型交叉淡化、膨脹、氣色、背景色，全部用 Reanimated shared value |
| 獎勵亮片（`Celebrate`） | 均衡的一餐（S10）、還債完成（S12：全部還清 26 顆＋「全部還清」膠囊，還一部分 12 顆）、跟練完成：從中心噴一次、1.5 秒內飄落淡出，不循環；減少動態時不出現。只給「吃得均衡」和「有動」，不給「吃得少」 |
| 跟練圖會動（`MoveFigure`） | 兩張圖輪流：鏡像換邊，或跟站姿（`01_apple_normal`）交替；換格時輕微壓縮回彈；0.6–3 秒一格 |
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

### 7.1 角色（v3：整隻斜側面公仔，2026-11-29 起）

- **不再拆件換裝**：12 套造型，每套畫成**一整隻** 3D 公仔（斜側面約 15–20°、同一個站姿），照人類給的 12 隻參考圖（`art-work/handoff/figure3d_whole/ref_grid.jpg`）。角色 id 依參考圖順序：`01_apple`、`02_strawberry`、`03_pineapple`、`04_peach`、`05_orange`、`06_grape`、`07_watermelon`、`08_lemon`、`09_dragonfruit`、`10_blueberry`、`11_kiwi`、`12_cherry`（`src/domain/avatar.ts` 的 `CHARACTERS`）。
- **體型**：每套 `normal`／`chubby`／`round` 三張，臉、表情、頭髮、頭套、衣服、鞋子一樣，只有身體變圓；`round` 一律畫成**圓滾滾、可愛、有精神**，不畫邋遢。檔名 `assets/characters/<id>_<體型>.png`（共 36 張）。
- **畫布**：1024 × 1536 透明 PNG；收圖時統一成**頭頂 y=100、腳底 y=1480、左右置中**（`scripts/art/characters.mjs build`：去背、只留角色、統一身高、自動算圓形頭像的裁切框，寫進 `src/components/avatar/characterMap.ts`）。還沒畫好的那套先從參考圖裁暫時圖（chubby／round 用橫向拉寬代替，預覽表標橘色方塊）。
- **膨脹**：不拉寬（頭會變形），改成**換胖一號的圖**——欠債膨脹 2 級胖一號、3 級再胖一號（最多 `round`；`displayBuild`）；換圖時淡入淡出＋橫向彈一下（減少動態時只淡入）。
- **表情與氣色**：整隻圖的表情固定微笑、不眨眼；氣色改成角色周圍的特效（疲憊＝頭上一朵灰灰的小雲＋一滴汗、有活力＝頭旁邊的閃亮光點），小精靈反應時頭旁邊冒小圖示（開心＝愛心、驚訝＝驚嘆號、想睡＝zzz）。舊的 `overlay_*` 半透明圖層不再使用。
- **頭像**：`AvatarHead` 一律裁 `normal` 那張的頭部框（頭套＋臉）。
- **台座**：沿用 `platform_*`（1024 × 320，畫在腳底下）。
- **舊版（v2 分件換裝）已停用**：換裝圖層 217 張已從 `assets/avatar/` 刪除（2026-11-29 人類同意；那裡只剩台座 `platform_*`），`scripts/gen-placeholders.mjs` 也不再把它們寫進 App（`--out` 仍會輸出給舊的 AI 重畫流程當參考）。`avatarCatalog.json` 留著做舊資料轉換：讀到 v1／v2 的 `profiles.avatar` 時，`normalizeAvatar` 把戴水果頭套的轉成同一種水果的那一隻，其他轉成預設（蘋果）。**不要再跑 `npm run art -- apply --style figure3d`**（會把換裝圖層寫回來）。

### 7.2 好友看到的角色（隱私規則）

- 好友、陌生人看到的角色**一律從 `normal` 起算**，只有對方開著 `share_puff` 時才跟著膨脹換圖；真實體型（由 BMI 決定）**只有本人看得到**。
- 動態牆、排行、收件匣、地圖 marker 只用 `AvatarHead`（一律 `normal` 的頭）。

`profiles.avatar`（AvatarConfig v3，見 `src/domain/types.ts` 的 `DEFAULT_AVATAR`）只存選了哪一隻與台座，不存體型與狀態：
```json
{ "v": 3, "character": "01_apple", "platform": "platform_basic" }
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
