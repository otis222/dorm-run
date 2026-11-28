// 產生 docs/04 §7 規定檔名的「占位素材」（v2：SVG 向量繪製 → resvg 轉 PNG，描邊、二次元 4 頭身、反鋸齒），
// 並寫出 src/components/avatar/assetMap.ts（Metro 需要靜態 require）。
//
// 用法：node scripts/gen-placeholders.mjs            補缺的檔案＋更新「還沒被美術換掉」的占位圖
//       node scripts/gen-placeholders.mjs --force    全部重畫（會覆蓋美術交件！只在確定沒有正式素材時用）
//       node scripts/gen-placeholders.mjs --out <dir> 只把占位圖畫到 <dir>（給 AI 重畫當構圖參考），
//                                                    不碰 assets/、manifest、assetMap.ts
//
// 怎麼判斷「還沒被換掉」：每張占位圖的 sha1 記在 assets/placeholders.manifest.json；
// 檔案內容跟紀錄不同（＝美術交件同名覆蓋了）就不會再動它。
import { Resvg } from '@resvg/resvg-js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const FORCE = process.argv.includes('--force');
const outArg = process.argv.indexOf('--out');
const REF_OUT =
  outArg >= 0 && process.argv[outArg + 1] ? path.resolve(process.argv[outArg + 1]) : null;
const ROOT = path.resolve('assets');
const MANIFEST = path.join(ROOT, 'placeholders.manifest.json');

// ---------------------------------------------------------------------------
// 小工具：SVG 字串積木
// ---------------------------------------------------------------------------
const INK = '#3A2E2B';
let OUT = 9; // 描邊粗細（1024 畫布）：小精靈、蘋果、動作卡、餐點 9；角色與台座在下面改成 6（二次元細線）

const SKIN = '#FFE1C8';
const SKIN_SHADE = '#F6C9A9';
const SKIN_CEL = '#F2B99A'; // 皮膚的賽璐璐陰影
const BLUSH = '#F4A9A0';
const SHIRT = '#A9D6EE';
const SHORTS = '#F08A5D';
const WHITE = '#FFFFFF';
const BUTTER = '#FFE3A3';
const GOLD = '#FFD36E';
const MINT = '#8FD3B6';
const ROSE = '#E8A3AE';
const SKY = '#A9D6EE';
const PEACH = '#F08A5D';
const LAVENDER = '#C7BEE6';
const FUR = '#F7C59F';

const P = (d, extra = '') => `<path d="${d}" ${extra}/>`;
const E = (cx, cy, rx, ry, extra = '') =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${extra}/>`;
const C = (cx, cy, r, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" ${extra}/>`;
const R = (x, y, w, h, r, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${extra}/>`;

/** 線寬倍率：頭部圖層會整組縮小，產生時先把線加粗（見「頭部圖層」） */
let OUTLINE_K = 1; // 外框（sticker、ring）
let LINE_K = 1; // 線條（五官、髮絲）
const sw = (w) => +w.toFixed(2);

/** 貼紙：先畫粗描邊、再蓋填色 → 多個形狀合併後只剩外框 */
function sticker(shapes, fill, w = OUT) {
  return (
    `<g fill="${INK}" stroke="${INK}" stroke-width="${sw(w * 2 * OUTLINE_K)}" stroke-linejoin="round" stroke-linecap="round">${shapes}</g>` +
    `<g fill="${fill}" stroke="none">${shapes}</g>`
  );
}

let uid = 0;
/** 只要外框（頭髮 _line 圖層用；填色在 _fill 圖層、由 App 上色） */
function ring(shapes, w = OUT) {
  const id = `m${uid++}`;
  return (
    `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="-200" y="-200" width="2400" height="2400">` +
    `<rect x="-200" y="-200" width="2400" height="2400" fill="#fff"/><g fill="#000" stroke="none">${shapes}</g></mask></defs>` +
    `<g mask="url(#${id})" fill="none" stroke="${INK}" stroke-width="${sw(w * 2 * OUTLINE_K)}" stroke-linejoin="round">${shapes}</g>`
  );
}

/** 線條（五官、髮絲） */
const line = (d, w = 10, color = INK, extra = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw(w * LINE_K)}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

/** 有描邊的粗線（手腳、緞帶） */
function capsule(segments, width, fill, w = OUT) {
  const segs = segments
    .map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`)
    .join('');
  return (
    `<g stroke="${INK}" stroke-width="${width + w * 2}" stroke-linecap="round">${segs}</g>` +
    `<g stroke="${fill}" stroke-width="${width}" stroke-linecap="round">${segs}</g>`
  );
}

let shadeId = 0;
/**
 * 賽璐璐陰影：形狀減掉「往光源方向平移」的自己 → 背光側一條陰影帶（光從左上來）。
 * dx、dy＝陰影帶寬；頭髮用半透明深色，App 換髮色後一樣看得到
 */
function shade(shapes, { dx = 22, dy = 10, color = INK, opacity = 0.13 } = {}) {
  const id = `sh${shadeId++}`;
  return (
    `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="-200" y="-200" width="2400" height="2400">` +
    `<g fill="#fff" stroke="none">${shapes}</g>` +
    `<g fill="#000" stroke="none" transform="translate(${-dx} ${-dy})">${shapes}</g></mask></defs>` +
    `<g mask="url(#${id})" fill="${color}" opacity="${opacity}" stroke="none">${shapes}</g>`
  );
}
/** 貼紙＋背光側陰影 */
const shaded = (shapes, fill, opts) => sticker(shapes, fill) + shade(shapes, opts);

/** 四角星（亮晶晶） */
const sparkle = (cx, cy, s) =>
  `M ${cx} ${cy - s} Q ${cx} ${cy} ${cx + s} ${cy} Q ${cx} ${cy} ${cx} ${cy + s} Q ${cx} ${cy} ${cx - s} ${cy} Q ${cx} ${cy} ${cx} ${cy - s} Z`;

/** 五角星 */
function star(cx, cy, r, inner = 0.48) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `M ${pts.join(' L ')} Z`;
}

const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

// ---------------------------------------------------------------------------
// 角色（1024×1536，腳底中心 (512,1480)）：二次元 4 頭身（docs/04 §7.1）
// ---------------------------------------------------------------------------
const AW = 1024;
const AH = 1536;
const assets = []; // { dir, name, w, h, body }
const add = (dir, name, w, h, body) => assets.push({ dir, name, w, h, body });
OUT = 6; // 二次元：細線（角色、台座）

/** 頭身：改這個數字，頭部圖層會整組縮放、身體關節重新排；頭像裁切區跟著寫進 assetMap.ts */
const HEADS = 4;
const TOP_Y = 92; // 頭頂（頭髮最高點）
const FOOT_Y = 1480; // 腳底
/** 頭部圖層的原稿是大頭比例（頭頂 92 → 下巴 633），產生時以頭頂為準等比縮小 */
const HEAD_S = (FOOT_Y - TOP_Y) / HEADS / (633 - TOP_Y);
const headX = (x) => 512 + (x - 512) * HEAD_S;
const headY = (y) => TOP_Y + (y - TOP_Y) * HEAD_S;
const CHIN_Y = Math.round(headY(633));

/** 身體關節的高度：下巴 → 腳底之間的位置（0–1） */
const at = (t) => Math.round(CHIN_Y + (FOOT_Y - CHIN_Y) * t);
const J = {
  shoulder: at(0.04),
  chest: at(0.14),
  waist: at(0.267),
  hip: at(0.383),
  crotch: at(0.467), // 4 頭身：上身約 1.4 頭、腿約 1.6 頭
  knee: at(0.71),
  ankle: at(0.94),
};

// --- 身體：normal／chubby／round（圓滾滾＝吹飽的氣球，可愛不邋遢） ---
// 數字都是「離中線的半寬」（px）：sh 肩、ch 胸、wa 腰、hip 臀、hem 上衣下擺；drop＝下擺往下圓的程度
// 腿：legC＝腿中心離中線，thigh／knee／calf／ankle＝各段粗細；arm＝手臂粗細，armOut＝手往外張
const BODY = {
  normal: {
    sh: 136,
    ch: 132,
    wa: 122,
    hip: 128,
    hem: 132,
    drop: 0,
    legC: 50,
    thigh: 104,
    knee: 66,
    calf: 72,
    ankle: 46,
    arm: 48,
    armOut: 0,
  },
  chubby: {
    sh: 146,
    ch: 166,
    wa: 180,
    hip: 160,
    hem: 170,
    drop: 14,
    legC: 60,
    thigh: 122,
    knee: 80,
    calf: 86,
    ankle: 56,
    arm: 54,
    armOut: 34,
  },
  round: {
    sh: 154,
    ch: 212,
    wa: 250,
    hip: 186,
    hem: 196,
    drop: 34,
    legC: 72,
    thigh: 138,
    knee: 94,
    calf: 100,
    ankle: 66,
    arm: 60,
    armOut: 84,
  },
};

/** 每種體型的關節位置（身體、衣服共用，確保衣服貼合） */
function bodyGeom(b) {
  const sx = 512 - b.sh + 22 - b.armOut * 0.2; // 肩關節（手臂上端）
  const hx = 512 - b.sh - 46 - b.armOut; // 手
  return {
    lc: 512 - b.legC,
    rc: 512 + b.legC,
    sx,
    sxr: 1024 - sx,
    sy: J.shoulder + 30,
    hx,
    hxr: 1024 - hx,
    hy: J.crotch - 26 - b.armOut * 0.4,
    hemY: J.hip + 40 + b.drop, // 上衣下擺
  };
}

