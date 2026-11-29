// 整隻公仔（斜側面）工作包：角色不再拆件換裝，每個造型直接請外部 GPT 畫成一整隻 3D 公仔。
// 附圖只用人類給的 3 張（兩張拆件概念圖＋12 隻斜側面成品），不另做版面參考圖；每張只用文字描述。
// 12 套造型（照參考圖那 12 隻）× 3 種體型（normal／chubby／round）＝ 36 張。
// 只產生工作包：不動 assets/、不改 App；去背、接進 App 等 App 改成整隻圖以後再做。
//
// 用法（在專案根目錄）：
//   node scripts/art/test-3q.mjs export   產生 art-work/handoff/figure3d_whole/
// 選項：--pack <資料夾>（工作包）、--grid <12 隻斜側面參考圖>（預設 art-work/style/figure3d_3q_grid.jpg）
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const PACK = path.resolve(opt('pack', 'art-work/handoff/figure3d_whole'));
const GRID = path.resolve(opt('grid', 'art-work/style/figure3d_3q_grid.jpg'));

/** 附圖：順序同人類給的（女生拆件圖、男生拆件圖、12 隻斜側面成品） */
const REFS = [
  { file: 'concept_girl.jpg', src: path.join(ROOT, 'docs/art/concept_girl.jpg') },
  { file: 'concept_boy.jpg', src: path.join(ROOT, 'docs/art/concept_boy.jpg') },
  { file: 'ref_grid.jpg', src: GRID },
];
const ATTACH = REFS.map((r) => `\`${r.file}\``).join('、');

const KEY = {
  magenta: { hex: '#FF00FF', zh: '洋紅' },
  green: { hex: '#00FF00', zh: '綠' },
};

const STYLE =
  'soft 3D collectible vinyl-toy figure: smooth matte clay/vinyl surfaces, soft rounded volumes, soft studio light from the upper left, gentle ambient occlusion, no ink outlines';

const FACE =
  'a round face with small glossy dark-brown dot eyes (each with one white highlight), tiny soft eyebrows, soft round pink blush and a gentle closed-mouth smile';
const FACE_LAUGH =
  'a round face with the eyes happily closed in two soft upward ^ ^ arcs, tiny soft eyebrows, soft round pink blush and a small open smile';

const HAIR = {
  bob: 'short brown hair: a rounded bob with side-swept bangs showing in the hood opening',
  long: 'long straight dark-brown hair with bangs, flowing out from under the hood down past the shoulders',
  pigtails:
    'golden-blonde hair with side-swept bangs and two low pigtails sticking out on both sides below the hood',
  gray: 'a silver-gray short bob with side-swept bangs',
  curly: 'brown hair with big bouncy curls spreading out from under the hood down to the shoulders',
};

const TEE =
  'a cream sporty T-shirt with forest-green short sleeves, a forest-green crew neckband and a small shield emblem on the left chest';
const POLO =
  'a cream short-sleeve polo shirt with a forest-green collar and buttoned placket, forest-green short sleeves and a small shield emblem on the left chest';
const PULLOVER =
  'a cream half-zip track pullover with a forest-green stand collar and short zipper, forest-green long sleeves with cream stripes, a front kangaroo pocket and a small shield emblem on the left chest';
const JACKET =
  'a cream full-zip track jacket with a forest-green stand collar, a center zipper, forest-green long sleeves with cream outer stripes, side pockets and a small shield emblem on the left chest';
const SHORTS =
  'forest-green athletic shorts with cream side stripes and curved cream hem trim, bare legs, white crew socks with two forest-green stripes';
const TRACK =
  'long forest-green track pants with cream side stripes down both legs and gathered ankle cuffs';
const SNEAKERS = 'chunky rounded white low-top toy sneakers';

/**
 * 12 套造型，照參考圖由左到右、由上到下。label＝參考圖上的標籤（有幾個跟畫的不一樣，描述照畫的寫）；
 * drawn＝參考圖上畫的體型；twin＝參考圖上穿同一套、normal 體型的那隻（畫 normal 時對照）。
 */
