// 跟練動作卡（S12）：蘋果公仔 8 張 → assets/moves/move_*.png。
//
// 用法（在專案根目錄）：
//   node scripts/art/moves.mjs build [工作包資料夾]
//   預設工作包：art-work/handoff/moves_apple（GPT 畫的 outputs/move_*.png，洋紅底）
//
// 處理：洋紅去背 → 去雜點 → 等比縮放放進 768×768 透明畫布（左右置中、底部對齊同一條線）
// → 底下加一圈淡淡的柔影，讓站著和趴著的動作都像踩在地上。透明底，日夜模式都能用。
// 輸出：assets/moves/move_*.png（同名覆蓋占位圖）、art-work/review/moves_apple/sheet.png（預覽表）。
// 不改原檔（outputs 只讀）。
import fs from 'node:fs';
import path from 'node:path';

import * as im from './image.mjs';

const ROOT = process.cwd();
const ASSETS = path.join(ROOT, 'assets/moves');
const REVIEW = path.join(ROOT, 'art-work/review/moves_apple');

const MOVES = ['march', 'jack_low', 'squat', 'lunge', 'stretch', 'plank', 'climber', 'leg_raise'];
const SIZE = 768;
const MARGIN = 44;
/** 角色底部（腳底、趴地的手腳）對齊的 y */
const FLOOR = 700;
const BOX_W = SIZE - MARGIN * 2;
const BOX_H = FLOOR - MARGIN;

/** 去背後的角色 → 768×768 卡片（含柔影） */
function card(src) {
  const raw = im.decode(src);
  const bg = im.borderColor(raw);
  if (!bg) throw new Error('背景不是單一純色，無法去背');
  const key = im.keyNear(bg);
  if (!key) throw new Error(`背景色 ${bg.join(',')} 不是洋紅或綠色`);
  const cut = im.keyOut(raw, key, bg);
  im.removeSpecks(cut);
  const b = im.bbox(cut, 128);
  if (!b) throw new Error('去背後什麼都沒有');

  const s = Math.min(BOX_W / b.w, BOX_H / b.h);
  const w = b.w * s;
  const h = b.h * s;
  const x = (SIZE - w) / 2;
  const y = FLOOR - h;
  const figure = im.placeBox(im.encode(cut), cut.w, cut.h, b, SIZE, SIZE, { x, y, w, h });

  const rx = Math.round(w * 0.42);
  const shadow = im.svgToPng(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">` +
      '<defs><radialGradient id="g"><stop offset="0" stop-color="#3a2e2b" stop-opacity="0.22"/>' +
      '<stop offset="1" stop-color="#3a2e2b" stop-opacity="0"/></radialGradient></defs>' +
      `<ellipse cx="${SIZE / 2}" cy="${FLOOR - 4}" rx="${rx}" ry="22" fill="url(#g)"/></svg>`,
  );
  const png = im.compose(SIZE, SIZE, [{ buf: shadow }, { buf: figure }]);
  return {
    png,
    scale: s,
    box: { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) },
  };
}

/** 預覽表：白底與深色底各一列，檢查邊緣有沒有洋紅殘邊 */
function sheet(pngs) {
  const cell = 256;
  const cols = pngs.length;
  const layers = [];
  pngs.forEach((buf, i) => {
    layers.push({ buf, x: i * cell, y: 0, w: cell, h: cell });
    layers.push({ buf, x: i * cell, y: cell, w: cell, h: cell });
  });
  const bg = im.svgToPng(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cell}" height="${cell * 2}">` +
      `<rect width="100%" height="${cell}" fill="#F4EEE8"/>` +
      `<rect y="${cell}" width="100%" height="${cell}" fill="#2B2A3A"/></svg>`,
  );
  return im.compose(cols * cell, cell * 2, [{ buf: bg }, ...layers]);
}

function build(pack) {
  const outputs = path.join(pack, 'outputs');
  const missing = MOVES.filter((m) => !fs.existsSync(path.join(outputs, `move_${m}.png`)));
  if (missing.length) throw new Error(`缺少：${missing.map((m) => `move_${m}.png`).join('、')}`);

  fs.mkdirSync(REVIEW, { recursive: true });
  const pngs = MOVES.map((m) => {
    const { png, scale, box } = card(fs.readFileSync(path.join(outputs, `move_${m}.png`)));
    fs.writeFileSync(path.join(ASSETS, `move_${m}.png`), png);
    console.log(`move_${m}: ×${scale.toFixed(3)} → x${box.x} y${box.y} ${box.w}×${box.h}`);
    return png;
  });
  fs.writeFileSync(path.join(REVIEW, 'sheet.png'), sheet(pngs));
  console.log(`預覽表：${path.relative(ROOT, path.join(REVIEW, 'sheet.png'))}`);
}

const [cmd, pack = 'art-work/handoff/moves_apple'] = process.argv.slice(2);
if (cmd !== 'build') {
  console.log('用法：node scripts/art/moves.mjs build [工作包資料夾]');
  process.exit(1);
}
build(path.resolve(ROOT, pack));