/** 上粗下細的管子（腿）：中心 cx，從 y0 到 y1，寬 w0 → w1；wm＝中段（小腿肚） */
function tube(cx, y0, y1, w0, w1, wm = (w0 + w1) / 2) {
  const [a, m, b] = [w0 / 2, wm / 2, w1 / 2];
  const ym = (y0 + y1) / 2;
  return (
    `M ${cx - a} ${y0} A ${a} ${a / 2} 0 0 1 ${cx + a} ${y0} ` +
    `C ${cx + a} ${(y0 + ym) / 2} ${cx + m} ${ym - (ym - y0) * 0.3} ${cx + m} ${ym} ` +
    `C ${cx + m} ${ym + (y1 - ym) * 0.4} ${cx + b} ${y1 - (y1 - ym) * 0.4} ${cx + b} ${y1} ` +
    `A ${b} ${b / 2} 0 0 1 ${cx - b} ${y1} ` +
    `C ${cx - b} ${y1 - (y1 - ym) * 0.4} ${cx - m} ${ym + (y1 - ym) * 0.4} ${cx - m} ${ym} ` +
    `C ${cx - m} ${ym - (ym - y0) * 0.3} ${cx - a} ${(y0 + ym) / 2} ${cx - a} ${y0} Z`
  );
}

/** 上衣側邊的貝茲控制點（[離中線的半寬, y] × 4：肩 → 胸 → 腰 → 下擺） */
function torsoSide(b) {
  return [
    [b.sh, J.shoulder + 30],
    [b.ch + 10, J.chest],
    [b.wa + 6, J.waist],
    [b.hem, bodyGeom(b).hemY],
  ];
}

/** 上衣在高度 y 的半寬（褲頭、裙頭不能比上衣寬，不然會從衣服底下露出來） */
function torsoHalf(b, y) {
  const p = torsoSide(b);
  let best = [Infinity, b.sh];
  for (let i = 0; i <= 100; i++) {
    const t = i / 100;
    const k = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
    const x = k.reduce((s, ki, j) => s + ki * p[j][0], 0);
    const py = k.reduce((s, ki, j) => s + ki * p[j][1], 0);
    if (Math.abs(py - y) < best[0]) best = [Math.abs(py - y), x];
  }
  return best[1];
}

/** 上衣：斜肩 → 胸 → 腰 → 下擺 */
function torsoPath(b) {
  const s = torsoSide(b);
  const rt = ([w, y]) => `${512 + w} ${y}`;
  const lt = ([w, y]) => `${512 - w} ${y}`;
  const dip = s[3][1] + 24 + b.drop;
  return (
    `M ${lt(s[0])} C 442 ${J.shoulder - 12} 582 ${J.shoulder - 12} ${rt(s[0])} ` +
    `C ${rt(s[1])} ${rt(s[2])} ${rt(s[3])} ` +
    `C ${512 + b.hem * 0.55} ${dip} ${512 - b.hem * 0.55} ${dip} ${lt(s[3])} ` +
    `C ${lt(s[2])} ${lt(s[1])} ${lt(s[0])} Z`
  );
}

/** 褲頭（腰下 20px）：不比上衣寬；inset＝再往內縮（內搭用，免得從外褲旁邊露出來） */
function waistband(b, inset = 0) {
  const top = J.waist + 20;
  return {
    top,
    tw: Math.min(b.wa + 4, torsoHalf(b, top) - 6) - inset,
    hw: b.hip + 10 - inset,
  };
}

/** 針織背心（比上衣小一圈、V 領） */
function vestPath(b, hemY) {
  const vt = J.shoulder + 34;
  const y1 = hemY - 10;
  const dip = y1 + 20 + b.drop;
  return (
    `M ${512 - b.sh + 34} ${vt} L 474 ${vt} L 512 ${vt + 96} L 550 ${vt} L ${512 + b.sh - 34} ${vt} ` +
    `C ${512 + b.ch} ${J.chest} ${512 + b.wa} ${J.waist} ${512 + b.hem - 10} ${y1} ` +
    `C ${512 + (b.hem - 10) * 0.55} ${dip} ${512 - (b.hem - 10) * 0.55} ${dip} ${512 - b.hem + 10} ${y1} ` +
    `C ${512 - b.wa} ${J.waist} ${512 - b.ch} ${J.chest} ${512 - b.sh + 34} ${vt} Z`
  );
}

/** 短褲（腰 → 胯下，兩個褲管；hemY＝褲管下緣） */
function shortsPath(b, hemY, inset = 0) {
  const { top, tw, hw } = waistband(b, inset);
  return (
    `M ${512 - tw} ${top} L ${512 + tw} ${top} ` +
    `C ${512 + tw + 8} ${top + 50} ${512 + hw} ${J.hip - 10} ${512 + hw + 4} ${hemY} ` +
    `Q ${512 + b.legC} ${hemY + 14} 518 ${hemY + 4} L 512 ${J.crotch + 8} L 506 ${hemY + 4} ` +
    `Q ${512 - b.legC} ${hemY + 14} ${512 - hw - 4} ${hemY} ` +
    `C ${512 - hw} ${J.hip - 10} ${512 - tw - 8} ${top + 50} ${512 - tw} ${top} Z`
  );
}

/** 長褲（腰 → 腳踝，褲管往下收） */
function pantsPath(b) {
  const { top, tw, hw } = waistband(b);
  const cuff = J.ankle + 6;
  const kw = b.knee / 2 + 18; // 膝蓋處褲管半寬
  const cw = b.ankle / 2 + 18; // 褲口半寬
  const [lc, rc] = [512 - b.legC, 512 + b.legC];
  return (
    `M ${512 - tw} ${top} L ${512 + tw} ${top} ` +
    `C ${512 + tw + 8} ${top + 50} ${512 + hw} ${J.hip - 10} ${512 + hw} ${J.crotch + 10} ` +
    `C ${rc + kw + 8} ${J.knee - 140} ${rc + kw} ${J.knee} ${rc + cw} ${cuff} ` +
    `Q ${rc} ${cuff + 12} ${rc - cw} ${cuff} ` +
    `C ${rc - kw} ${J.knee} 516 ${J.crotch + 120} 516 ${J.crotch + 14} ` +
    `L 512 ${J.crotch + 4} L 508 ${J.crotch + 14} ` +
    `C 508 ${J.crotch + 120} ${lc + kw} ${J.knee} ${lc + cw} ${cuff} ` +
    `Q ${lc} ${cuff + 12} ${lc - cw} ${cuff} ` +
    `C ${lc - kw} ${J.knee} ${lc - kw - 8} ${J.knee - 140} ${512 - hw} ${J.crotch + 10} ` +
    `C ${512 - hw} ${J.hip - 10} ${512 - tw - 8} ${top + 50} ${512 - tw} ${top} Z`
  );
}

/** 百褶裙（A 字，腰 → 大腿中段） */
function skirt(b) {
  const top = J.waist + 30;
  const hemY = J.crotch + 100;
  const tw = Math.min(b.wa + 6, torsoHalf(b, top) - 6);
  const hw = Math.max(b.hip + 48, tw + 20);
  return {
    top,
    hemY,
    tw,
    hw,
    d: `M ${512 - tw} ${top} L ${512 + tw} ${top} L ${512 + hw} ${hemY} Q 512 ${hemY + 20} ${512 - hw} ${hemY} Z`,
  };
}

/** 腿（大腿＋小腿兩段，同一張貼紙 → 外框合併） */
const legShapes = (b) =>
  [512 - b.legC, 512 + b.legC]
    .map(
      (c) =>
        P(tube(c, J.crotch - 60, J.knee + 10, b.thigh, b.knee)) +
        P(tube(c, J.knee - 10, J.ankle + 14, b.knee, b.ankle, b.calf)),
    )
    .join('');

/** 白色球鞋＋橘色線 */
function shoes(b) {
  const { lc, rc } = bodyGeom(b);
  const w = b.ankle / 2 + 30;
  return (
    sticker(E(lc - 6, 1452, w, 28) + E(rc + 6, 1452, w, 28), WHITE) +
    line(`M ${lc - 6 - w * 0.7} 1448 L ${lc - 6 + w * 0.5} 1448`, 9, PEACH) +
    line(`M ${rc + 6 - w * 0.5} 1448 L ${rc + 6 + w * 0.7} 1448`, 9, PEACH)
  );
}

const NECK =
  sticker(R(482, CHIN_Y - 80, 60, J.shoulder - CHIN_Y + 110, 26), SKIN) +
  P(`M 482 ${CHIN_Y - 6} Q 512 ${CHIN_Y + 34} 542 ${CHIN_Y - 6} Z`, `fill="${SKIN_CEL}"`); // 下巴的影子

// 身體圖層：只有皮膚＋內搭（白色背心、短褲）＋鞋子；手臂畫在衣服圖層裡（袖子長短跟衣服走）
const BODY_SVG = {};
for (const [base, b] of Object.entries(BODY)) {
  BODY_SVG[base] =
    shaded(legShapes(b), SKIN, { dx: 14, dy: 0, color: SKIN_CEL, opacity: 0.8 }) +
    shoes(b) +
    sticker(P(shortsPath(b, J.crotch + 40, 12)), '#EDE4DE') +
    sticker(P(torsoPath(b)), WHITE) +
    NECK;
  add('avatar', `body_${base}`, AW, AH, BODY_SVG[base]);
}

// 衣服圖層：5 套 × 3 種體型。每張都是「穿好衣服的整個身體（脖子以下）」，自己就完整；
// body_* 只在衣服圖層缺檔時當備用（AI 重畫時一套衣服一次畫完，手腳和衣服才會對得齊）。
const OUTFITS = {
  // 1 運動 T 恤＋短褲（預設）
  1: { top: SHIRT, sleeve: 'short', bottom: SHORTS, legs: 'shorts', deco: 'star' },
  // 2 帽 T＋運動褲
  2: { top: ROSE, sleeve: 'long', bottom: '#8E9BB5', legs: 'long', deco: 'hoodie' },
  // 3 宿舍睡衣
  3: { top: '#BDE7D6', sleeve: 'long', bottom: MINT, legs: 'long', deco: 'pajama' },
  // 4 吊帶褲
  4: { top: WHITE, sleeve: 'short', bottom: '#7FA7D6', legs: 'shorts', deco: 'overalls' },
  // 5 針織背心＋裙子
  5: { top: WHITE, sleeve: 'puff', bottom: ROSE, legs: 'skirt', deco: 'vest' },
};