const LOOKS = [
  {
    id: 'apple',
    zh: '蘋果',
    label: '衣1 髮1',
    tag: 'red apple hood',
    hood: 'a glossy red apple hood with a curved brown stem and a green leaf on top',
    hair: HAIR.bob,
    wear: [TEE, SHORTS],
  },
  {
    id: 'strawberry',
    zh: '草莓',
    label: '衣2 髮1',
    tag: 'red strawberry hood',
    hood: 'a bright red strawberry hood dotted with tiny yellow seeds, with a green leafy calyx crown on top',
    hair: HAIR.bob,
    wear: [PULLOVER, TRACK],
  },
  {
    id: 'pineapple',
    zh: '鳳梨',
    label: '衣3 髮1',
    tag: 'yellow pineapple hood',
    hood: 'a golden-yellow pineapple hood with a sculpted diamond crisscross texture and a spiky green leaf crown on top',
    hair: HAIR.bob,
    wear: [JACKET, TRACK],
  },
  {
    id: 'peach',
    zh: '水蜜桃',
    label: '衣4 髮1',
    tag: 'pink peach hood',
    hood: 'a soft pastel-pink peach hood with a tiny stem and a green leaf on top',
    hair: HAIR.bob,
    wear: [POLO, SHORTS],
  },
  {
    id: 'orange',
    zh: '橘子',
    label: '衣5 髮1',
    tag: 'orange hood',
    hood: 'a bright tangerine-orange hood with a tiny stem, a green leaf on top and a little orange-slice accent on the upper side',
    hair: HAIR.bob,
    wear: [TEE, SHORTS],
  },
  {
    id: 'grape',
    zh: '葡萄',
    label: '衣2 chubby 髮1',
    tag: 'purple grape hood',
    drawn: 'chubby',
    twin: { label: '衣2 髮1', tag: 'red strawberry hood' },
    hood: 'a purple grape-cluster hood made of glossy round grapes, with a brown stem and a green leaf on top',
    hair: HAIR.bob,
    wear: [PULLOVER, TRACK],
  },
  {
    id: 'watermelon',
    zh: '西瓜',
    label: '衣3 round 髮1',
    tag: 'green watermelon hood',
    drawn: 'round',
    twin: { label: '衣3 髮1', tag: 'yellow pineapple hood' },
    hood: 'a green watermelon hood with dark-green wavy stripes and a curly green tendril stem on top',
    hair: HAIR.bob,
    wear: [JACKET, TRACK],
  },
  {
    id: 'lemon',
    zh: '檸檬',
    label: '衣1 髮2',
    tag: 'yellow lemon hood',
    hood: 'a sunny yellow lemon hood with a tiny stem and a green leaf on top',
    hair: HAIR.long,
    wear: [TEE, SHORTS],
  },
  {
    id: 'dragonfruit',
    zh: '火龍果',
    label: '衣1 髮3',
    tag: 'pink dragon-fruit hood',
    hood: 'a vivid pink dragon-fruit hood with green-tipped scales around the outside and a creamy white inner rim dotted with tiny black seeds around the face',
    hair: HAIR.bob,
    face: FACE_LAUGH,
    wear: [JACKET, TRACK],
    // 粉紅果皮太接近洋紅，改用綠底（同 catalog 的 hood_dragonfruit）
    key: 'green',
  },
  {
    id: 'blueberry',
    zh: '藍莓',
    label: '衣1 髮4',
    tag: 'blue blueberry hood',
    hood: 'a deep blue-purple blueberry hood with a crown-shaped calyx and a green leaf on top',
    hair: HAIR.pigtails,
    wear: [TEE, SHORTS],
  },
  {
    id: 'kiwi',
    zh: '奇異果',
    label: '衣1 髮5',
    tag: 'brown kiwi hood',
    hood: 'a fuzzy brown kiwi hood whose face opening is rimmed with bright green kiwi flesh, a pale inner ring and tiny black seeds',
    hair: HAIR.gray,
    wear: [JACKET, SHORTS],
  },
  {
    id: 'cherry',
    zh: '櫻桃',
    label: '衣1 髮6',
    tag: 'red cherry hood',
    hood: 'a hood made of two big glossy red cherries side by side, with green stems and a green leaf on top',
    hair: HAIR.curly,
    wear: [POLO, SHORTS],
  },
];

/** 體型（措辭沿用 catalog 的 BUILD：不評價胖瘦，圓體型一律可愛、有精神） */
const BUILDS = {
  normal: { text: 'the normal build: an average 3.5-head toy-figure body' },
  chubby: {
    text: 'the chubby build: a chubby, soft and round 3.5-head toy-figure body with a softer round tummy and fuller arms and legs',
    like: { label: '衣2 chubby 髮1', tag: 'purple grape hood' },
  },
  round: {
    text: 'the round build: a very round 3.5-head toy-figure body like a cute inflated balloon — cheerful, tidy and full of energy, never sloppy',
    like: { label: '衣3 round 髮1', tag: 'green watermelon hood' },
  },
};
const BUILD_ORDER = ['normal', 'chubby', 'round'];

