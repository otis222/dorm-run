// 整隻斜側面公仔（角色 v3）：12 套 × normal／chubby／round＝36 張 → App 素材。
//
// 用法（在專案根目錄）：
//   node scripts/art/characters.mjs build
//
// 來源：art-work/handoff/figure3d_whole/outputs/<id>_<體型>.png（Codex／GPT 畫的，洋紅或綠底）。
// 還沒畫好的那幾套，先從 ref_grid.jpg（人類給的 12 隻參考圖，2 列 × 6 隻）裁出來當暫時圖：
// normal 直接用；chubby／round 用橫向拉寬代替（畫好重跑一次就換掉）。
//
// 處理：去背（螢幕色或參考圖的米白底）→ 只留角色（去掉標籤字、雜點）→ 統一身高與位置
// （1024×1536 畫布，頭頂 y=100、腳底 y=1480、左右置中）→ 自動算圓形頭像的裁切框。
// 輸出：assets/characters/<id>_<體型>.png、src/components/avatar/characterMap.ts、
//       art-work/review/figure3d_whole/sheet.png（預覽表：每隻 3 種體型＋頭像框）。
// 不改原檔（outputs、ref_grid.jpg 只讀）。
import fs from 'node:fs';
import path from 'node:path';

import * as im from './image.mjs';

const ROOT = process.cwd();
const PACK = path.join(ROOT, 'art-work/handoff/figure3d_whole');
const ASSETS = path.join(ROOT, 'assets/characters');
const MAP = path.join(ROOT, 'src/components/avatar/characterMap.ts');
const REVIEW = path.join(ROOT, 'art-work/review/figure3d_whole');

const W = 1024;
const H = 1536;
const TOP = 100;
const FEET = 1480;
const BUILDS = ['normal', 'chubby', 'round'];

/** 角色 id ＝ ref_grid.jpg 的順序（第 1 列 6 隻、第 2 列 6 隻）；跟 src/domain/avatar.ts 的 CHARACTERS 一樣 */
const CHARACTERS = [
  '01_apple',
  '02_strawberry',
  '03_pineapple',
  '04_peach',
  '05_orange',
  '06_grape',
  '07_watermelon',
  '08_lemon',
  '09_dragonfruit',
  '10_blueberry',
  '11_kiwi',
  '12_cherry',
];

/** 暫時圖的胖、圓：橫向拉寬 */
const STRETCH = { normal: 1, chubby: 1.12, round: 1.24 };

/** 只留角色：去掉比最大塊小很多的部分（參考圖的標籤字、去背留下的雜點） */
function keepMainParts(img, minFrac = 0.03) {
  const { w, h, data } = img;
  const label = new Int32Array(w * h).fill(-1);
  const sizes = [];
  const stack = [];
  for (let p = 0; p < w * h; p++) {
    if (label[p] !== -1 || data[p * 4 + 3] < 64) continue;
    const id = sizes.length;
    let size = 0;
    label[p] = id;
    stack.push(p);
    while (stack.length) {
      const q = stack.pop();
      size++;
      const x = q % w;
      const y = (q - x) / w;
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = ny * w + nx;
        if (label[n] !== -1 || data[n * 4 + 3] < 64) continue;
        label[n] = id;
        stack.push(n);
      }
    }
    sizes.push(size);
  }
  const biggest = Math.max(0, ...sizes);
  for (let p = 0; p < w * h; p++) {
    const id = label[p];
    if (id >= 0 && sizes[id] < biggest * minFrac) data[p * 4 + 3] = 0;
    // 半透明的邊（不屬於任何一塊）但離角色很遠的，交給 removeSpecks
  }
  im.removeSpecks(img);
  return img;
}

/** 去背：螢幕色（洋紅／綠）用 keyOut；其他底色（參考圖的米白）從邊框淹水 */
function cutout(img) {
  if (im.hasTransparentBorder(img)) return keepMainParts(img);
  const bg = im.borderColor(img);
  const key = bg ? im.keyNear(bg) : null;
  const out = key ? im.keyOut(img, key, bg) : im.floodKey(img, bg, 18);
  return keepMainParts(out);
}

/** 統一身高與位置：頭頂 y=100、腳底 y=1480、左右置中；stretch＝暫時圖橫向拉寬 */
function normalize(img, stretch = 1) {
  const b = im.bbox(img, 128);
  if (!b) throw new Error('去背後什麼都沒有');
  const k = (FEET - TOP) / b.h;
  const dw = b.w * k * stretch;
  const dst = { x: W / 2 - dw / 2, y: TOP, w: dw, h: FEET - TOP };
  return im.decode(im.placeBox(im.encode(img), img.w, img.h, b, W, H, dst));
}

/** 圓形頭像的裁切框：頭（含頭套）＝身高上方約三分之一那一帶最寬的範圍 */
function headBox(img) {
  const { w, data } = img;
  const bandH = Math.round((FEET - TOP) * 0.34);
  let x0 = w;
  let x1 = -1;
  let top = -1;
  for (let y = TOP - 20; y < TOP + bandH; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 128) continue;
      if (top < 0) top = y;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
    }
  }
  if (x1 < 0) return { x: 292, y: 68, size: 440 };
  const size = Math.max(x1 - x0, bandH) * 1.06;
  const cx = (x0 + x1) / 2;
  const cy = top + bandH / 2;
  const r1 = (v) => Math.round(v * 10) / 10;
  return { x: r1(cx - size / 2), y: r1(Math.max(0, cy - size / 2)), size: r1(size) };
}