for (const [n, o] of Object.entries(OUTFITS)) {
  for (const [base, b] of Object.entries(BODY)) {
    const { lc, rc, sx, sxr, sy, hx, hxr, hy, hemY } = bodyGeom(b);
    const bw = 150 + b.armOut * 0.6; // 吊帶褲胸片寬
    let bottom = '';
    let svgBody = '';

    // 下身
    if (o.legs === 'long') {
      bottom +=
        shaded(P(pantsPath(b)), o.bottom) + line(`M 512 ${J.crotch - 80} L 512 ${J.crotch - 4}`, 7);
      if (o.deco === 'pajama') {
        for (const [x, y] of [
          [lc - 8, J.crotch + 90],
          [rc + 10, J.crotch + 180],
          [lc + 6, J.knee + 60],
          [rc - 4, J.knee + 150],
          [lc - 2, J.knee - 110],
          [rc + 4, J.knee - 40],
        ])
          bottom += C(x, y, 9, `fill="${WHITE}" opacity="0.85"`);
      }
    } else if (o.legs === 'skirt') {
      const s = skirt(b);
      bottom += shaded(P(s.d), o.bottom);
      for (const t of [0.25, 0.5, 0.75]) {
        const x0 = 512 - s.tw + 2 * s.tw * t;
        const x1 = 512 - s.hw + 2 * s.hw * t;
        bottom += line(`M ${x0} ${s.top + 20} L ${x1} ${s.hemY - 8}`, 6, '#D07C8B');
      }
    } else {
      // 短褲；吊帶褲的胸片跟褲子同一張貼紙（外框合併）
      const bib =
        o.deco === 'overalls' ? R(512 - bw / 2, J.chest - 6, bw, J.waist + 70 - J.chest, 22) : '';
      bottom +=
        shaded(P(shortsPath(b, J.crotch + 84)) + bib, o.bottom) +
        line(`M 512 ${J.crotch - 70} L 512 ${J.crotch - 4}`, 7);
    }

    // 上身（吊帶褲整件蓋在 T 恤外面）
    const top = shaded(P(torsoPath(b)), o.top, { dx: 26, dy: 14 });
    svgBody += o.deco === 'overalls' ? top + bottom : bottom + top;
    if (o.deco === 'star') {
      svgBody += sticker(P(star(568, J.chest + 26, 28)), BUTTER, 6);
      svgBody += line(
        `M ${428 - b.armOut * 0.2} ${hemY - 46} Q 512 ${hemY - 22 + b.armOut * 0.3} ${596 + b.armOut * 0.2} ${hemY - 46}`,
        7,
        '#8EC3E0',
      );
    } else if (o.deco === 'hoodie') {
      svgBody += sticker(
        R(438 - b.armOut * 0.25, J.waist + 22, 148 + b.armOut * 0.5, 80, 26),
        '#F3C3CB',
        7,
      );
      svgBody +=
        line(`M 498 ${J.shoulder + 6} L 494 ${J.shoulder + 78}`, 6) +
        line(`M 526 ${J.shoulder + 6} L 530 ${J.shoulder + 78}`, 6);
      svgBody +=
        C(494, J.shoulder + 84, 7, `fill="${WHITE}"`) +
        C(530, J.shoulder + 84, 7, `fill="${WHITE}"`);
    } else if (o.deco === 'pajama') {
      const y = J.shoulder;
      svgBody += sticker(
        P(`M 458 ${y - 4} L 512 ${y + 52} L 480 ${y + 70} Z`) +
          P(`M 566 ${y - 4} L 512 ${y + 52} L 544 ${y + 70} Z`),
        WHITE,
        6,
      );
      for (const by of [J.chest, J.chest + 66, J.chest + 132])
        svgBody += sticker(C(512, by, 10), WHITE, 5);
    } else if (o.deco === 'overalls') {
      const strapH = J.chest - J.shoulder + 14;
      svgBody += sticker(
        R(512 - bw / 2 + 6, J.shoulder - 2, 30, strapH, 10) +
          R(512 + bw / 2 - 36, J.shoulder - 2, 30, strapH, 10),
        o.bottom,
        7,
      );
      svgBody += sticker(
        C(512 - bw / 2 + 21, J.chest + 8, 10) + C(512 + bw / 2 - 21, J.chest + 8, 10),
        GOLD,
        5,
      );
      svgBody += sticker(R(476, J.chest + 36, 72, 50, 12), '#9BBBE0', 6);
    } else if (o.deco === 'vest') {
      const y = J.shoulder;
      svgBody += sticker(
        P(
          `M 464 ${y - 4} L 512 ${y + 58} L 560 ${y - 4} L 584 ${y + 12} L 512 ${y + 90} L 440 ${y + 12} Z`,
        ),
        WHITE,
        6,
      );
      svgBody += sticker(P(vestPath(b, hemY)), BUTTER);
      for (const ky of [J.waist - 30, J.waist + 20, J.waist + 70])
        svgBody += line(`M ${512 - b.wa + 30} ${ky} L ${512 + b.wa - 30} ${ky}`, 5, '#E9BE5E');
    }

    // 手臂：長袖整條是衣服顏色＋白色袖口，短袖只有肩膀一截
    const long = o.sleeve === 'long';
    const armW = long ? b.arm + 10 : b.arm;
    const ay = hy - 16; // 手臂下端（手蓋在上面）
    svgBody += capsule(
      [
        [sx, sy, hx, ay],
        [sxr, sy, hxr, ay],
      ],
      armW,
      long ? o.top : SKIN,
    );
    if (long) {
      const cuff = (x0, x1) => [
        x0 + (x1 - x0) * 0.86,
        sy + (ay - sy) * 0.86,
        x0 + (x1 - x0) * 0.93,
        sy + (ay - sy) * 0.93,
      ];
      svgBody += capsule([cuff(sx, hx), cuff(sxr, hxr)], armW + 4, WHITE, 7);
    }
    svgBody += sticker(C(hx, hy, 27) + C(hxr, hy, 27), SKIN);
    if (o.sleeve === 'short' || o.sleeve === 'puff') {
      const ry = o.sleeve === 'puff' ? 42 : 34;
      svgBody += sticker(
        E(sx + 2, sy + 14, 42, ry, `transform="rotate(-22 ${sx + 2} ${sy + 14})"`) +
          E(sxr - 2, sy + 14, 42, ry, `transform="rotate(22 ${sxr - 2} ${sy + 14})"`),
        o.top,
      );
    }
    if (o.deco === 'hoodie') {
      // 帽子（在脖子後面露出一圈）
      svgBody = sticker(E(512, J.shoulder + 2, 100, 38), '#D88D9B') + svgBody;
    }
    add('avatar', `outfit_${n}_${base}`, AW, AH, BODY_SVG[base] + svgBody);
  }
}

// 口哨（頭飾之一，但掛在脖子上）：用身體座標畫、不跟頭一起縮放，所以在設定頭部線寬之前先畫好
const WHISTLE_CORD = `M 484 ${CHIN_Y + 6} Q 512 ${2 * J.chest - CHIN_Y - 14} 540 ${CHIN_Y + 6}`;
const WHISTLE =
  line(WHISTLE_CORD, 10, INK) +
  line(WHISTLE_CORD, 5, ROSE) +
  sticker(R(482, J.chest - 6, 70, 38, 18) + C(546, J.chest + 13, 17), GOLD, 6);

// ---------------------------------------------------------------------------
// 頭部圖層（臉型、五官、氣色、頭髮、頭飾）：原稿照大頭比例畫（頭頂 92 → 下巴 633），
// 產生時以頭頂為準整組縮到 HEADS 頭身。外框線先加粗（縮完跟身體一樣粗），五官線條只補一半。
// ---------------------------------------------------------------------------
const addHead = (name, body) =>
  add(
    'avatar',
    name,
    AW,
    AH,
    `<g transform="translate(512 ${TOP_Y}) scale(${HEAD_S}) translate(-512 ${-TOP_Y})">${body}</g>`,
  );
OUTLINE_K = 1 / HEAD_S;
LINE_K = 1 / Math.sqrt(HEAD_S);

// --- 臉型（二次元：臉頰圓、下巴微尖；同膚色）：圓臉、鵝蛋臉、方圓臉 ---
const FACE = {
  face_1: P(
    'M 512 136 C 660 136 764 236 764 380 C 764 468 728 536 664 590 C 618 628 560 642 512 642 C 464 642 406 628 360 590 C 296 536 260 468 260 380 C 260 236 364 136 512 136 Z',
  ),
  face_2: P(
    'M 512 132 C 654 132 758 232 758 382 C 758 470 712 544 640 600 C 588 638 548 650 512 652 C 476 650 436 638 384 600 C 312 544 266 470 266 382 C 266 232 370 132 512 132 Z',
  ),
  face_3: P(
    'M 512 138 C 668 138 770 228 770 372 C 770 470 746 546 682 596 C 630 632 568 640 512 640 C 456 640 394 632 342 596 C 278 546 254 470 254 372 C 254 228 356 138 512 138 Z',
  ),
};
for (const [name, shape] of Object.entries(FACE)) {
  const ears = E(268, 428, 28, 40) + E(756, 428, 28, 40);
  addHead(
    name,
    sticker(ears + shape, SKIN) +
      shade(shape, { dx: 20, dy: 14, color: SKIN_CEL, opacity: 0.6 }) +
      E(270, 432, 12, 22, `fill="${SKIN_SHADE}"`) +
      E(754, 432, 12, 22, `fill="${SKIN_SHADE}"`) +
      line('M 518 528 Q 515 540 507 546', 5, '#D99A80'), // 小鼻子
  );
}

// --- 膨脹臉頰：兩頰往外鼓（中間不蓋，鼻子才看得到） ---
addHead(
  'cheeks_puff',
  sticker(E(300, 528, 98, 86) + E(724, 528, 98, 86), SKIN) +
    E(334, 528, 72, 80, `fill="${SKIN}"`) +
    E(690, 528, 72, 80, `fill="${SKIN}"`) +
    E(318, 548, 46, 18, `fill="${BLUSH}" opacity="0.6"`) +
    E(706, 548, 46, 18, `fill="${BLUSH}" opacity="0.6"`),
);