const fig = (x) => `the figure labeled "${x.label}" in image 3 (the one with the ${x.tag})`;

function lookLine(look) {
  return `Look: ${look.face ?? FACE}; ${look.hair}; ${look.hood}; ${look.wear.join('; ')}; ${SNEAKERS}.`;
}

function rules(look) {
  const key = look.key ?? 'magenta';
  return [
    'Rules:',
    `1. Same style as the references — ${STYLE}.`,
    '2. Same three-quarter view and the same calm standing pose as the figures in image 3. The whole figure is visible, nothing cropped.',
    '3. Portrait 2:3 picture: the figure centered left to right, the soles of the shoes a little above the bottom edge, free space above the hood. Draw the character at the same size as in the other pictures of this set.',
    `4. Everything outside the character is perfectly flat pure ${key} (${KEY[key].hex}) — no gradient, no floor, no ground shadow, no platform, no props. Keep the character's own colors exactly as in image 3; the background color must not appear on the character.`,
    '5. No text, no labels, no watermark, no signature.',
  ];
}

/** 每一套的第 1 張（新對話、附 3 張參考圖）：normal 體型 */
function firstPrompt(look) {
  const target = look.twin
    ? `Draw ONE full-body figure: ${fig(look)}, but in the normal build — ${fig(look.twin)} wears the same outfit on the normal build.`
    : `Draw ONE full-body figure: ${fig(look)}, in the normal build.`;
  return [
    'Image 1 and image 2 — STYLE REFERENCES: the breakdown sheets of our 3D collectible vinyl-toy character (female set and male set). Use them for the style, materials and colors, and for the design details of the fruit hoods, hair, clothes and shoes.',
    'Image 3 — LOOK REFERENCE: twelve finished full-body figures of our character in three-quarter view, each with a label under it.',
    '',
    target,
    `Copy that figure exactly as it is drawn — face, expression, hair, hood, clothes, socks, shoes and pose${look.twin ? '; only the body changes to the normal build' : ''}. If the label and the drawing disagree, follow the drawing.`,
    lookLine(look),
    `Build: ${BUILDS.normal.text}.`,
    ...rules(look),
  ].join('\n');
}

/** 同一個對話接著畫：chubby／round */
function nextPrompt(look, build) {
  const b = BUILDS[build];
  const like =
    look.drawn === build
      ? `exactly like ${fig(look)} — that is this same figure`
      : `like ${fig(b.like)}`;
  return [
    `Now draw the SAME figure again in the ${build} build: ${fig(look)}. Use the normal-build picture of it you just drew as the base (if it is attached, it is image 4; images 1–3 are the same references as before).`,
    'Keep everything else exactly the same: face, expression, hair, hood, clothes design and colors, socks, shoes, pose, three-quarter angle, head size and total height. Only the body becomes rounder.',
    `Build: ${b.text} — ${like}.`,
    lookLine(look),
    ...rules(look),
  ].join('\n');
}

function buildJobs() {
  const jobs = [];
  LOOKS.forEach((look, i) => {
    const no = String(i + 1).padStart(2, '0');
    BUILD_ORDER.forEach((build, j) => {
      const key = look.key ?? 'magenta';
      jobs.push({
        order: jobs.length + 1,
        name: `${no}_${look.id}_${build}`,
        look: look.id,
        build,
        key,
        keyColor: KEY[key].hex,
        newChat: j === 0,
        attach: j === 0 ? REFS.map((r) => r.file) : [],
        output: `outputs/${no}_${look.id}_${build}.png`,
        prompt: j === 0 ? firstPrompt(look) : nextPrompt(look, build),
      });
    });
  });
  return jobs;
}

