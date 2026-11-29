# 生圖代理指南（給 GPT／Gemini 的 agent 文件）

> **2026-11-29 起角色改成 v3 整隻斜側面公仔**（docs/04 §7.1）：12 套 × 3 體型整隻畫，工作包 `art-work/handoff/figure3d_whole/`，收圖用 `node scripts/art/characters.mjs build`。下面的分層換裝流程（`npm run art -- …`、`figure3d` 工作包）只剩小精靈、蘋果、台座、跟練卡這類非角色素材還能參考；**不要再 apply 換裝圖層**。

> 把這份文件交給有生圖能力的 AI（ChatGPT、Gemini、Codex CLI、Gemini CLI…），它就能照提示詞把角色與素材重畫成新畫風——**專案裡不用放任何 API 金鑰**。
> 你（AI）只負責「畫」；去背、對位、頭髮拆兩層（才能換髮色）、統一膚色，都由專案腳本 `npm run art -- import` 處理。
> 背景知識：角色是分層紙娃娃（可換頭髮、臉型、衣服），規格在 `docs/04_DESIGN_視覺與素材規格.md` §7；提示詞來源是 `scripts/art/catalog.mjs`。

---

## 0. 你的任務

你是「圍觀跑操場」App 的美術代理。照**工作包**（`art-work/handoff/…`）裡的提示詞與參考圖，**一次畫一張**，存成指定檔名，畫完跑 `import` 檢查，不合格的重畫。最後停下來讓人類看預覽。

## 1. 選一種方式

| 方式 | 什麼時候用 | 怎麼做 |
|---|---|---|
| **A：專案腳本直接呼叫 API** | 你的環境已經有 `GEMINI_API_KEY` 或 `OPENAI_API_KEY`（例如 Gemini CLI） | 跑 `npm run art -- probe` → `npm run art -- style` →（人類挑）→ `npm run art -- layers --style <代號>`。**不要印出、不要寫下金鑰。** |
| **B：用你自己的生圖工具**（建議） | Codex CLI、Gemini CLI（nanobanana 擴充）、或任何能讀檔、附圖生圖、存檔的 agent | 照第 3、4 節 |
| **C：聊天介面，人類手動** | ChatGPT／Gemini 網頁或 App | 人類照 `JOBS.md` 每一節：依序上傳附圖 → 貼上提示詞 → 下載 → 改名存進 `outputs/` |

## 2. 硬性規則（不能違反）

1. **只寫入** `art-work/handoff/**/outputs/`（方式 A 例外：腳本自己寫 `art-work/`）。不要改專案其他檔案、不要 `git commit`、**不要跑 `npm run art -- apply`**（人類看過預覽、在 App 試過才套用）。
2. 不要讀或印出 `.env`、`%USERPROFILE%\.dorm-run\` 裡的金鑰檔；不要把任何金鑰寫進檔案、指令輸出或對話。
3. 提示詞**整段照貼**，不要改寫、翻譯、加字；附圖**照 `attach` 的順序**附加（提示詞裡的 Image 1／2／3 就是這個順序）。
4. 畫面不能有文字、浮水印、簽名、邊框、地板陰影；背景是提示詞指定的**單一平塗螢幕色**（綠 `#00FF00` 或洋紅 `#FF00FF`），角色身上不要出現那個顏色。
5. 角色設計原則：可愛、有精神。`round` 體型＝像吹飽的氣球，**整潔可愛、不畫邋遢、不畫醜**；不要加任何評論身材、體重的元素或文字。
6. 頭髮一律畫**灰色**（提示詞有寫）：App 會自己換髮色，畫成彩色頭髮會讓換色失效。
7. 原創畫風：不要模仿特定作品、角色或品牌。

## 3. 第一階段：畫風樣張（3 張給人類挑）

1. 跑 `npm run art -- export --stage style`
2. 讀 `art-work/handoff/style/JOBS.md`（或 `jobs.json`）。每一項都附上 `reference.png`（目前的占位角色），照提示詞畫一張**完整角色、白底**，存成 `outputs/A.png`、`outputs/B.png`、`outputs/C.png`。
3. 跑 `npm run art -- import --stage style` → 產生 `art-work/style/sheet.png`（左邊是目前的占位角色）。
4. **停下來**：請人類看 `sheet.png` 選一個代號（A／B／C）。人類想要別的畫風：`npm run art -- export --stage style --custom "<英文畫風描述>"` 會多一項 `X`。

## 4. 第二階段：圖層重畫（人類選好代號之後）