// --- 五官（二次元大眼：眼睛 y≈452、眉毛 y≈364、嘴巴 y≈568） ---
const EYE_Y = 460;
const EYES_X = [402, 622];
const EYE_K = 1.15; // 眼睛大小（相對原稿）
let eyeId = 0;

/** 二次元大眼：眼白＋漸層虹膜＋瞳孔＋上眼皮陰影＋兩個高光（兩眼同一側）＋粗上眼線（外眼角上翹）＋睫毛 */
function animeEye(x, { iris, light, rim, rx = 36, ry = 50, lashes = 2, shine = false }) {
  const o = x < 512 ? -1 : 1; // 外眼角方向
  const k = EYE_K;
  /** 相對眼睛中心的點（dx 往外眼角為正） */
  const p = (dx, dy) => `${x + o * dx * k} ${EYE_Y + dy * k}`;
  const id = `eye${eyeId++}`;
  const ix = x + o * 3 * k;
  const iy = EYE_Y + 8 * k;
  // 眼睛輪廓（眼白）：上緣跟著上眼線、下緣圓弧
  const shape = `M ${p(-46, -2)} Q ${p(-8, -66)} ${p(52, -22)} Q ${p(52, 40)} ${p(10, 58)} Q ${p(-36, 52)} ${p(-46, -2)} Z`;
  const lid = `M ${p(-48, 2)} Q ${p(-10, -72)} ${p(54, -26)} L ${p(70, -42)} L ${p(60, -12)} Q ${p(-8, -56)} ${p(-44, -1)} Z`;
  const lashPaths = [
    `M ${p(50, -18)} L ${p(74, -22)} L ${p(56, -8)} Z`,
    `M ${p(52, -4)} L ${p(70, 2)} L ${p(52, 8)} Z`,
    `M ${p(30, -46)} L ${p(40, -64)} L ${p(42, -40)} Z`,
  ].slice(0, lashes);
  return (
    `<defs><clipPath id="${id}c"><path d="${shape}"/></clipPath>` +
    `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="${rim}"/><stop offset="0.45" stop-color="${iris}"/><stop offset="1" stop-color="${light}"/></linearGradient></defs>` +
    P(shape, `fill="${WHITE}"`) +
    `<g clip-path="url(#${id}c)">` +
    E(
      ix,
      iy,
      rx * k,
      ry * k,
      `fill="url(#${id}g)" stroke="${rim}" stroke-width="${sw(4 * LINE_K)}"`,
    ) +
    E(ix, iy - 2 * k, rx * k * 0.4, ry * k * 0.48, `fill="${rim}"`) +
    P(
      `M ${x - 90} ${EYE_Y - 90} L ${x + 90} ${EYE_Y - 90} L ${x + 90} ${EYE_Y - 28 * k} Q ${x} ${EYE_Y - 5 * k} ${x - 90} ${EYE_Y - 28 * k} Z`,
      `fill="${INK}" opacity="0.3"`,
    ) +
    E(ix - 13 * k, iy - 17 * k, rx * k * 0.36, ry * k * 0.3, `fill="${WHITE}"`) +
    C(ix + 13 * k, iy + 25 * k, rx * k * 0.15, `fill="${WHITE}"`) +
    (shine ? P(sparkle(ix + 12 * k, iy - 2 * k, 10 * k), `fill="${WHITE}"`) : '') +
    `</g>` +
    P(lid, `fill="${INK}"`) +
    lashPaths.map((d) => P(d, `fill="${INK}"`)).join('') +
    line(`M ${p(6, 58)} Q ${p(36, 54)} ${p(50, 30)}`, 4, '#7A5546') +
    line(`M ${p(-24, -70)} Q ${p(14, -86)} ${p(50, -60)}`, 3, INK, 'opacity="0.5"')
  );
}

const eyeDraw = {
  // 棕色
  eyes_1: (x) => animeEye(x, { iris: '#8A5A3C', light: '#D9A877', rim: '#4A2C20', rx: 34, ry: 48 }),
  // 藍色亮晶晶
  eyes_2: (x) =>
    animeEye(x, {
      iris: '#2E62B0',
      light: '#94CBF5',
      rim: '#1C3768',
      rx: 37,
      ry: 51,
      shine: true,
    }),
  // 笑瞇瞇（^ ^）
  eyes_3: (x) => {
    const o = x < 512 ? -1 : 1;
    return (
      line(`M ${x - 54} ${EYE_Y + 16} Q ${x} ${EYE_Y - 46} ${x + 54} ${EYE_Y + 16}`, 11) +
      P(
        `M ${x + o * 40} ${EYE_Y + 2} L ${x + o * 62} ${EYE_Y - 6} L ${x + o * 46} ${EYE_Y + 12} Z`,
        `fill="${INK}"`,
      )
    );
  },
  // 紫色、睫毛多
  eyes_4: (x) =>
    animeEye(x, {
      iris: '#7550A8',
      light: '#CDB2EE',
      rim: '#3E2A5E',
      rx: 34,
      ry: 48,
      lashes: 3,
    }),
};
for (const [name, draw] of Object.entries(eyeDraw)) addHead(name, EYES_X.map(draw).join(''));

// 閉眼（眨眼用）：只有閉眼弧線與睫毛；眨眼時 App 會把張開的眼睛淡出，不用膚色補丁
addHead(
  'eyes_closed',
  EYES_X.map((x) => {
    const o = x < 512 ? -1 : 1;
    return (
      line(
        `M ${x - o * 52} ${EYE_Y + 6} Q ${x + o * 2} ${EYE_Y + 38} ${x + o * 60} ${EYE_Y + 8}`,
        10,
      ) +
      P(
        `M ${x + o * 46} ${EYE_Y + 6} L ${x + o * 68} ${EYE_Y + 2} L ${x + o * 52} ${EYE_Y + 16} Z`,
        `fill="${INK}"`,
      ) +
      line(`M ${x + o * 26} ${EYE_Y + 22} L ${x + o * 30} ${EYE_Y + 36}`, 4) +
      line(`M ${x + o * 6} ${EYE_Y + 26} L ${x + o * 6} ${EYE_Y + 40}`, 4)
    );
  }).join(''),
);

// 眉毛：細、短，畫在前髮上面（二次元慣例：眉毛透過瀏海看得到）
const BROW_Y = 346;
const BROW = '#5A3D32';
const browDraw = {
  brows_1: (x, o) =>
    line(
      `M ${x - o * 30} ${BROW_Y + 6} Q ${x + o * 4} ${BROW_Y - 12} ${x + o * 36} ${BROW_Y + 2}`,
      8,
      BROW,
    ),
  brows_2: (x, o) => line(`M ${x - o * 30} ${BROW_Y} L ${x + o * 32} ${BROW_Y - 4}`, 10, BROW),
  brows_3: (x, o) =>
    line(
      `M ${x - o * 34} ${BROW_Y + 4} Q ${x + o * 2} ${BROW_Y - 22} ${x + o * 36} ${BROW_Y - 2}`,
      6,
      BROW,
    ),
};
for (const [name, draw] of Object.entries(browDraw))
  addHead(name, EYES_X.map((x) => draw(x, x < 512 ? -1 : 1)).join(''));

// 嘴巴：小
const MY = 592;
const MOUTH_IN = '#9C4A4A';
const mouthFill = (w) =>
  `fill="${MOUTH_IN}" stroke="${INK}" stroke-width="${sw(w * LINE_K)}" stroke-linejoin="round"`;
const mouths = {
  // 線條比眼睛的細節粗一點：主頁角色只有 180pt 寬，太細在手機上看不到
  mouth_1: line(`M 494 ${MY - 4} Q 512 ${MY + 10} 530 ${MY - 4}`, 8),
  mouth_2:
    P(`M 488 ${MY - 8} Q 512 ${MY + 30} 536 ${MY - 8} Z`, mouthFill(5)) +
    E(512, MY + 5, 9, 5, `fill="${BLUSH}"`),
  mouth_3: line(`M 484 ${MY - 8} Q 498 ${MY + 8} 512 ${MY - 2} Q 526 ${MY + 8} 540 ${MY - 8}`, 8),
  mouth_4: line(`M 494 ${MY + 2} L 520 ${MY + 2} Q 532 ${MY} 538 ${MY - 10}`, 8),
  mouth_smile:
    P(`M 478 ${MY - 12} Q 512 ${MY + 46} 546 ${MY - 12} Z`, mouthFill(5)) +
    E(512, MY + 10, 12, 6, `fill="${BLUSH}"`),
  mouth_o: E(512, MY + 4, 11, 14, mouthFill(4)),
};
for (const [name, body] of Object.entries(mouths)) addHead(name, body);

// 腮紅（二次元：粉色橢圓＋斜線）、氣色
const CHEEK_Y = 556;
const hatch = (cx) =>
  [0, 1, 2]
    .map((i) =>
      line(
        `M ${cx - 22 + i * 16} ${CHEEK_Y + 10} L ${cx - 12 + i * 16} ${CHEEK_Y - 10}`,
        4,
        '#E07F7F',
        'opacity="0.8"',
      ),
    )
    .join('');