function jobsMd(jobs) {
  const md = [
    `# 整隻公仔（斜側面）｜12 套 × 3 體型＝${jobs.length} 張`,
    '',
    `> 每一套開一個新對話：依序附上 ${ATTACH}，貼 normal 的提示詞；存檔後在**同一個對話**接著貼 chubby、round（不用再附圖）。`,
    '> 提示詞整段照貼，不要改寫或翻譯。背景都是洋紅 #FF00FF，只有火龍果那套用綠色 #00FF00。',
    '',
  ];
  LOOKS.forEach((look, i) => {
    const no = String(i + 1).padStart(2, '0');
    md.push(`## ${no} ${look.zh}（參考圖 3 標「${look.label}」那隻）`, '');
    for (const job of jobs.filter((j) => j.look === look.id)) {
      const key = KEY[job.key];
      md.push(
        `### ${job.order}/${jobs.length} \`${job.name}\``,
        '',
        job.newChat
          ? `- 開新對話；附圖（依序）：${ATTACH}`
          : `- 同一個對話接著貼，不用再附圖（開了新對話的話：先附那 3 張，再附 \`outputs/${no}_${look.id}_normal.png\` 當第 4 張）`,
        `- 存成：\`${job.output}\`（2:3 直式，背景${key.zh} ${key.hex}）`,
        '',
        '```text',
        job.prompt,
        '```',
        '',
      );
    }
  });
  return md.join('\n');
}

function guideMd(total) {
  return `# 整隻公仔（斜側面）工作包｜figure3d_whole

角色不再拆件換裝：每個造型直接畫成**一整隻** 3D 公仔，長相照 \`ref_grid.jpg\` 那 12 隻斜側面。
共 12 套 × 3 種體型（normal／chubby／round）＝ **${total} 張**，提示詞都在 [JOBS.md](JOBS.md)。

## 附圖（每個新對話都附這 3 張，順序固定）

1. \`concept_girl.jpg\`：女生拆件概念圖（畫風，頭套、頭髮、衣服、鞋子的設計）
2. \`concept_boy.jpg\`：男生拆件概念圖
3. \`ref_grid.jpg\`：12 隻斜側面成品（角度和每一套的長相）。有幾個標籤跟畫的不一樣（例如火龍果、奇異果標「衣1」，畫的卻是拉鍊外套），一律照畫的樣子。

## 怎麼畫

1. 照 JOBS.md 的順序，**一套開一個新對話**：附上面 3 張圖，貼 normal 的提示詞。
2. 存檔後在**同一個對話**接著貼 chubby、再貼 round，不用再附圖（同一個對話裡 GPT 才記得剛畫的那隻）。
   萬一開了新對話：先附那 3 張，再附這一套已經畫好的 normal 當第 4 張。
3. 存成 \`outputs/<名稱>.png\`（例：\`outputs/01_apple_normal.png\`），2:3 直式。
4. 背景是純色洋紅 #FF00FF（火龍果那套用綠色 #00FF00），之後才好去背；不要地板、影子、文字標籤。
5. 第 1 套（蘋果）三張畫完先給人類看一眼，沒問題再畫後面 11 套。

## 每張畫完檢查

- 整隻都在畫面裡、沒被裁切；沒有地板、影子、文字或標籤。
- 背景是一整片純色，角色身上沒有出現背景色。
- 同一套的三張：臉、表情、頭髮、頭套、衣服、鞋子都一樣，只有身體變圓；頭的大小和身高差不多。
- 不對就請 GPT 重畫那一張，覆蓋同名檔案。

## 不要做

- 不要執行 \`apply\`、不要 commit、不要動其他工作包（\`figure3d/\`、\`figure3d_3q/\`）。
- 畫完告訴人類／Claude；去背和接進 App，等 App 改成整隻圖以後再做。
`;
}

function exportPack() {
  for (const r of REFS) {
    if (!fs.existsSync(r.src)) {
      throw new Error(
        `找不到參考圖 ${path.relative(ROOT, r.src)}（12 隻斜側面那張可用 --grid 指定）`,
      );
    }
  }
  fs.mkdirSync(path.join(PACK, 'outputs'), { recursive: true });
  for (const r of REFS) fs.copyFileSync(r.src, path.join(PACK, r.file));
  const jobs = buildJobs();
  fs.writeFileSync(path.join(PACK, 'JOBS.md'), jobsMd(jobs));
  fs.writeFileSync(path.join(PACK, 'jobs.json'), JSON.stringify(jobs, null, 1));
  fs.writeFileSync(path.join(PACK, 'GPT指令.md'), guideMd(jobs.length));
  console.log(
    `工作包：${path.relative(ROOT, PACK)}（${LOOKS.length} 套 × 3 體型＝${jobs.length} 張）`,
  );
}

const cmd = args[0];
if (cmd === 'export') exportPack();
else {
  console.log('用法：node scripts/art/test-3q.mjs export [--pack <資料夾>] [--grid <參考圖>]');
  process.exitCode = 1;
}