1. 跑 `npm run art -- export --style <代號>`（v2 `figure3d` 約 193 張）。`JOBS.md` 只列還沒畫的（`outputs/` 已有的跳過）；要重畫已畫過的加 `--redo "<regex>"`（舊檔自動備份到 `outputs/_replaced/`）。想分批就加 `--group avatar`、`--group sprite,platform,apple`，或 `--only "top_|face_"`。
2. 讀 `art-work/handoff/<代號>/jobs.json`，**照 `order` 由小到大**一張一張做：
   - **附圖**：`attach` 陣列，依序附加（最前面是畫風參考——可以是單張 `style.png`，或是多張拆件表如 `figure3d` 的 `concept_girl.jpg`、`concept_boy.jpg`；接著可能有已畫好的 `outputs/<前一張>.png` 及／或 `refs/` 內的拆件小圖當設計參考；最後一張是 `guides/<名稱>.png` 構圖參考）。
   - **提示詞**：`prompt` 整段。
   - **長寬比**：`aspect`（工具做不到就用最接近的）。
   - **存成**：`output`（例：`outputs/outfit_2_chubby.png`）。
   - **`after`** 列出的那幾張要先畫好（它們就是設計參考圖）。
3. 每畫完 10 張左右跑一次 `npm run art -- import --style <代號>`，看每一行：
   - `IoU 0.9x` → OK。
   - `⚠️ 對位差`／`⚠️ 比例跑掉` → 多畫了別的部位、形狀差太多、或背景不是單色 → **重畫那一張、覆蓋同名檔**，再 import。
   - 最後幾行會列出「要重畫」「還沒畫」。
4. 全部 OK 之後**停下來回報人類**：
   - 預覽：`art-work/out/<代號>/preview.png`（12 個換裝組合）、`preview_items.png`（小精靈、台座、蘋果）
   - 人類確認後才會自己跑 `npm run art -- apply --style <代號>`

## 5. 工作包內容

```
art-work/handoff/<代號>/
  style.png 或多張畫風參考圖（例：concept_girl.jpg、concept_boy.jpg，每一張都要附）
  refs/            可選：各部件的設計參考小圖（低解析度裁切，僅看設計）
  guides/          每張圖層的構圖參考：灰階／占位色的部位，畫在螢幕色背景上
  jobs.json        工作清單（機器讀這個）
  JOBS.md          同一份清單（人看這個；聊天介面手動用）
  outputs/         ← 你畫好的圖放這裡
```

`jobs.json` 每一項：

| 欄位 | 意思 |
|---|---|
| `order` | 順序（照這個畫） |
| `name` | 圖層名稱（例：`hair_front_3`、`outfit_2_round`、`sprite_oily`） |
| `group` | avatar／platform／sprite／apple／moves |
| `after` | 要先畫好的圖層（設計參考） |
| `aspect` | 長寬比（例：`2:3`、`1:1`、`21:9`） |
| `keyName`、`keyColor` | 背景要用的螢幕色 |
| `attach` | 要附的圖，依序 |
| `prompt` | 提示詞（英文，整段照貼） |
| `output` | 存檔路徑（相對於工作包） |

## 6. 常見狀況

- **工具一次只能附一張圖**：只附 `guides/<名稱>.png`，並在提示詞最前面加一行 `Art style: …`（從 `art-work/handoff/style/jobs.json` 裡人類選的那一項 `prompt` 的 `Art style:` 那一行複製）。位置、大小 import 會自動對齊。
- **背景沒照指示（例如白底）**：import 會自動改用「從邊框往內淹水」去背，大多可以用；但很淺的顏色可能被當成背景 → 被標「對位差」時重畫，提示詞前面再強調一次背景色。
- **透明背景**：可以，import 直接用。
- **只能下載 JPG**：存成同名 `.jpg`（例：`outputs/face_2.jpg`），import 一樣讀得到。
- **圖的大小、長寬比跟要求不同**：沒關係，會自動縮放對位；但**不要裁掉部位**（整個部位都要在畫面裡）。
- **畫出整個角色而不是單一部位**（常見於頭髮、五官）：重畫，並把提示詞的 `Redraw ONLY this layer` 那句放在最前面。

## 7. 直接複製給 AI 的指令範例

第一階段（畫風樣張）：

```text
請讀 docs/06_ART_AGENT_生圖代理指南.md，用「方式 B」做第一階段：
跑 export --stage style，照 JOBS.md 畫 A、B、C 三張存進 outputs/，跑 import --stage style，
然後停下來，告訴我 art-work/style/sheet.png 在哪裡。遵守第 2 節的硬性規則。
```

第二階段（人類選好畫風之後）：

```text
我選畫風 A。請照 docs/06 第 4 節：跑 export --style A，照 jobs.json 的順序把全部圖層畫完，
每 10 張跑一次 import，重畫被標 ⚠️ 的。全部 OK 後回報預覽路徑和重畫過哪些。不要跑 apply、不要 commit。
```

聊天介面（方式 C，人類自己操作）：

1. 開 `art-work/handoff/<代號>/JOBS.md`，從第 1 節開始。
2. 在 ChatGPT／Gemini 新對話：依序上傳「附圖」那一行列的檔案 → 貼上 ```text 區塊的提示詞 → 送出。
3. 下載結果，改名成「存成」那一行的檔名，放進 `outputs/`。
4. 每 10 張在專案資料夾跑一次 `npm run art -- import --style <代號>`。