addHead(
  'blush',
  E(350, CHEEK_Y, 44, 18, `fill="${BLUSH}" opacity="0.55"`) +
    E(674, CHEEK_Y, 44, 18, `fill="${BLUSH}" opacity="0.55"`) +
    hatch(350) +
    hatch(674),
);
addHead(
  'overlay_tired',
  EYES_X.map(
    (x) =>
      line(
        `M ${x - 32} ${EYE_Y + 84} Q ${x} ${EYE_Y + 98} ${x + 32} ${EYE_Y + 84}`,
        7,
        '#8C7BA8',
        'opacity="0.7"',
      ) +
      line(
        `M ${x - 18} ${EYE_Y + 98} Q ${x} ${EYE_Y + 106} ${x + 18} ${EYE_Y + 98}`,
        4,
        '#8C7BA8',
        'opacity="0.5"',
      ),
  ).join(''),
);
addHead(
  'overlay_pimples',
  [
    [330, 566, 9],
    [694, 572, 8],
    [410, 598, 7],
    [620, 594, 6],
  ]
    .map(
      ([x, y, r]) =>
        C(x, y, r, `fill="#E8957F"`) + C(x - r * 0.3, y - r * 0.3, r * 0.35, `fill="#FFD9CC"`),
    )
    .join(''),
);
addHead(
  'overlay_glow',
  sticker(
    P(sparkle(232, 200, 36)) +
      P(sparkle(800, 250, 28)) +
      P(sparkle(780, 610, 22)) +
      P(sparkle(244, 630, 18)),
    BUTTER,
    4,
  ) +
    E(350, CHEEK_Y - 8, 16, 8, `fill="${WHITE}" opacity="0.8"`) +
    E(674, CHEEK_Y - 8, 16, 8, `fill="${WHITE}" opacity="0.8"`),
);

/** 頭髮的光圈（天使環）：沿著頭頂的一條弧形亮帶，下緣鋸齒 */
function hairBand(x0, x1, yTop, ySide, thick = 16, teeth = 16) {
  const mid = (x0 + x1) / 2;
  const half = (x1 - x0) / 2;
  const rise = (ySide - yTop) * 0.75;
  const up =
    `M ${x0} ${ySide} C ${x0 + 40} ${ySide - rise} ${mid - half * 0.45} ${yTop} ${mid} ${yTop} ` +
    `C ${mid + half * 0.45} ${yTop} ${x1 - 40} ${ySide - rise} ${x1} ${ySide}`;
  const pts = [];
  for (let i = teeth; i >= 0; i--) {
    const x = x0 + ((x1 - x0) * i) / teeth;
    const u = (x - mid) / half;
    const y = yTop + (ySide - yTop) * u * u + thick + (i % 2 ? 12 : 0);
    pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return `${up} L ${pts.join(' L ')} Z`;
}

/**
 * 瀏海：一串「髮根（谷）↔ 髮尖」交錯的點（由左到右），每一束都用曲線收成尖角、往右撇。
 * 回傳接在路徑後面的 C 指令（起點＝第一個點，要已經在路徑上）。
 */
function fringe(points) {
  let d = '';
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const dx = x1 - x0;
    const dy = y1 - y0;
    // 往髮尖：沿著左緣往下、快到尖端才收；往髮根：從尖端往右斜上、再沿著右緣上去（髮束才會寬）
    const c1 = dy > 0 ? [x0 - dx * 0.05, y0 + dy * 0.55] : [x0 + dx * 0.55, y0 + dy * 0.12];
    const c2 = dy > 0 ? [x1 - dx * 0.55, y1 - dy * 0.12] : [x1 + dx * 0.05, y1 - dy * 0.5];
    d += ` C ${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${x1} ${y1}`;
  }
  return d;
}

/** 瀏海投在額頭的影子：瀏海往下移一點、扣掉瀏海本身，只留在臉的範圍裡 */
function castShadow(shapes, dy = 18) {
  const id = `cs${shadeId++}`;
  return (
    `<defs><clipPath id="${id}c"><ellipse cx="512" cy="390" rx="236" ry="240"/></clipPath>` +
    `<mask id="${id}m" maskUnits="userSpaceOnUse" x="-200" y="-200" width="2400" height="2400">` +
    `<g fill="#fff" transform="translate(0 ${dy})">${shapes}</g><g fill="#000">${shapes}</g></mask></defs>` +
    `<g clip-path="url(#${id}c)"><g mask="url(#${id}m)" fill="${SKIN_CEL}" opacity="0.8">` +
    `<g transform="translate(0 ${dy})">${shapes}</g></g></g>`
  );
}

/** 頭頂（前髮、後髮共用同一條外輪廓，才不會有兩條線） */
const CROWN_R2L = 'M 808 392 C 810 210 690 92 512 92 C 334 92 214 210 216 392';
const CROWN_L2R = 'M 216 392 C 214 210 334 92 512 92 C 690 92 810 210 808 392';

// --- 頭髮：_fill 純白（App 用 tintColor 上色）＋ _line 外框、髮絲、陰影、光圈 ---
const HAIR = {
  // 1 短鮑伯＋往右撇的尖瀏海、臉旁兩束、呆毛（二次元）
  1: {
    back: P(
      `${CROWN_L2R} C 807 470 814 540 828 604 L 796 588 L 782 628 L 754 594 L 730 632 L 706 592 L 318 592 L 294 632 L 270 594 L 242 628 L 228 588 L 196 604 C 210 540 217 470 216 392 Z`,
    ),
    front:
      P(
        `${CROWN_R2L} L 212 470 Q 206 540 218 600 L 236 560 L 254 606 Q 276 520 292 440 Q 304 360 336 300` +
          fringe([
            [336, 300],
            [374, 382],
            [398, 300],
            [452, 404],
            [476, 296],
            [528, 430],
            [548, 292],
            [600, 408],
            [626, 298],
            [676, 388],
            [700, 306],
            [712, 346],
            [716, 318],
          ]) +
          ' Q 730 360 738 430 Q 752 520 772 606 L 790 560 L 808 600 Q 818 540 812 470 Z',
      ) + P('M 520 98 C 506 50 548 24 580 40 C 554 48 538 72 540 98 Z'),
    strands: [
      'M 528 430 Q 518 384 506 350',
      'M 452 404 Q 444 368 434 342',
      'M 600 408 Q 592 372 580 346',
      'M 374 382 Q 368 354 358 336',
      'M 676 388 Q 670 358 660 338',
    ],
  },
  2: {
    back: P(
      'M 228 400 C 220 190 360 92 512 92 C 664 92 804 190 796 400 L 812 880 C 812 920 780 936 740 926 L 284 926 C 244 936 212 920 212 880 Z',
    ),
    front: P(
      'M 244 420 C 236 200 370 100 512 100 C 654 100 788 200 780 420 L 752 420 C 748 350 736 316 716 300 Q 512 326 308 300 C 288 316 276 350 272 420 Z',
    ),
    strands: ['M 420 150 L 410 296', 'M 512 140 L 512 312', 'M 604 150 L 614 296'],
  },
  3: {
    back: E(512, 360, 282, 268) + C(512, 96, 96),
    front: P(
      'M 252 380 C 248 200 380 112 512 112 C 650 112 778 196 772 372 C 720 286 630 240 520 236 C 430 234 330 280 252 380 Z',
    ),
    strands: [
      'M 470 96 C 470 60 540 56 556 90 C 570 124 520 140 500 120',
      'M 640 160 C 690 200 720 250 736 300',
    ],
  },
  4: {
    back:
      E(512, 360, 280, 262) +
      E(196, 600, 78, 190, 'transform="rotate(-14 196 600)"') +
      E(828, 600, 78, 190, 'transform="rotate(14 828 600)"'),
    front:
      P(
        'M 260 300 C 280 160 400 100 512 100 C 624 100 744 160 764 300 C 700 200 600 150 512 150 C 424 150 324 200 260 300 Z',
      ) +
      P(
        'M 512 118 C 400 118 268 180 250 400 C 300 330 380 280 470 250 C 492 210 506 160 512 118 Z',
      ) +
      P(
        'M 512 118 C 624 118 756 180 774 400 C 724 330 644 280 554 250 C 532 210 518 160 512 118 Z',
      ),
    strands: ['M 512 118 L 512 170'],
    extra: sticker(C(232, 432, 26) + C(792, 432, 26), ROSE, 6),
  },
  5: {
    back: E(512, 350, 274, 252),
    front: P(
      'M 250 360 C 248 190 376 100 512 100 C 648 100 776 190 774 360 L 732 312 L 704 360 L 660 296 L 622 350 L 572 288 L 532 344 L 486 286 L 448 346 L 400 294 L 360 352 L 318 300 L 290 360 Z',
    ),
    strands: ['M 560 130 C 540 170 520 200 500 230'],
  },
  6: {
    back:
      E(512, 360, 280, 270) +
      [
        [250, 470],
        [232, 360],
        [262, 240],
        [340, 150],
        [440, 102],
        [560, 100],
        [670, 138],
        [760, 228],
        [792, 350],
        [776, 470],
        [300, 570],
        [726, 570],
      ]
        .map(([x, y]) => C(x, y, 80))
        .join(''),
    front:
      E(512, 200, 248, 112) +
      [
        [312, 262],
        [392, 218],
        [472, 198],
        [554, 198],
        [636, 216],
        [712, 258],
      ]
        .map(([x, y]) => C(x, y, 62))
        .join(''),
    strands: ['M 400 170 C 420 150 440 150 456 168', 'M 560 150 C 580 132 604 134 616 152'],
  },
};
/** 光圈（天使環）的位置：每種髮型都在頭頂同一圈，只畫在前髮範圍裡 */
const HAIR_BAND = hairBand(300, 724, 176, 250);
for (const [k, h] of Object.entries(HAIR)) {
  const clip = `hc${shadeId++}`;
  const band =
    `<defs><clipPath id="${clip}">${h.front}</clipPath></defs>` +
    `<g clip-path="url(#${clip})">${P(HAIR_BAND, `fill="${WHITE}" opacity="0.42"`)}</g>`;
  addHead(`hair_back_${k}_fill`, `<g fill="${WHITE}">${h.back}</g>`);
  // 後髮整片暗一點（在臉的後面，比前髮遠）
  addHead(
    `hair_back_${k}_line`,
    `<g fill="${INK}" opacity="0.16">${h.back}</g>` + ring(h.back) + (h.extra ?? ''),
  );
  addHead(`hair_front_${k}_fill`, `<g fill="${WHITE}">${h.front}</g>`);
  addHead(
    `hair_front_${k}_line`,
    shade(h.front, { dx: 4, dy: 24, opacity: 0.22 }) +
      castShadow(h.front) +
      ring(h.front) +
      h.strands.map((d) => line(d, 4, INK, 'opacity="0.45"')).join('') +
      band,
  );
}