/** 參考圖裡第 n 隻（2 列 × 6 欄；每格下方有標籤字，keepMainParts 會去掉） */
function gridCrop(grid, index) {
  const row = Math.floor(index / 6);
  const col = index % 6;
  const cw = grid.w / 6;
  const ch = grid.h / 2;
  const x = Math.round(col * cw);
  const y = Math.round(row * ch);
  const w = Math.round(cw);
  const h = Math.round(ch);
  return im.decode(
    im.compose(w, h, [{ buf: im.encode(grid), srcW: grid.w, srcH: grid.h, crop: { x, y, w, h } }]),
  );
}

function build() {
  fs.mkdirSync(ASSETS, { recursive: true });
  fs.mkdirSync(REVIEW, { recursive: true });
  const gridFile = path.join(PACK, 'ref_grid.jpg');
  const grid = fs.existsSync(gridFile)
    ? im.decode(im.compose(1657, 949, [{ buf: fs.readFileSync(gridFile) }]))
    : null;
  const layout = {};
  const cells = [];
  CHARACTERS.forEach((id, index) => {
    for (const b of BUILDS) {
      const name = `${id}_${b}`;
      const drawn = path.join(PACK, 'outputs', `${name}.png`);
      let img;
      let source;
      if (fs.existsSync(drawn)) {
        img = normalize(cutout(im.decode(im.compose(W, H, [{ buf: fs.readFileSync(drawn) }]))));
        source = 'ai';
      } else if (grid) {
        img = normalize(cutout(gridCrop(grid, index)), STRETCH[b]);
        source = 'grid';
      } else {
        throw new Error(`${name}：沒有成品，也沒有 ref_grid.jpg`);
      }
      const png = im.encode(img);
      fs.writeFileSync(path.join(ASSETS, `${name}.png`), png);
      layout[name] = { headBox: headBox(img), source };
      cells.push({ name, png, box: layout[name].headBox, source });
    }
  });
  writeMap(layout);
  writeSheet(cells);
  const ai = Object.values(layout).filter((l) => l.source === 'ai').length;
  console.log(
    `寫入 ${cells.length} 張（成品 ${ai}、暫時圖 ${cells.length - ai}）→ assets/characters/`,
  );
  console.log(
    `對照表 → ${path.relative(ROOT, MAP)}；預覽表 → ${path.relative(ROOT, REVIEW)}/sheet.png`,
  );
}

function writeMap(layout) {
  const names = Object.keys(layout);
  const lines = [
    '// ⚠️ 自動產生，請勿手改：node scripts/art/characters.mjs build',
    '',
    '/** 整隻斜側面公仔：12 套 × normal／chubby／round（1024×1536，頭頂 y=100、腳底 y=1480） */',
    'export const characterAssets = {',
    ...names.map((n) => `  '${n}': require('../../../assets/characters/${n}.png') as number,`),
    '} as const;',
    '',
    'export type CharacterAssetName = keyof typeof characterAssets;',
    '',
    '/** 圓形頭像的裁切框（畫布 px）與來源（ai＝畫好的成品、grid＝參考圖裁的暫時圖） */',
    'export const characterLayout: Record<',
    '  CharacterAssetName,',
    "  { headBox: { x: number; y: number; size: number }; source: 'ai' | 'grid' }",
    '> = {',
    ...names.map((n) => {
      const { headBox: hb, source } = layout[n];
      return `  '${n}': { headBox: { x: ${hb.x}, y: ${hb.y}, size: ${hb.size} }, source: '${source}' },`;
    }),
    '};',
    '',
  ];
  fs.writeFileSync(MAP, lines.join('\n'));
}

/** 預覽表：每列 3 隻角色 × 3 種體型，頭像框畫成圓圈；暫時圖標「暫」 */
function writeSheet(cells) {
  const cw = 150;
  const chh = 225;
  const cols = 9;
  const rows = Math.ceil(cells.length / cols);
  const k = cw / W;
  let body = '';
  cells.forEach((c, i) => {
    const x = (i % cols) * cw;
    const y = Math.floor(i / cols) * chh;
    body += `<image href="${im.dataUri(c.png)}" x="${x}" y="${y}" width="${cw}" height="${chh}"/>`;
    const r = (c.box.size / 2) * k;
    body += `<circle cx="${x + (c.box.x + c.box.size / 2) * k}" cy="${y + (c.box.y + c.box.size / 2) * k}" r="${r}" fill="none" stroke="#3A2E2B" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    if (c.source === 'grid') {
      body += `<rect x="${x + 4}" y="${y + 4}" width="20" height="20" rx="4" fill="#F5B85C"/>`;
    }
  });
  const sw = cw * cols;
  const sh = chh * rows;
  fs.writeFileSync(
    path.join(REVIEW, 'sheet.png'),
    im.svgToPng(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${sw}" height="${sh}" viewBox="0 0 ${sw} ${sh}"><rect width="${sw}" height="${sh}" fill="#FFF8F2"/>${body}</svg>`,
    ),
  );
}

const cmd = process.argv[2];
if (cmd === 'build') build();
else {
  console.log('用法：node scripts/art/characters.mjs build');
  process.exit(cmd ? 1 : 0);
}