// --- 頭飾（成就解鎖） ---
const ACC = {
  chef_hat:
    // 整頂帽子都在畫布裡（頂端 y≈6）；原本頂端超出畫布會被切掉
    sticker(C(424, 92, 58) + C(512, 74, 68) + C(600, 92, 58) + R(390, 108, 244, 78, 22), WHITE) +
    line('M 404 150 L 620 150', 6, '#E6D3C8'),
  star_clip:
    sticker(P(star(694, 206, 58)), GOLD, 7) + C(694, 206, 10, `fill="${WHITE}" opacity="0.7"`),
  shoe_clip:
    sticker(
      P(
        'M 262 214 Q 262 176 298 176 L 336 176 Q 356 198 392 204 Q 410 218 396 236 L 274 236 Q 262 236 262 224 Z',
      ),
      WHITE,
      7,
    ) + line('M 300 200 L 340 200', 7, SKY),
  broccoli_hat:
    sticker(
      C(428, 96, 60) + C(512, 66, 72) + C(596, 96, 60) + C(470, 136, 52) + C(556, 136, 52),
      '#7CC08F',
    ) + C(486, 70, 12, `fill="${WHITE}" opacity="0.5"`),
  moon_mask:
    sticker(P('M 250 382 Q 512 330 774 382 L 774 462 Q 512 412 250 462 Z'), LAVENDER) +
    sticker(
      P('M 404 398 A 30 30 0 1 0 444 438 A 24 24 0 1 1 404 398 Z') +
        P('M 588 398 A 30 30 0 1 0 628 438 A 24 24 0 1 1 588 398 Z'),
      GOLD,
      5,
    ),
  // 口哨掛在脖子上：身體座標（不縮放）
  whistle: { body: WHISTLE },
  duo_band:
    line('M 262 318 C 300 160 724 160 762 318', 64, INK) +
    line('M 262 318 C 300 160 724 160 762 318', 46, ROSE) +
    sticker(
      P(
        'M 512 196 C 498 176 470 182 472 204 C 474 222 498 232 512 246 C 526 232 550 222 552 204 C 554 182 526 176 512 196 Z',
      ),
      WHITE,
      6,
    ),
  crown:
    sticker(P('M 396 170 L 408 76 L 460 128 L 512 52 L 564 128 L 616 76 L 628 170 Z'), GOLD) +
    C(512, 140, 14, `fill="${ROSE}"`) +
    C(440, 150, 10, `fill="${SKY}"`) +
    C(584, 150, 10, `fill="${SKY}"`),
};
for (const [name, a] of Object.entries(ACC)) {
  if (typeof a === 'string') addHead(`acc_${name}`, a);
  else add('avatar', `acc_${name}`, AW, AH, a.body);
}

// 頭部圖層結束：線寬倍率還原
OUTLINE_K = 1;
LINE_K = 1;

// --- 台座（1024×320） ---
function platform(top, side, deco = '') {
  return sticker(E(512, 200, 470, 100), side) + sticker(E(512, 172, 470, 100), top) + deco;
}
add(
  'avatar',
  'platform_basic',
  1024,
  320,
  platform(
    '#F6EAE1',
    '#E6D3C8',
    `<ellipse cx="512" cy="172" rx="380" ry="76" fill="none" stroke="#E6D3C8" stroke-width="8"/>`,
  ),
);
add(
  'avatar',
  'platform_rainbow',
  1024,
  320,
  platform(
    '#FBE9EC',
    '#D07C8B',
    E(512, 172, 400, 84, `fill="${BUTTER}"`) +
      E(512, 172, 330, 68, `fill="${MINT}"`) +
      E(512, 172, 260, 54, `fill="${SKY}"`) +
      E(512, 172, 190, 40, `fill="#FBE9EC"`),
  ),
);
add(
  'avatar',
  'platform_gold',
  1024,
  320,
  platform(
    BUTTER,
    '#E9BE5E',
    sticker(
      P(sparkle(300, 150, 24)) + P(sparkle(730, 196, 20)) + P(sparkle(612, 120, 14)),
      WHITE,
      4,
    ),
  ),
);
add(
  'avatar',
  'platform_star',
  1024,
  320,
  platform(
    '#CFE6F3',
    '#79B4D4',
    sticker(P(star(330, 168, 26)) + P(star(700, 186, 22)) + P(star(520, 128, 16)), WHITE, 4),
  ),
);

// ---------------------------------------------------------------------------
OUT = 9;
// 小精靈：戴運動頭帶的貓（512×512），10 種表情
// ---------------------------------------------------------------------------
const SPRITE_TINT = {
  idle: '#FFE3A3',
  proud: '#8FD3B6',
  ok: '#A9D6EE',
  full: '#FCEFE6',
  oily: '#F5B85C',
  sugary: '#E8A3AE',
  late: '#C7BEE6',
  energy: '#FFE3A3',
  cheer: '#FFE3A3',
  sleepy: '#E6D3C8',
};
const SX = [204, 308];
const SY = 284;
const catEyes = {
  dot: (x) => E(x, SY, 14, 18, `fill="${INK}"`) + C(x + 5, SY - 6, 5, `fill="${WHITE}"`),
  big: (x) =>
    E(x, SY, 17, 22, `fill="${INK}"`) +
    C(x + 6, SY - 8, 7, `fill="${WHITE}"`) +
    C(x - 5, SY + 8, 3, `fill="${WHITE}"`),
  happy: (x) => line(`M ${x - 18} ${SY + 6} Q ${x} ${SY - 18} ${x + 18} ${SY + 6}`, 8),
  closed: (x) => line(`M ${x - 18} ${SY - 2} Q ${x} ${SY + 12} ${x + 18} ${SY - 2}`, 8),
  sparkle: (x) =>
    E(x, SY, 17, 22, `fill="${INK}"`) + P(sparkle(x + 4, SY - 4, 11), `fill="${WHITE}"`),
  sleepyLid: (x) =>
    E(x, SY + 4, 15, 14, `fill="${INK}"`) +
    R(x - 20, SY - 16, 40, 18, 4, `fill="${FUR}"`) +
    line(`M ${x - 18} ${SY + 2} L ${x + 18} ${SY + 2}`, 7),
};
const catMouth = {
  w: line('M 234 326 Q 245 340 256 327 Q 267 340 278 326', 6),
  smile: line('M 238 324 Q 256 342 274 324', 6),
  open:
    P(
      'M 232 322 Q 256 362 280 322 Z',
      `fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"`,
    ) + E(256, 342, 10, 6, `fill="${BLUSH}"`),
  o: E(256, 334, 9, 11, `fill="${INK}"`),
  wavy: line('M 236 334 Q 246 324 256 334 Q 266 344 276 334', 6),
};
const SPRITE = {
  idle: { eyes: 'dot', mouth: 'w' },
  ok: { eyes: 'dot', mouth: 'smile' },
  proud: {
    eyes: 'happy',
    mouth: 'open',
    extra: sticker(
      P(sparkle(84, 132, 26)) + P(sparkle(430, 104, 20)) + P(sparkle(452, 210, 14)),
      GOLD,
      5,
    ),
  },
  cheer: {
    eyes: 'happy',
    mouth: 'open',
    paws: 'up',
    extra:
      R(70, 120, 22, 12, 4, `fill="${SKY}" transform="rotate(-20 81 126)"`) +
      R(420, 96, 22, 12, 4, `fill="${MINT}" transform="rotate(25 431 102)"`) +
      R(440, 200, 18, 10, 4, `fill="${ROSE}" transform="rotate(-35 449 205)"`) +
      R(60, 230, 18, 10, 4, `fill="${GOLD}" transform="rotate(30 69 235)"`),
  },
  full: {
    eyes: 'closed',
    mouth: 'o',
    paws: 'belly',
    extra: sticker(C(414, 330, 18) + C(444, 302, 12), WHITE, 5),
  },
  oily: {
    eyes: 'big',
    mouth: 'wavy',
    extra: sticker(
      P('M 404 176 C 420 200 432 214 432 230 A 20 20 0 0 1 392 230 C 392 214 400 200 404 176 Z'),
      SKY,
      6,
    ),
  },
  sugary: {
    eyes: 'sparkle',
    mouth: 'smile',
    extra:
      sticker(C(92, 160, 14) + C(118, 124, 10) + C(70, 116, 8), '#6B4A3A', 5) +
      sticker(
        P(
          'M 430 150 C 420 136 400 140 402 156 C 404 170 420 178 430 188 C 440 178 456 170 458 156 C 460 140 440 136 430 150 Z',
        ),
        ROSE,
        5,
      ),
  },
  late: {
    eyes: 'sleepyLid',
    mouth: 'smile',
    extra:
      sticker(P('M 420 64 A 46 46 0 1 0 466 128 A 36 36 0 1 1 420 64 Z'), GOLD, 6) +
      sticker(P(star(92, 110, 16)) + P(star(470, 190, 11)), WHITE, 4),
  },
  energy: {
    eyes: 'dot',
    mouth: 'open',
    brows: true,
    extra: sticker(
      P('M 420 72 L 382 150 L 414 150 L 392 226 L 456 130 L 422 130 L 448 72 Z'),
      GOLD,
      6,
    ),
  },
  sleepy: {
    eyes: 'closed',
    mouth: 'o',
    extra:
      line('M 388 108 L 424 108 L 388 144 L 424 144', 8) +
      line('M 438 64 L 462 64 L 438 88 L 462 88', 6),
  },
};
for (const [mood, s] of Object.entries(SPRITE)) {
  const halo = C(256, 268, 236, `fill="${SPRITE_TINT[mood]}" opacity="0.55"`);
  const body = sticker(E(256, 440, 120, 66), FUR);
  const ears =
    P('M 130 216 L 144 76 Q 148 62 162 70 L 254 150 Z') +
    P('M 382 216 L 368 76 Q 364 62 350 70 L 258 150 Z');
  const head = sticker(ears + E(256, 272, 168, 144), FUR);
  const innerEars =
    P('M 160 170 L 166 104 L 216 150 Z', `fill="${BLUSH}"`) +
    P('M 352 170 L 346 104 L 296 150 Z', `fill="${BLUSH}"`);
  const bandId = `band${uid++}`;
  const band =
    `<defs><clipPath id="${bandId}"><ellipse cx="256" cy="272" rx="168" ry="144"/></clipPath></defs>` +
    `<g clip-path="url(#${bandId})"><rect x="60" y="176" width="400" height="44" fill="${PEACH}"/>` +
    line('M 60 176 L 460 176', 7) +
    line('M 60 220 L 460 220', 7) +
    `</g>` +
    sticker(P('M 412 194 L 470 168 L 466 220 Z') + P('M 414 206 L 462 240 L 438 258 Z'), PEACH, 6);
  const whiskers =
    line('M 130 300 L 74 292', 5) +
    line('M 132 318 L 78 330', 5) +
    line('M 382 300 L 438 292', 5) +
    line('M 380 318 L 434 330', 5);
  const nose = P(
    'M 246 304 L 266 304 L 256 316 Z',
    `fill="#E58F7B" stroke="${INK}" stroke-width="3" stroke-linejoin="round"`,
  );
  const blush =
    E(168, 330, 26, 15, `fill="${BLUSH}" opacity="0.75"`) +
    E(344, 330, 26, 15, `fill="${BLUSH}" opacity="0.75"`);
  const eyes = SX.map(catEyes[s.eyes]).join('');
  const brows = s.brows ? line('M 184 252 L 218 262', 7) + line('M 328 252 L 294 262', 7) : '';
  const paws =
    s.paws === 'up'
      ? sticker(E(104, 300, 30, 26) + E(408, 300, 30, 26), FUR)
      : s.paws === 'belly'
        ? sticker(E(256, 430, 40, 26), FUR)
        : sticker(E(200, 470, 34, 24) + E(312, 470, 34, 24), FUR);
  add(
    'sprite',
    `sprite_${mood}`,
    512,
    512,
    halo +
      body +
      head +
      innerEars +
      band +
      whiskers +
      nose +
      blush +
      eyes +
      brows +
      catMouth[s.mouth] +
      paws +
      (s.extra ?? ''),
  );
}

// ---------------------------------------------------------------------------
// 蘋果 3 態（768×768）：不畫果核
// ---------------------------------------------------------------------------
const APPLE =
  'M 384 232 C 330 180 200 170 150 282 C 90 412 150 602 270 652 C 320 674 350 662 384 647 C 418 662 448 674 498 652 C 618 602 678 412 618 282 C 568 170 438 180 384 232 Z';
function apple({ bite = false, shine = false, scale = 1 }) {
  const clipId = `apple${uid++}`;
  const fleshBite =
    `<defs><clipPath id="${clipId}"><path d="${APPLE}"/></clipPath></defs>` +
    `<g clip-path="url(#${clipId})">${sticker(C(650, 360, 70) + C(660, 470, 64) + C(640, 560, 56), '#FFF4D6')}</g>`;
  const body =
    sticker(P(APPLE), '#F2876A') +
    P(
      'M 560 300 C 600 380 600 500 540 590 C 580 520 590 400 560 300 Z',
      `fill="#E36F55" opacity="0.6"`,
    ) +
    (bite ? fleshBite : '') +
    E(
      258,
      330,
      40,
      66,
      `fill="${WHITE}" opacity="${shine ? 0.75 : 0.5}" transform="rotate(20 258 330)"`,
    ) +
    capsule([[384, 230, 398, 130]], 18, '#8A6A55') +
    sticker(P('M 404 170 C 440 120 520 110 556 140 C 520 190 450 196 404 170 Z'), MINT) +
    line('M 420 166 C 460 150 500 142 540 142', 5, '#5DB592');
  const halo = shine
    ? `<circle cx="384" cy="430" r="350" fill="none" stroke="${MINT}" stroke-width="22" opacity="0.8"/>` +
      sticker(
        P(sparkle(110, 170, 34)) + P(sparkle(660, 160, 26)) + P(sparkle(680, 640, 22)),
        WHITE,
        5,
      )
    : '';
  return (
    halo + `<g transform="translate(384 430) scale(${scale}) translate(-384 -430)">${body}</g>`
  );
}
add('apple', 'apple_0_whole', 768, 768, apple({ scale: 1.08 }));
add('apple', 'apple_1_bite', 768, 768, apple({ bite: true }));
add('apple', 'apple_2_healthy', 768, 768, apple({ shine: true, scale: 0.92 }));

// ---------------------------------------------------------------------------
// 跟練動作卡（768×768）：火柴人＋貼紙描邊；低衝擊版本（docs/03 §9-11）
// ---------------------------------------------------------------------------
const deg = (d) => [Math.sin((d * Math.PI) / 180), Math.cos((d * Math.PI) / 180)];
const step = (p, d, len) => {
  const [dx, dy] = deg(d);
  return [p[0] + dx * len, p[1] + dy * len];
};
function figure({ hip, torso, armB, armF, legB, legF }) {
  const TL = 170;
  const UA = 100;
  const LA = 90;
  const TH = 122;
  const SH = 116;
  const neck = step(hip, torso, TL);
  const head = step(neck, torso, 72);
  const chain = (start, [a1, a2], l1, l2) => {
    const mid = step(start, a1, l1);
    const end = step(mid, a2, l2);
    return {
      segs: [
        [...start, ...mid],
        [...mid, ...end],
      ],
      end,
    };
  };
  const ab = chain(neck, armB, UA, LA);
  const af = chain(neck, armF, UA, LA);
  const lb = chain(hip, legB, TH, SH);
  const lf = chain(hip, legF, TH, SH);
  const limb = (c, w) => capsule(c.segs, w, SKIN, 7);
  const foot = (c) => sticker(C(c.end[0], c.end[1], 28), WHITE, 7);
  const hand = (c) => sticker(C(c.end[0], c.end[1], 24), SKIN, 7);
  return (
    limb(ab, 54) +
    hand(ab) +
    limb(lb, 66) +
    foot(lb) +
    capsule([[...hip, ...neck]], 104, SHIRT, 7) +
    sticker(C(head[0], head[1], 66), SKIN, 7) +
    `<path d="M ${head[0] - 66} ${head[1] - 4} A 66 66 0 0 1 ${head[0] + 66} ${head[1] - 4} Z" fill="#6B4A3A" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    line(`M ${head[0] - 64} ${head[1] - 8} L ${head[0] + 64} ${head[1] - 8}`, 14, PEACH) +
    C(head[0] - 18, head[1] + 16, 8, `fill="${INK}"`) +
    C(head[0] + 18, head[1] + 16, 8, `fill="${INK}"`) +
    limb(lf, 66) +
    foot(lf) +
    limb(af, 54) +
    hand(af)
  );
}
const MOVES = {
  march: {
    bg: '#EAF5FB',
    floor: 650,
    pose: {
      hip: [384, 410],
      torso: 180,
      armB: [-30, -10],
      armF: [40, 100],
      legB: [0, 0],
      legF: [100, 0],
    },
  },
  jack_low: {
    bg: '#FFF4D6',
    floor: 650,
    pose: {
      hip: [384, 410],
      torso: 180,
      armB: [-140, -152],
      armF: [140, 152],
      legB: [-6, -2],
      legF: [28, 18],
    },
  },
  squat: {
    bg: '#E7F6EF',
    floor: 618,
    pose: {
      hip: [350, 470],
      torso: 155,
      armB: [96, 90],
      armF: [92, 88],
      legB: [78, -14],
      legF: [82, -10],
    },
  },
  lunge: {
    bg: '#FDE7DC',
    floor: 582,
    pose: {
      hip: [384, 430],
      torso: 180,
      armB: [30, -40],
      armF: [20, -30],
      legB: [-35, -95],
      legF: [80, 0],
    },
  },
  plank: {
    bg: '#EAF5FB',
    floor: 540,
    pose: {
      hip: [450, 465],
      torso: -104,
      armB: [2, -90],
      armF: [0, -90],
      legB: [76, 76],
      legF: [77, 77],
    },
  },
  climber: {
    bg: '#FBE9EC',
    floor: 622,
    pose: {
      hip: [460, 450],
      torso: -101,
      armB: [2, 2],
      armF: [0, 0],
      legB: [49, 49],
      legF: [-55, 30],
    },
  },
  leg_raise: {
    bg: '#FFF4D6',
    floor: 612,
    pose: {
      hip: [470, 560],
      torso: -90,
      armB: [88, 92],
      armF: [86, 90],
      legB: [172, 176],
      legF: [168, 174],
    },
  },
  stretch: {
    bg: '#E7F6EF',
    floor: 660,
    pose: {
      hip: [384, 420],
      torso: 188,
      armB: [-150, 172],
      armF: [150, -172],
      legB: [-10, -8],
      legF: [10, 8],
    },
  },
};
for (const [name, m] of Object.entries(MOVES)) {
  const tile = `<rect x="24" y="24" width="720" height="720" rx="96" fill="${m.bg}" stroke="${INK}" stroke-width="8"/>`;
  const floor = line(`M 120 ${m.floor} L 648 ${m.floor}`, 10, '#E6D3C8');
  add('moves', `move_${name}`, 768, 768, tile + floor + figure(m.pose));
}

// ---------------------------------------------------------------------------
// Demo 假 AI 的餐點「照片」（768×768；src/data/repos/demo/mealSamples.ts 的 7 個樣本）
// ---------------------------------------------------------------------------
const photo = (body, bg = '#EFD9C1') =>
  R(0, 0, 768, 768, 0, `fill="${bg}"`) +
  line('M 0 640 L 768 600', 3, '#D9BFA3') +
  line('M 0 180 L 768 150', 3, '#D9BFA3') +
  body;
const dots = (pts, r, color) => pts.map(([x, y]) => C(x, y, r, `fill="${color}"`)).join('');
const GREEN = '#7CC36A';
const FRIED = '#D9893B';
const RED = '#E35D4F';

add(
  'meal',
  'sample_bento',
  768,
  768,
  photo(
    sticker(R(104, 164, 560, 440, 48), '#C98B5A') +
      sticker(R(132, 192, 504, 384, 30), '#F7EFE6', 7) +
      sticker(R(152, 212, 220, 344, 26), WHITE, 6) +
      dots(
        [
          [200, 260],
          [250, 320],
          [300, 280],
          [220, 420],
          [320, 470],
          [270, 510],
        ],
        6,
        INK,
      ) +
      sticker(
        P(
          'M 396 228 C 520 206 616 236 614 300 C 618 372 520 396 410 372 C 382 330 380 270 396 228 Z',
        ),
        FRIED,
      ) +
      line('M 430 270 L 580 262', 6, '#B86A2A') +
      line('M 430 320 L 580 318', 6, '#B86A2A') +
      sticker(C(452, 476, 54) + C(536, 488, 46), GREEN) +
      sticker(E(598, 500, 40, 34), BUTTER),
  ),
);
add(
  'meal',
  'sample_mcd',
  768,
  768,
  photo(
    sticker(R(70, 150, 628, 470, 36), RED) +
      // 漢堡
      sticker(E(250, 360, 130, 66), '#E7A25A') +
      sticker(R(122, 380, 256, 36, 18), '#6B3B23', 7) +
      sticker(P('M 116 420 Q 250 452 384 420 L 384 440 Q 250 470 116 440 Z'), GREEN, 6) +
      sticker(R(124, 444, 252, 54, 26), '#E7A25A') +
      dots(
        [
          [210, 330],
          [260, 318],
          [300, 340],
        ],
        6,
        WHITE,
      ) +
      // 薯條
      sticker(
        R(442, 300, 26, 130, 8) +
          R(476, 286, 26, 140, 8) +
          R(510, 296, 26, 130, 8) +
          R(544, 290, 26, 140, 8),
        '#F6C945',
        6,
      ) +
      sticker(P('M 420 380 L 600 380 L 582 520 L 438 520 Z'), '#E84B3C') +
      sticker(C(510, 448, 22), '#F6C945', 6) +
      // 可樂
      sticker(P('M 600 250 L 680 250 L 668 420 L 612 420 Z'), WHITE) +
      sticker(R(604, 300, 72, 50, 4), RED, 5) +
      line('M 650 250 L 672 186', 12, PEACH),
  ),
);
add(
  'meal',
  'sample_boba',
  768,
  768,
  photo(
    sticker(P('M 250 190 L 518 190 L 488 660 L 280 660 Z'), '#F4E3C9') +
      sticker(P('M 258 280 L 510 280 L 488 650 L 280 650 Z'), '#C8946A', 6) +
      dots(
        [
          [310, 600],
          [350, 620],
          [390, 600],
          [430, 622],
          [460, 598],
          [330, 560],
          [380, 566],
          [430, 560],
          [470, 548],
        ],
        16,
        INK,
      ) +
      sticker(R(236, 168, 296, 40, 18), WHITE) +
      line('M 420 186 L 470 70', 22, PEACH),
  ),
);
add(
  'meal',
  'sample_chicken',
  768,
  768,
  photo(
    sticker(P('M 150 200 L 618 200 L 590 640 L 178 640 Z'), '#F3E6C8') +
      sticker(
        P(
          'M 196 260 C 300 220 470 214 560 262 C 640 320 600 520 520 584 C 420 640 260 620 210 556 C 150 470 140 330 196 260 Z',
        ),
        FRIED,
      ) +
      dots(
        [
          [270, 320],
          [350, 300],
          [450, 330],
          [520, 400],
          [300, 450],
          [400, 500],
          [480, 520],
          [330, 540],
        ],
        9,
        '#B86A2A',
      ) +
      sticker(R(300, 600, 160, 60, 18), WHITE, 6),
  ),
);
add(
  'meal',
  'sample_buffet',
  768,
  768,
  photo(
    sticker(R(96, 150, 576, 470, 40), '#9CC7E0') +
      sticker(R(124, 178, 250, 200, 24), WHITE, 6) +
      dots(
        [
          [180, 230],
          [240, 270],
          [300, 240],
          [200, 320],
          [320, 330],
        ],
        6,
        '#E6DCD2',
      ) +
      sticker(R(394, 178, 250, 200, 24), '#F7EFE6', 6) +
      sticker(
        P('M 440 300 C 440 230 540 210 580 250 C 610 290 580 340 520 340 L 470 360 Z'),
        '#A8642F',
      ) +
      sticker(R(440, 330, 40, 26, 10), WHITE, 5) +
      sticker(R(124, 398, 250, 194, 24), '#F7EFE6', 6) +
      sticker(C(200, 480, 48) + C(290, 500, 52) + C(240, 430, 34), GREEN) +
      sticker(R(394, 398, 250, 194, 24), '#F7EFE6', 6) +
      sticker(C(470, 480, 42) + C(560, 510, 40), RED) +
      sticker(C(520, 450, 38) + C(470, 540, 30), '#F6C945'),
  ),
);
add(
  'meal',
  'sample_salad',
  768,
  768,
  photo(
    sticker(E(384, 420, 280, 220), WHITE) +
      sticker(E(384, 400, 240, 170), '#E9F4E2', 6) +
      sticker(C(290, 380, 64) + C(390, 330, 70) + C(480, 390, 62) + C(380, 450, 66), GREEN) +
      sticker(R(320, 360, 120, 44, 16) + R(400, 410, 120, 44, 16), '#F3D9B5', 6) +
      sticker(C(270, 470, 26) + C(500, 320, 24) + C(520, 470, 24), RED, 6),
  ),
);
add(
  'meal',
  'sample_not_food',
  768,
  768,
  photo(
    sticker(R(170, 170, 380, 470, 24, `transform="rotate(-6 360 400)"`), SKY) +
      sticker(R(196, 190, 330, 420, 14, `transform="rotate(-6 360 400)"`), WHITE, 6) +
      line('M 250 300 L 470 276', 8, '#C9C2BC') +
      line('M 254 350 L 474 326', 8, '#C9C2BC') +
      line('M 258 400 L 420 382', 8, '#C9C2BC') +
      sticker(R(520, 220, 40, 360, 12, `transform="rotate(18 540 400)"`), BUTTER) +
      sticker(P('M 470 560 L 510 572 L 474 620 Z'), PEACH, 6),
    '#E7E2DC',
  ),
);

// ---------------------------------------------------------------------------
// 輸出
// ---------------------------------------------------------------------------
const render = (a) =>
  new Resvg(svg(a.w, a.h, a.body), { fitTo: { mode: 'original' } }).render().asPng();

if (REF_OUT) {
  for (const a of assets) {
    fs.mkdirSync(path.join(REF_OUT, a.dir), { recursive: true });
    fs.writeFileSync(path.join(REF_OUT, a.dir, `${a.name}.png`), render(a));
  }
  const index = assets.map(({ dir, name, w, h }) => ({ dir, name, w, h }));
  fs.writeFileSync(path.join(REF_OUT, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  console.log(`references: ${assets.length} → ${path.relative(process.cwd(), REF_OUT)}`);
  process.exit(0);
}

const sha1 = (buf) => crypto.createHash('sha1').update(buf).digest('hex');
const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};

let written = 0;
let kept = 0;
for (const a of assets) {
  const dir = path.join(ROOT, a.dir);
  fs.mkdirSync(dir, { recursive: true });
  const rel = `${a.dir}/${a.name}.png`;
  const file = path.join(ROOT, rel);
  if (!FORCE && fs.existsSync(file) && manifest[rel] !== sha1(fs.readFileSync(file))) {
    kept++; // 美術已交件（或手動改過）→ 不碰
    continue;
  }
  const png = render(a);
  fs.writeFileSync(file, png);
  manifest[rel] = sha1(png);
  written++;
}
fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');

// assetMap.ts：所有素材的靜態 require（Metro 只吃得懂字面量 require）
const byDir = {};
for (const a of assets) (byDir[a.dir] ??= []).push(a.name);
const lines = ['// ⚠️ 自動產生，請勿手改：node scripts/gen-placeholders.mjs', ''];
for (const [dir, names] of Object.entries(byDir)) {
  lines.push(`export const ${dir}Assets = {`);
  for (const n of names)
    lines.push(`  ${n}: require('../../../assets/${dir}/${n}.png') as number,`);
  lines.push('} as const;', '');
}
lines.push(
  'export type AvatarAssetName = keyof typeof avatarAssets;',
  'export type SpriteAssetName = keyof typeof spriteAssets;',
  'export type AppleAssetName = keyof typeof appleAssets;',
  'export type MoveAssetName = keyof typeof movesAssets;',
  'export type MealAssetName = keyof typeof mealAssets;',
  '',
);
// 角色比例：圓形頭像的裁切區（原稿的頭部區域 (212,60)–(812,660) 跟著頭縮放）、頭髮擺動的支點
const r1 = (v) => Math.round(v * 10) / 10;
lines.push(
  `/** 角色比例（${HEADS} 頭身，1024×1536 畫布 px）：headBox＝圓形頭像裁切區，headCenterY＝頭的中心（頭髮擺動支點） */`,
  'export const avatarLayout = {',
  `  heads: ${HEADS},`,
  `  headBox: { x: ${r1(headX(212))}, y: ${r1(headY(60))}, size: ${r1(600 * HEAD_S)} },`,
  `  headCenterY: ${r1(headY(380))},`,
  '} as const;',
  '',
);
fs.writeFileSync(path.resolve('src/components/avatar/assetMap.ts'), lines.join('\n'));

console.log(
  `placeholders: ${written} written, ${kept} kept (art delivered), ${assets.length} total → assetMap.ts`,
);
