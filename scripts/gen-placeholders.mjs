// 產生 docs/04 §7 規定檔名的「占位素材」（v2：SVG 向量繪製 → resvg 轉 PNG，描邊、3D 公仔 3.5 頭身、反鋸齒），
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
const WHITE = '#FFFFFF';
const BUTTER = '#FFE3A3';
const GOLD = '#FFD36E';
const MINT = '#8FD3B6';
const ROSE = '#E8A3AE';
const SKY = '#A9D6EE';
const PEACH = '#F08A5D';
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
// 角色（1024×1536，腳底中心 (512,1480)）：3D 公仔 3.5 頭身（avatarCatalog.json v2）
// ---------------------------------------------------------------------------
const CATALOG = JSON.parse(fs.readFileSync(path.resolve('src/domain/avatarCatalog.json'), 'utf8'));
const AW = 1024;
const AH = 1536;
const assets = []; // { dir, name, w, h, body }
const add = (dir, name, w, h, body) => assets.push({ dir, name, w, h, body });
OUT = 6; // 角色與台座描邊

// 3D 公仔服裝色票（奶油、墨綠、深墨綠、石灰）
const CREAM = '#F3E9D2';
const CREAM_DARK = '#DCD0B6';
const FGREEN = '#5E7F3E';
const DGREEN = '#4A6630';
const SGRAY = '#9C9A93';
const SGRAY_DARK = '#7D7B74';

/** 頭身：從 avatarCatalog.json 讀（3.5）；頭部原稿頭頂 92 → 下巴 633，以頭頂為準等比縮小 */
const HEADS = CATALOG.heads;
const TOP_Y = 92; // 頭頂（頭髮最高點）
const FOOT_Y = 1480; // 腳底
const HEAD_S = (FOOT_Y - TOP_Y) / HEADS / (633 - TOP_Y);
const headX = (x) => 512 + (x - 512) * HEAD_S;
const headY = (y) => TOP_Y + (y - TOP_Y) * HEAD_S;
const CHIN_Y = Math.round(headY(633));

/** 身體關節的高度：下巴 → 腳底之間的比例（0–1） */
const at = (t) => Math.round(CHIN_Y + (FOOT_Y - CHIN_Y) * t);
const J = {
  shoulder: at(0.05),
  chest: at(0.16),
  waist: at(0.3),
  hip: at(0.4),
  crotch: at(0.48),
  knee: at(0.72),
  ankle: at(0.92),
};

// 膝蓋以下三種體型共用（一張鞋子圖三種體型都能對齊）
const SHIN_C = 62; // 小腿中心離中線：512±62
const SHIN_L = 512 - SHIN_C; // 450
const SHIN_R = 512 + SHIN_C; // 574
const CALF_W = 84;
const ANKLE_W = 62;

// --- 身體：normal／chubby／round（圓滾滾＝吹飽的氣球，有精神、不邋遢） ---
// 數字都是「離中線的半寬」（px）：sh 肩、ch 胸、wa 腰、hip 臀、hem 上衣下擺；drop＝下擺往下圓的程度
const BODY = {
  normal: {
    sh: 140,
    ch: 138,
    wa: 128,
    hip: 134,
    hem: 140,
    drop: 0,
    legC: 56,
    thigh: 116,
    knee: 84,
    arm: 58,
    armOut: 0,
  },
  chubby: {
    sh: 150,
    ch: 172,
    wa: 186,
    hip: 166,
    hem: 178,
    drop: 14,
    legC: 64,
    thigh: 132,
    knee: 92,
    arm: 64,
    armOut: 34,
  },
  round: {
    sh: 158,
    ch: 216,
    wa: 254,
    hip: 192,
    hem: 204,
    drop: 34,
    legC: 76,
    thigh: 148,
    knee: 100,
    arm: 70,
    armOut: 84,
  },
};

/** 每種體型的關節位置（身體、衣服、身上配件共用，確保貼合且都在 regions 範圍裡） */
function bodyGeom(b) {
  const sx = 512 - b.sh + 22 - b.armOut * 0.2; // 左肩關節（手臂上端）
  const hx = 512 - b.sh - 36 - b.armOut * 0.84; // 左手中心（round 也在 top/body region 內）
  const sy = J.shoulder + 30;
  const hy = J.crotch - 22 - b.armOut * 0.4;
  const handR = Math.round(b.arm * 0.5); // 29 / 32 / 35
  const ay = hy - Math.round(handR * 0.55); // 手腕（手臂下端，手露出來）
  return {
    lc: 512 - b.legC,
    rc: 512 + b.legC,
    sx,
    sxr: 1024 - sx,
    sy,
    hx,
    hxr: 1024 - hx,
    hy,
    ay,
    handR,
    hemY: J.hip + 40 + b.drop, // 上衣下擺
  };
}

/** 管子（腿）：從 (cx0, y0) 寬 w0 斜到 (cx1, y1) 寬 w1；wm＝中段寬 */
function tube(cx0, y0, cx1, y1, w0, w1, wm = (w0 + w1) / 2) {
  const [a, m, b] = [w0 / 2, wm / 2, w1 / 2];
  const ym = (y0 + y1) / 2;
  const cxm = (cx0 + cx1) / 2;
  const cx01 = (cx0 + cxm) / 2;
  const cx12 = (cxm + cx1) / 2;
  return (
    `M ${cx0 - a} ${y0} A ${a} ${a / 2} 0 0 1 ${cx0 + a} ${y0} ` +
    `C ${cx01 + a} ${(y0 + ym) / 2} ${cxm + m} ${ym - (ym - y0) * 0.3} ${cxm + m} ${ym} ` +
    `C ${cxm + m} ${ym + (y1 - ym) * 0.4} ${cx12 + b} ${y1 - (y1 - ym) * 0.4} ${cx1 + b} ${y1} ` +
    `A ${b} ${b / 2} 0 0 1 ${cx1 - b} ${y1} ` +
    `C ${cx12 - b} ${y1 - (y1 - ym) * 0.4} ${cxm - m} ${ym + (y1 - ym) * 0.4} ${cxm - m} ${ym} ` +
    `C ${cxm - m} ${ym - (ym - y0) * 0.3} ${cx01 - a} ${(y0 + ym) / 2} ${cx0 - a} ${y0} Z`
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

/** 上衣外輪廓：斜肩 → 胸 → 腰 → 下擺 */
function torsoPath(b) {
  const s = torsoSide(b);
  const rt = ([w, y]) => `${512 + w} ${y}`;
  const lt = ([w, y]) => `${512 - w} ${y}`;
  const dip = s[3][1] + 24 + b.drop;
  return (
    `M ${lt(s[0])} C 442 ${J.shoulder - 10} 582 ${J.shoulder - 10} ${rt(s[0])} ` +
    `C ${rt(s[1])} ${rt(s[2])} ${rt(s[3])} ` +
    `C ${512 + b.hem * 0.55} ${dip} ${512 - b.hem * 0.55} ${dip} ${lt(s[3])} ` +
    `C ${lt(s[2])} ${lt(s[1])} ${lt(s[0])} Z`
  );
}

/** 無袖上衣（背心／運動背心）輪廓：挖出袖窿與領口，露出身體肩膀與手臂 */
function tankPath(b, hemY = bodyGeom(b).hemY, neckDrop = 62) {
  const strapOut = b.sh - 26;
  const strapIn = 52;
  const armY = J.chest + 18;
  const armW = Math.min(b.ch + 4, torsoHalf(b, armY));
  const hemW = torsoHalf(b, hemY);
  const dip = hemY + 18 + (hemY > J.waist ? b.drop * 0.7 : 0);
  return (
    `M ${512 - strapOut} ${J.shoulder + 12} L ${512 - strapIn} ${J.shoulder + 8} ` +
    `Q 512 ${J.shoulder + neckDrop} ${512 + strapIn} ${J.shoulder + 8} ` +
    `L ${512 + strapOut} ${J.shoulder + 12} ` +
    `Q ${512 + strapOut - 8} ${J.chest - 16} ${512 + armW} ${armY} ` +
    `C ${512 + b.wa + 2} ${J.waist} ${512 + hemW} ${Math.min(hemY, J.hip)} ${512 + hemW} ${hemY} ` +
    `C ${512 + hemW * 0.55} ${dip} ${512 - hemW * 0.55} ${dip} ${512 - hemW} ${hemY} ` +
    `C ${512 - hemW} ${Math.min(hemY, J.hip)} ${512 - b.wa - 2} ${J.waist} ${512 - armW} ${armY} ` +
    `Q ${512 - strapOut + 8} ${J.chest - 16} ${512 - strapOut} ${J.shoulder + 12} Z`
  );
}

/** 針織背心（V 領、無袖，下擺蓋住褲頭） */
function vestPath(b) {
  const hemY = bodyGeom(b).hemY;
  const strapOut = b.sh - 22;
  const strapIn = 46;
  const armY = J.chest + 16;
  const armW = Math.min(b.ch + 6, torsoHalf(b, armY));
  const dip = hemY + 22 + b.drop;
  return (
    `M ${512 - strapOut} ${J.shoulder + 12} L ${512 - strapIn} ${J.shoulder + 6} ` +
    `L 512 ${J.chest + 24} L ${512 + strapIn} ${J.shoulder + 6} ` +
    `L ${512 + strapOut} ${J.shoulder + 12} ` +
    `Q ${512 + strapOut - 8} ${J.chest - 18} ${512 + armW} ${armY} ` +
    `C ${512 + b.wa + 4} ${J.waist} ${512 + b.hem} ${J.hip} ${512 + b.hem} ${hemY} ` +
    `C ${512 + b.hem * 0.55} ${dip} ${512 - b.hem * 0.55} ${dip} ${512 - b.hem} ${hemY} ` +
    `C ${512 - b.hem} ${J.hip} ${512 - b.wa - 4} ${J.waist} ${512 - armW} ${armY} ` +
    `Q ${512 - strapOut + 8} ${J.chest - 18} ${512 - strapOut} ${J.shoulder + 12} Z`
  );
}

/** 褲頭（腰下 26px）：嚴格不比上衣寬，且在 bottom region 寬度內；inset＝內搭內縮 */
function waistband(b, inset = 0) {
  const top = J.waist + 26;
  const tw = Math.min(b.wa + 2, torsoHalf(b, top) - 8, 226) - inset;
  const hw = Math.min(b.hip + 10, 224) - inset;
  return { top, tw, hw };
}

/** 短褲（腰 → 胯下，兩個褲管；hemY＝褲管下緣，taper＝緊身往大腿內收） */
function shortsPath(b, hemY, inset = 0, taper = 0) {
  const { top, tw, hw } = waistband(b, inset);
  const legOut = Math.min(hw + 4 - taper, 226 - inset);
  const legMidX = 512 + (b.legC + SHIN_C) / 2;
  const legMidXL = 1024 - legMidX;
  return (
    `M ${512 - tw} ${top} L ${512 + tw} ${top} ` +
    `C ${512 + Math.min(tw + 4, 230)} ${top + 48} ${512 + hw} ${J.hip - 8} ${512 + legOut} ${hemY} ` +
    `Q ${legMidX} ${hemY + 14} 520 ${hemY + 4} L 512 ${J.crotch + 8} L 504 ${hemY + 4} ` +
    `Q ${legMidXL} ${hemY + 14} ${512 - legOut} ${hemY} ` +
    `C ${512 - hw} ${J.hip - 8} ${512 - Math.min(tw + 4, 230)} ${top + 48} ${512 - tw} ${top} Z`
  );
}

/** 長褲／七分褲（腰 → 跟著大腿斜到共用膝蓋 SHIN_L/R → 共用腳踝） */
function pantsPath(b, { endY = J.ankle - 2, loose = 16, cuffW = ANKLE_W / 2 + 16 } = {}) {
  const { top, tw, hw } = waistband(b);
  const kwOut = b.knee / 2 + loose;
  const kwIn = Math.min(b.knee / 2 + loose * 0.7, SHIN_C - 6); // 內側不互撞
  const cwIn = Math.min(cuffW, SHIN_C - 10);
  const isCropped = endY < J.ankle - 40;
  const rMidY = isCropped ? Math.min(J.knee, endY - 30) : J.knee;
  return (
    `M ${512 - tw} ${top} L ${512 + tw} ${top} ` +
    `C ${512 + Math.min(tw + 4, 230)} ${top + 48} ${512 + hw} ${J.hip - 8} ${512 + hw} ${J.crotch + 12} ` +
    `C ${SHIN_R + kwOut + 6} ${rMidY - 120} ${SHIN_R + kwOut} ${rMidY} ${SHIN_R + cuffW} ${endY} ` +
    `Q ${SHIN_R} ${endY + 10} ${SHIN_R - cwIn} ${endY} ` +
    `C ${SHIN_R - kwIn} ${rMidY} 516 ${J.crotch + 110} 516 ${J.crotch + 14} ` +
    `L 512 ${J.crotch + 4} L 508 ${J.crotch + 14} ` +
    `C 508 ${J.crotch + 110} ${SHIN_L + kwIn} ${rMidY} ${SHIN_L + cwIn} ${endY} ` +
    `Q ${SHIN_L} ${endY + 10} ${SHIN_L - cuffW} ${endY} ` +
    `C ${SHIN_L - kwOut} ${rMidY} ${SHIN_L - kwOut - 6} ${rMidY - 120} ${512 - hw} ${J.crotch + 12} ` +
    `C ${512 - hw} ${J.hip - 8} ${512 - Math.min(tw + 4, 230)} ${top + 48} ${512 - tw} ${top} Z`
  );
}

/** 百褶裙（A 字，腰 → 大腿中段；不超出 bottom region） */
function skirt(b) {
  const top = J.waist + 28;
  const hemY = J.crotch + 106;
  const tw = Math.min(b.wa + 2, torsoHalf(b, top) - 8, 224);
  const hw = Math.min(Math.max(b.hip + 38, tw + 12), 232);
  return {
    top,
    hemY,
    tw,
    hw,
    d: `M ${512 - tw} ${top} L ${512 + tw} ${top} L ${512 + hw} ${hemY} Q 512 ${hemY + 20} ${512 - hw} ${hemY} Z`,
  };
}

/** 腿：大腿從各體型 512±legC 斜到共用膝蓋 512±62；膝蓋以下三體型完全共用 */
function legShapes(b) {
  const pairs = [
    [512 - b.legC, SHIN_L],
    [512 + b.legC, SHIN_R],
  ];
  return pairs
    .map(
      ([hipX, shinX]) =>
        P(tube(hipX, J.crotch - 60, shinX, J.knee + 10, b.thigh, CALF_W, (b.thigh + b.knee) / 2)) +
        P(tube(shinX, J.knee - 6, shinX, J.ankle + 14, CALF_W, ANKLE_W, CALF_W)),
    )
    .join('');
}

// 脖子（下巴底下有陰影；頂端在 body region y>=470 裡）
const NECK =
  sticker(R(480, CHIN_Y - 10, 64, J.shoulder - CHIN_Y + 46, 26), SKIN) +
  P(`M 480 ${CHIN_Y + 4} Q 512 ${CHIN_Y + 34} 544 ${CHIN_Y + 4} Z`, `fill="${SKIN_CEL}"`);

// --- 身體圖層（body_<體型>）：脖子、軀幹皮膚、腿、簡單的腳、素色內搭短褲。不畫手臂 ---
for (const [base, b] of Object.entries(BODY)) {
  const bareFeet = sticker(E(SHIN_L - 4, 1456, 40, 20) + E(SHIN_R + 4, 1456, 40, 20), SKIN);
  const innerShorts = sticker(P(shortsPath(b, J.crotch + 44, 14)), '#EDE4DE');
  const skinTorso = shaded(P(torsoPath(b)), SKIN, {
    dx: 18,
    dy: 8,
    color: SKIN_CEL,
    opacity: 0.6,
  });
  const bodySvg =
    shaded(legShapes(b), SKIN, { dx: 14, dy: 0, color: SKIN_CEL, opacity: 0.75 }) +
    bareFeet +
    innerShorts +
    skinTorso +
    NECK;
  add('avatar', `body_${base}`, AW, AH, bodySvg);
}

// --- 上衣工具：小盾牌徽章、手臂（含袖子＋皮膚＋露出來的手）、拉鍊、帽子 ---
function shieldBadge(cx, cy, fill = DGREEN, inner = CREAM) {
  const d = `M ${cx - 14} ${cy - 14} L ${cx + 14} ${cy - 14} L ${cx + 14} ${cy + 2} Q ${cx} ${cy + 18} ${cx - 14} ${cy + 2} Z`;
  return (
    sticker(P(d), fill, 4) +
    P(
      `M ${cx - 7} ${cy - 8} L ${cx + 7} ${cy - 8} L ${cx + 7} ${cy + 1} Q ${cx} ${cy + 10} ${cx - 7} ${cy + 1} Z`,
      `fill="${inner}"`,
    )
  );
}

/** 畫兩隻手臂（含袖子＋露出的手）；sleeve: 'none' | 'short' | 'long' */
function drawArms(b, { sleeve = 'short', color = FGREEN, cuffColor = null, stripeColor = null }) {
  const { sx, sxr, sy, hx, hxr, hy, ay, handR } = bodyGeom(b);
  const long = sleeve === 'long';
  const none = sleeve === 'none';
  const armW = long ? b.arm + 10 : b.arm;
  // 無袖時手臂上端稍微往內收進肩膀，避免 round 體型肩處露出細縫
  const axL = none ? sx + 12 : sx;
  const axR = none ? sxr - 12 : sxr;
  const ay0 = none ? sy - 4 : sy;
  let out = capsule(
    [
      [axL, ay0, hx, ay],
      [axR, ay0, hxr, ay],
    ],
    armW,
    long ? color : SKIN,
  );
  // 長袖外側條紋（track 外套用）
  if (long && stripeColor) {
    const off = armW * 0.24;
    out +=
      line(`M ${sx - off} ${sy + 4} L ${hx - off * 0.8} ${ay - 8}`, 9, stripeColor) +
      line(`M ${sxr + off} ${sy + 4} L ${hxr + off * 0.8} ${ay - 8}`, 9, stripeColor);
  }
  // 長袖羅紋袖口（在手腕處，手一定要露出來）
  if (long && cuffColor) {
    const cuff = (x0, x1) => [
      x0 + (x1 - x0) * 0.82,
      sy + (ay - sy) * 0.82,
      x0 + (x1 - x0) * 0.94,
      sy + (ay - sy) * 0.94,
    ];
    out += capsule([cuff(sx, hx), cuff(sxr, hxr)], armW + 4, cuffColor, 6);
  }
  // 露出來的公仔圓手
  out += sticker(C(hx, hy, handR) + C(hxr, hy, handR), SKIN);
  // 短袖袖管（蓋住肩膀與上臂）
  if (sleeve === 'short') {
    const sl = 0.42;
    const lx1 = sx + (hx - sx) * sl;
    const rx1 = sxr + (hxr - sxr) * sl;
    const ly1 = sy + (ay - sy) * sl;
    out += capsule(
      [
        [sx, sy, lx1, ly1],
        [sxr, sy, rx1, ly1],
      ],
      b.arm + 12,
      color,
    );
    if (cuffColor) {
      // 乾淨的短袖滾邊條（橫跨袖口）
      const hw = (b.arm + 12) / 2 - 2;
      const angL = (Math.atan2(ay - sy, hx - sx) * 180) / Math.PI - 90;
      const angR = (Math.atan2(ay - sy, hxr - sxr) * 180) / Math.PI - 90;
      out +=
        `<g transform="translate(${lx1.toFixed(1)} ${ly1.toFixed(1)}) rotate(${angL.toFixed(1)})">` +
        sticker(R(-hw, -8, hw * 2, 16, 6), cuffColor, 4) +
        `</g>` +
        `<g transform="translate(${rx1.toFixed(1)} ${ly1.toFixed(1)}) rotate(${angR.toFixed(1)})">` +
        sticker(R(-hw, -8, hw * 2, 16, 6), cuffColor, 4) +
        `</g>`;
    }
  }
  return out;
}

/** 領口羅紋弧線 */
const crewNeck = (fill, w = 14) =>
  line(`M 464 ${J.shoulder + 2} Q 512 ${J.shoulder + 34} 560 ${J.shoulder + 2}`, w + 8, INK) +
  line(`M 464 ${J.shoulder + 2} Q 512 ${J.shoulder + 34} 560 ${J.shoulder + 2}`, w, fill);

/** 下擺羅紋帶（沿著上衣下擺弧度） */
function ribHem(b, color, stripe = null) {
  const { hemY } = bodyGeom(b);
  const w = b.hem - 2;
  const y0 = hemY - 22;
  const y1 = hemY;
  const dip0 = y0 + 24 + b.drop;
  const dip1 = y1 + 24 + b.drop;
  const band =
    `M ${512 - w} ${y0} C ${512 - w * 0.55} ${dip0} ${512 + w * 0.55} ${dip0} ${512 + w} ${y0} ` +
    `L ${512 + b.hem} ${y1} C ${512 + b.hem * 0.55} ${dip1} ${512 - b.hem * 0.55} ${dip1} ${512 - b.hem} ${y1} Z`;
  let out = sticker(P(band), color, 5);
  if (stripe) {
    const ym = (y0 + y1) / 2;
    const dipm = (dip0 + dip1) / 2;
    out += line(
      `M ${512 - w + 6} ${ym} C ${512 - w * 0.55} ${dipm} ${512 + w * 0.55} ${dipm} ${512 + w - 6} ${ym}`,
      5,
      stripe,
    );
  }
  return out;
}

/** 帽 T 後面的帽子（在脖子後面露出一圈，頂端 ≥ 504 保在 top region 裡） */
const backHood = (color) =>
  sticker(E(512, J.shoulder + 8, 96, 30), color) +
  E(512, J.shoulder + 12, 62, 16, `fill="${INK}" opacity="0.22"`);

/** 拉克蘭袖肩線（斜切到腋下） */
function raglanSeams(b) {
  return (
    line(
      `M 466 ${J.shoulder + 4} Q ${512 - b.sh * 0.58} ${J.chest - 20} ${512 - b.ch + 8} ${J.chest + 36}`,
      6,
    ) +
    line(
      `M 558 ${J.shoulder + 4} Q ${512 + b.sh * 0.58} ${J.chest - 20} ${512 + b.ch - 8} ${J.chest + 36}`,
      6,
    )
  );
}

/** 14 種上衣繪製器 */
const TOPS = {
  // 奶油色身體＋墨綠拉克蘭袖＋領口＋小盾牌徽章（預設）
  top_raglan: (b) => {
    const bx = 512 + Math.round(b.ch * 0.36);
    const clipId = `rag${uid++}`;
    const shoulderFill =
      `<defs><clipPath id="${clipId}">${P(torsoPath(b))}</clipPath></defs>` +
      `<g clip-path="url(#${clipId})">` +
      P(
        `M 300 ${J.shoulder - 20} L 468 ${J.shoulder - 20} L ${512 - b.ch + 8} ${J.chest + 38} L 300 ${J.chest + 48} Z`,
        `fill="${FGREEN}"`,
      ) +
      P(
        `M 724 ${J.shoulder - 20} L 556 ${J.shoulder - 20} L ${512 + b.ch - 8} ${J.chest + 38} L 724 ${J.chest + 48} Z`,
        `fill="${FGREEN}"`,
      ) +
      `</g>`;
    return (
      shaded(P(torsoPath(b)), CREAM, { dx: 24, dy: 12 }) +
      shoulderFill +
      raglanSeams(b) +
      crewNeck(FGREEN) +
      shieldBadge(bx, J.chest + 34, FGREEN, CREAM) +
      drawArms(b, { sleeve: 'short', color: FGREEN })
    );
  },

  // 奶油色＋墨綠領子與門襟
  top_polo: (b) => {
    const bx = 512 + Math.round(b.ch * 0.38);
    const collar =
      sticker(
        P(`M 456 ${J.shoulder - 2} L 512 ${J.shoulder + 40} L 472 ${J.shoulder + 62} Z`) +
          P(`M 568 ${J.shoulder - 2} L 512 ${J.shoulder + 40} L 552 ${J.shoulder + 62} Z`),
        FGREEN,
        5,
      ) +
      sticker(R(498, J.shoulder + 28, 28, 84, 8), FGREEN, 5) +
      C(512, J.shoulder + 56, 5, `fill="${CREAM}"`) +
      C(512, J.shoulder + 86, 5, `fill="${CREAM}"`);
    return (
      shaded(P(torsoPath(b)), CREAM, { dx: 24, dy: 12 }) +
      collar +
      shieldBadge(bx, J.chest + 36, FGREEN, CREAM) +
      drawArms(b, { sleeve: 'short', color: CREAM, cuffColor: FGREEN })
    );
  },

  // 墨綠短 T
  top_tee_green: (b) => {
    const bx = 512 + Math.round(b.ch * 0.36);
    return (
      shaded(P(torsoPath(b)), FGREEN, { dx: 24, dy: 12 }) +
      crewNeck(DGREEN) +
      shieldBadge(bx, J.chest + 34, CREAM, FGREEN) +
      drawArms(b, { sleeve: 'short', color: FGREEN })
    );
  },

  // 奶油短 T
  top_tee_cream: (b) => {
    const bx = 512 + Math.round(b.ch * 0.36);
    return (
      shaded(P(torsoPath(b)), CREAM, { dx: 24, dy: 12 }) +
      crewNeck(CREAM_DARK) +
      shieldBadge(bx, J.chest + 34, FGREEN, CREAM) +
      drawArms(b, { sleeve: 'short', color: CREAM })
    );
  },

  // 奶油色運動背心＋墨綠滾邊（無袖）
  top_tank: (b) => {
    const strapOut = b.sh - 26;
    const strapIn = 52;
    const armY = J.chest + 18;
    const armW = Math.min(b.ch + 4, torsoHalf(b, armY));
    const trim =
      line(
        `M ${512 - strapIn} ${J.shoulder + 12} Q 512 ${J.shoulder + 64} ${512 + strapIn} ${J.shoulder + 12}`,
        11,
        FGREEN,
      ) +
      line(
        `M ${512 - strapOut} ${J.shoulder + 14} Q ${512 - strapOut + 8} ${J.chest - 16} ${512 - armW} ${armY}`,
        10,
        FGREEN,
      ) +
      line(
        `M ${512 + strapOut} ${J.shoulder + 14} Q ${512 + strapOut - 8} ${J.chest - 16} ${512 + armW} ${armY}`,
        10,
        FGREEN,
      );
    return (
      drawArms(b, { sleeve: 'none' }) + shaded(P(tankPath(b)), CREAM, { dx: 22, dy: 12 }) + trim
    );
  },

  // 墨綠無袖背心＋徽章
  top_singlet: (b) => {
    const bx = 512 + Math.round(b.ch * 0.32);
    const strapIn = 52;
    const trim = line(
      `M ${512 - strapIn} ${J.shoulder + 12} Q 512 ${J.shoulder + 64} ${512 + strapIn} ${J.shoulder + 12}`,
      10,
      DGREEN,
    );
    return (
      drawArms(b, { sleeve: 'none' }) +
      shaded(P(tankPath(b)), FGREEN, { dx: 22, dy: 12 }) +
      trim +
      shieldBadge(bx, J.chest + 42, CREAM, FGREEN)
    );
  },

  // 墨綠運動短版上衣（露出身體圖層的腰）
  top_crop: (b) => {
    const cropHem = J.waist - 12;
    const hw = torsoHalf(b, cropHem);
    const strapIn = 52;
    const band =
      `M ${512 - hw} ${cropHem - 22} Q 512 ${cropHem - 6} ${512 + hw} ${cropHem - 22} ` +
      `L ${512 + hw} ${cropHem} Q 512 ${cropHem + 16} ${512 - hw} ${cropHem} Z`;
    const neckTrim = line(
      `M ${512 - strapIn} ${J.shoulder + 12} Q 512 ${J.shoulder + 62} ${512 + strapIn} ${J.shoulder + 12}`,
      10,
      CREAM,
    );
    return (
      drawArms(b, { sleeve: 'none' }) +
      shaded(P(tankPath(b, cropHem, 58)), FGREEN, { dx: 20, dy: 10 }) +
      sticker(P(band), CREAM, 5) +
      neckTrim
    );
  },

  // 帽 T：奶油色身體、墨綠袖子、帽子露出一圈、袋鼠口袋、抽繩
  top_hoodie: (b) => {
    const pw = 144 + b.armOut * 0.45;
    const pocket = sticker(R(512 - pw / 2, J.waist + 20, pw, 78, 26), CREAM_DARK, 6);
    const strings =
      line(`M 494 ${J.shoulder + 22} L 490 ${J.shoulder + 94}`, 6, DGREEN) +
      line(`M 530 ${J.shoulder + 22} L 534 ${J.shoulder + 94}`, 6, DGREEN) +
      C(490, J.shoulder + 98, 6, `fill="${CREAM}" stroke="${INK}" stroke-width="4"`) +
      C(534, J.shoulder + 98, 6, `fill="${CREAM}" stroke="${INK}" stroke-width="4"`);
    return (
      backHood(FGREEN) +
      shaded(P(torsoPath(b)), CREAM, { dx: 24, dy: 12 }) +
      ribHem(b, FGREEN) +
      pocket +
      crewNeck(FGREEN, 12) +
      strings +
      drawArms(b, { sleeve: 'long', color: FGREEN, cuffColor: DGREEN })
    );
  },

  // 墨綠拉鍊連帽外套＋帽子
  top_zip_hoodie: (b) => {
    const { hemY } = bodyGeom(b);
    const pw = 56 + b.armOut * 0.2;
    const px = 30 + b.armOut * 0.1;
    const pockets =
      sticker(R(512 - px - pw, J.waist + 22, pw, 72, 18), DGREEN, 5) +
      sticker(R(512 + px, J.waist + 22, pw, 72, 18), DGREEN, 5);
    const zip =
      line(`M 512 ${J.shoulder + 20} L 512 ${hemY + 12 + b.drop}`, 7, CREAM) +
      line(`M 512 ${J.shoulder + 20} L 512 ${hemY + 12 + b.drop}`, 2, INK) +
      sticker(R(506, J.shoulder + 34, 12, 20, 4), CREAM, 3);
    const strings =
      line(`M 492 ${J.shoulder + 20} L 488 ${J.shoulder + 84}`, 5, CREAM) +
      line(`M 532 ${J.shoulder + 20} L 536 ${J.shoulder + 84}`, 5, CREAM);
    return (
      backHood(DGREEN) +
      shaded(P(torsoPath(b)), FGREEN, { dx: 24, dy: 12 }) +
      ribHem(b, DGREEN) +
      pockets +
      zip +
      strings +
      drawArms(b, { sleeve: 'long', color: FGREEN, cuffColor: DGREEN })
    );
  },

  // 奶油色運動外套、墨綠袖子加奶油條紋、拉鍊
  top_track: (b) => {
    const { hemY } = bodyGeom(b);
    const bx = 512 + Math.round(b.ch * 0.42);
    const standCollar = sticker(R(464, J.shoulder - 20, 96, 36, 12), FGREEN, 5);
    const zip =
      line(`M 512 ${J.shoulder + 12} L 512 ${hemY + 14 + b.drop}`, 7, FGREEN) +
      line(`M 512 ${J.shoulder + 12} L 512 ${hemY + 14 + b.drop}`, 2, INK);
    return (
      standCollar +
      shaded(P(torsoPath(b)), CREAM, { dx: 24, dy: 12 }) +
      ribHem(b, FGREEN, CREAM) +
      zip +
      shieldBadge(bx, J.chest + 36, FGREEN, CREAM) +
      drawArms(b, { sleeve: 'long', color: FGREEN, cuffColor: CREAM, stripeColor: CREAM })
    );
  },

  // 奶油色大學 T＋羅紋
  top_sweat: (b) => {
    const vStitch = line(
      `M 492 ${J.shoulder + 26} L 512 ${J.shoulder + 52} L 532 ${J.shoulder + 26}`,
      5,
      CREAM_DARK,
    );
    return (
      shaded(P(torsoPath(b)), CREAM, { dx: 24, dy: 12 }) +
      ribHem(b, CREAM_DARK) +
      crewNeck(CREAM_DARK, 16) +
      vStitch +
      drawArms(b, { sleeve: 'long', color: CREAM, cuffColor: CREAM_DARK })
    );
  },

  // 墨綠飛行夾克＋奶油羅紋
  top_bomber: (b) => {
    const { hemY } = bodyGeom(b);
    const zip =
      line(`M 512 ${J.shoulder + 16} L 512 ${hemY + 14 + b.drop}`, 7, CREAM) +
      line(`M 512 ${J.shoulder + 16} L 512 ${hemY + 14 + b.drop}`, 2, INK);
    const welt =
      line(
        `M ${512 - b.wa * 0.58} ${J.waist + 28} L ${512 - b.wa * 0.34} ${J.waist + 64}`,
        8,
        DGREEN,
      ) +
      line(
        `M ${512 + b.wa * 0.58} ${J.waist + 28} L ${512 + b.wa * 0.34} ${J.waist + 64}`,
        8,
        DGREEN,
      );
    return (
      shaded(P(torsoPath(b)), FGREEN, { dx: 24, dy: 12 }) +
      ribHem(b, CREAM, FGREEN) +
      crewNeck(CREAM, 16) +
      zip +
      welt +
      drawArms(b, { sleeve: 'long', color: FGREEN, cuffColor: CREAM })
    );
  },

  // 棒球外套：墨綠身體、奶油袖子、釦子
  top_varsity: (b) => {
    const bx = 512 + Math.round(b.ch * 0.42);
    const { hemY } = bodyGeom(b);
    const placket = line(`M 512 ${J.shoulder + 22} L 512 ${hemY + 10 + b.drop}`, 5, DGREEN);
    const snaps = [0.22, 0.42, 0.62, 0.82]
      .map((t) => {
        const y = J.shoulder + 28 + (hemY - J.shoulder - 20) * t;
        return sticker(C(512, y, 7), CREAM, 3);
      })
      .join('');
    return (
      shaded(P(torsoPath(b)), FGREEN, { dx: 24, dy: 12 }) +
      ribHem(b, CREAM, FGREEN) +
      crewNeck(CREAM, 16) +
      placket +
      snaps +
      shieldBadge(bx, J.chest + 34, CREAM, FGREEN) +
      drawArms(b, { sleeve: 'long', color: CREAM, cuffColor: FGREEN })
    );
  },

  // 奶油色 V 領針織背心＋墨綠滾邊（無袖、手臂露出）
  top_vest: (b) => {
    const strapIn = 46;
    const strapOut = b.sh - 22;
    const armY = J.chest + 16;
    const armW = Math.min(b.ch + 6, torsoHalf(b, armY));
    const vTrim =
      line(
        `M ${512 - strapIn} ${J.shoulder + 10} L 512 ${J.chest + 26} L ${512 + strapIn} ${J.shoulder + 10}`,
        14,
        FGREEN,
      ) +
      line(
        `M ${512 - strapIn + 6} ${J.shoulder + 16} L 512 ${J.chest + 16} L ${512 + strapIn - 6} ${J.shoulder + 16}`,
        4,
        CREAM,
      );
    const armTrim =
      line(
        `M ${512 - strapOut} ${J.shoulder + 14} Q ${512 - strapOut + 8} ${J.chest - 18} ${512 - armW} ${armY}`,
        9,
        FGREEN,
      ) +
      line(
        `M ${512 + strapOut} ${J.shoulder + 14} Q ${512 + strapOut - 8} ${J.chest - 18} ${512 + armW} ${armY}`,
        9,
        FGREEN,
      );
    const knit = [J.waist - 20, J.waist + 30]
      .map((ky) => {
        const hw = torsoHalf(b, ky) - 24;
        return line(`M ${512 - hw} ${ky} Q 512 ${ky + 12} ${512 + hw} ${ky}`, 4, CREAM_DARK);
      })
      .join('');
    return (
      drawArms(b, { sleeve: 'none' }) +
      shaded(P(vestPath(b)), CREAM, { dx: 22, dy: 12 }) +
      knit +
      ribHem(b, FGREEN, CREAM) +
      vTrim +
      armTrim
    );
  },
};

for (const [id, draw] of Object.entries(TOPS)) {
  for (const [base, b] of Object.entries(BODY)) {
    add('avatar', `${id}_${base}`, AW, AH, draw(b));
  }
}

// --- 下裝（14 × 3）：褲頭嚴格比上衣下擺窄，長褲跟著大腿斜到共用腳踝 ---
function cargoPockets(b, y, fill, flap) {
  const pw = 34;
  const ph = 58;
  const lx = 512 - Math.min(b.hip + 4, 212);
  const rx = 512 + Math.min(b.hip + 4, 212) - pw;
  return (
    sticker(R(lx, y, pw, ph, 10) + R(rx, y, pw, ph, 10), fill, 5) +
    sticker(R(lx - 2, y, pw + 4, 18, 6) + R(rx - 2, y, pw + 4, 18, 6), flap, 4)
  );
}

function joggerCuffs(color) {
  const y = J.ankle - 14;
  const cw = ANKLE_W / 2 + 12;
  return sticker(R(SHIN_L - cw, y, cw * 2, 22, 10) + R(SHIN_R - cw, y, cw * 2, 22, 10), color, 5);
}

function waistDrawstring(b, color = CREAM) {
  const { top } = waistband(b);
  return (
    line(`M 498 ${top + 24} Q 484 ${top + 48} 494 ${top + 66}`, 6, color) +
    line(`M 526 ${top + 24} Q 540 ${top + 48} 530 ${top + 66}`, 6, color) +
    sticker(C(512, top + 24, 9), color, 4)
  );
}

const flyLine = () =>
  line(`M 512 ${J.crotch - 64} L 512 ${J.crotch - 4}`, 6, INK, 'opacity="0.65"');

const BOTTOMS = {
  // 墨綠加奶油側邊滾邊（預設）
  bottom_trim_shorts: (b) => {
    const hemY = J.crotch + 88;
    const { top, tw, hw } = waistband(b);
    const outX = Math.min(hw + 4, 226);
    const trim =
      line(
        `M ${512 - tw + 6} ${top + 10} C ${512 - tw} ${top + 54} ${512 - hw + 6} ${J.hip - 6} ${512 - outX + 6} ${hemY - 4}`,
        10,
        CREAM,
      ) +
      line(
        `M ${512 + tw - 6} ${top + 10} C ${512 + tw} ${top + 54} ${512 + hw - 6} ${J.hip - 6} ${512 + outX - 6} ${hemY - 4}`,
        10,
        CREAM,
      ) +
      line(
        `M ${512 - outX + 4} ${hemY - 4} Q ${512 - (b.legC + SHIN_C) / 2} ${hemY + 10} 504 ${hemY}`,
        9,
        CREAM,
      ) +
      line(
        `M ${512 + outX - 4} ${hemY - 4} Q ${512 + (b.legC + SHIN_C) / 2} ${hemY + 10} 520 ${hemY}`,
        9,
        CREAM,
      );
    return shaded(P(shortsPath(b, hemY)), FGREEN) + trim + flyLine();
  },

  // 奶油短褲
  bottom_cream_shorts: (b) => {
    const hemY = J.crotch + 88;
    const { top, tw } = waistband(b);
    return (
      shaded(P(shortsPath(b, hemY)), CREAM) +
      line(`M ${512 - tw + 10} ${top + 26} L ${512 + tw - 10} ${top + 26}`, 5, CREAM_DARK) +
      flyLine()
    );
  },

  // 墨綠抽繩短褲
  bottom_drawstring_shorts: (b) => {
    const hemY = J.crotch + 88;
    const { hw } = waistband(b);
    const outX = Math.min(hw + 4, 226);
    return (
      shaded(P(shortsPath(b, hemY)), FGREEN) +
      line(
        `M ${512 - outX + 6} ${hemY - 4} Q ${512 - (b.legC + SHIN_C) / 2} ${hemY + 10} 504 ${hemY}`,
        8,
        CREAM,
      ) +
      line(
        `M ${512 + outX - 6} ${hemY - 4} Q ${512 + (b.legC + SHIN_C) / 2} ${hemY + 10} 520 ${hemY}`,
        8,
        CREAM,
      ) +
      waistDrawstring(b, CREAM) +
      flyLine()
    );
  },

  // 墨綠工裝短褲（側口袋）
  bottom_cargo_shorts: (b) => {
    const hemY = J.crotch + 102;
    return (
      shaded(P(shortsPath(b, hemY)), FGREEN) +
      cargoPockets(b, J.hip + 32, DGREEN, FGREEN) +
      flyLine()
    );
  },

  // 墨綠單車褲（貼身、到大腿中段）
  bottom_bike_shorts: (b) => {
    const hemY = J.crotch + 138;
    return shaded(P(shortsPath(b, hemY, 4, 14)), FGREEN) + flyLine();
  },

  // 墨綠運動長褲＋奶油側條
  bottom_track_pants: (b) => {
    const { top, tw, hw } = waistband(b);
    const kw = b.knee / 2 + 16;
    const cw = ANKLE_W / 2 + 16;
    const endY = J.ankle - 2;
    const stripes =
      line(
        `M ${512 - tw + 10} ${top + 14} C ${512 - hw + 10} ${J.crotch} ${SHIN_L - kw + 10} ${J.knee} ${SHIN_L - cw + 10} ${endY - 4}`,
        11,
        CREAM,
      ) +
      line(
        `M ${512 + tw - 10} ${top + 14} C ${512 + hw - 10} ${J.crotch} ${SHIN_R + kw - 10} ${J.knee} ${SHIN_R + cw - 10} ${endY - 4}`,
        11,
        CREAM,
      );
    return shaded(P(pantsPath(b)), FGREEN) + stripes + flyLine();
  },

  // 墨綠縮口運動長褲
  bottom_joggers: (b) =>
    shaded(P(pantsPath(b, { endY: J.ankle - 6, loose: 18, cuffW: ANKLE_W / 2 + 10 })), FGREEN) +
    joggerCuffs(DGREEN) +
    waistDrawstring(b, CREAM) +
    flyLine(),

  // 奶油縮口運動長褲
  bottom_cream_joggers: (b) =>
    shaded(P(pantsPath(b, { endY: J.ankle - 6, loose: 18, cuffW: ANKLE_W / 2 + 10 })), CREAM) +
    joggerCuffs(CREAM_DARK) +
    waistDrawstring(b, FGREEN) +
    flyLine(),

  // 墨綠工裝長褲（口袋＋縮口）
  bottom_cargo_green: (b) =>
    shaded(P(pantsPath(b, { endY: J.ankle - 6, loose: 20, cuffW: ANKLE_W / 2 + 12 })), FGREEN) +
    cargoPockets(b, J.crotch + 56, DGREEN, FGREEN) +
    joggerCuffs(DGREEN) +
    flyLine(),

  // 石灰工裝長褲（口袋＋縮口）
  bottom_cargo_gray: (b) =>
    shaded(P(pantsPath(b, { endY: J.ankle - 6, loose: 20, cuffW: ANKLE_W / 2 + 12 })), SGRAY) +
    cargoPockets(b, J.crotch + 56, SGRAY_DARK, SGRAY) +
    joggerCuffs(SGRAY_DARK) +
    flyLine(),

  // 奶油工裝長褲（口袋＋縮口）
  bottom_cargo_cream: (b) =>
    shaded(P(pantsPath(b, { endY: J.ankle - 6, loose: 20, cuffW: ANKLE_W / 2 + 12 })), CREAM) +
    cargoPockets(b, J.crotch + 56, CREAM_DARK, CREAM) +
    joggerCuffs(CREAM_DARK) +
    flyLine(),

  // 墨綠七分緊身褲（到膝下）
  bottom_leggings: (b) =>
    shaded(P(pantsPath(b, { endY: J.knee + 88, loose: 6, cuffW: CALF_W / 2 + 4 })), FGREEN) +
    flyLine(),

  // 墨綠百褶裙
  bottom_skirt_green: (b) => {
    const s = skirt(b);
    const pleats = [0.22, 0.38, 0.5, 0.62, 0.78]
      .map((t) => {
        const x0 = 512 - s.tw + 2 * s.tw * t;
        const x1 = 512 - s.hw + 2 * s.hw * t;
        return line(`M ${x0} ${s.top + 18} L ${x1} ${s.hemY - 6}`, 5, DGREEN);
      })
      .join('');
    return shaded(P(s.d), FGREEN) + pleats;
  },

  // 奶油百褶裙＋墨綠條紋
  bottom_skirt_cream: (b) => {
    const s = skirt(b);
    const pleats = [0.22, 0.38, 0.5, 0.62, 0.78]
      .map((t) => {
        const x0 = 512 - s.tw + 2 * s.tw * t;
        const x1 = 512 - s.hw + 2 * s.hw * t;
        return line(`M ${x0} ${s.top + 18} L ${x1} ${s.hemY - 6}`, 5, CREAM_DARK);
      })
      .join('');
    const stripe = line(
      `M ${512 - s.hw + 6} ${s.hemY - 16} Q 512 ${s.hemY + 4} ${512 + s.hw - 6} ${s.hemY - 16}`,
      9,
      FGREEN,
    );
    return shaded(P(s.d), CREAM) + pleats + stripe;
  },
};

for (const [id, draw] of Object.entries(BOTTOMS)) {
  for (const [base, b] of Object.entries(BODY)) {
    add('avatar', `${id}_${base}`, AW, AH, draw(b));
  }
}

// --- 鞋子（8 種，三種體型共用、含襪子、畫在共用的小腿 SHIN_L/R 上） ---
// 範圍嚴格在 regions.shoes: x∈[360,664], y∈[1290,1490]
function drawSocks({ topY, color = WHITE, stripes = [] }) {
  const socks = [SHIN_L, SHIN_R]
    .map((cx) => {
      const wTop = topY < 1340 ? 40 : 35;
      const wBot = 33;
      const d =
        `M ${cx - wTop} ${topY} Q ${cx} ${topY + 10} ${cx + wTop} ${topY} ` +
        `L ${cx + wBot} 1424 L ${cx - wBot} 1424 Z`;
      let s = sticker(P(d), color, 5);
      stripes.forEach((sc, idx) => {
        const sy = topY + 18 + idx * 14;
        const w = wTop - (wTop - wBot) * ((sy - topY) / (1424 - topY)) - 2;
        s += line(`M ${cx - w} ${sy} Q ${cx} ${sy + 8} ${cx + w} ${sy}`, 7, sc);
      });
      return s;
    })
    .join('');
  return socks;
}

/** 圓胖 3D 公仔球鞋（雙腳） */
function drawSneakers({
  upper = CREAM,
  sole = WHITE,
  accent = FGREEN,
  high = false,
  runner = false,
  slipon = false,
}) {
  const pairs = [
    [SHIN_L - 8, -1], // 左腳微微往左
    [SHIN_R + 8, 1], // 右腳微微往右
  ];
  return pairs
    .map(([cx, dir]) => {
      const topY = high ? 1378 : slipon ? 1416 : 1406;
      const rx = runner ? 64 : 60;
      const collar = high
        ? R(cx - dir * 6 - 35, topY, 70, 56, 18)
        : R(cx - dir * 6 - 34, topY, 68, 34, 14);
      const body = E(cx, 1446, rx, 28);
      // 外框合併的球鞋主體
      let out = sticker(collar + body, upper, 6);
      // 厚底鞋底
      const soleD = `M ${cx - rx + 2} 1456 Q ${cx} 1468 ${cx + rx - 2} 1456 Q ${cx + rx - 6} 1476 ${cx} 1476 Q ${cx - rx + 6} 1476 ${cx - rx + 2} 1456 Z`;
      out += sticker(P(soleD), sole, 5);
      // 側面裝飾／鞋頭／鞋帶
      if (accent && !slipon) {
        // 鞋側點綴色塊
        out += P(
          `M ${cx + dir * 4} 1434 Q ${cx + dir * 32} 1432 ${cx + dir * 46} 1452 L ${cx + dir * 10} 1454 Z`,
          `fill="${accent}"`,
        );
      }
      if (runner) {
        // 慢跑鞋流線側邊
        out += line(`M ${cx - dir * 40} 1444 Q ${cx} 1454 ${cx + dir * 44} 1442`, 8, accent);
      } else if (slipon) {
        // 懶人鞋鞋口 V 形鬆緊帶
        out +=
          line(`M ${cx - 22} 1426 Q ${cx} 1436 ${cx + 22} 1426`, 5, CREAM_DARK) +
          line(`M ${cx - 24} 1420 L ${cx - 18} 1434`, 4, CREAM_DARK) +
          line(`M ${cx + 24} 1420 L ${cx + 18} 1434`, 4, CREAM_DARK);
      } else {
        // 鞋帶
        const lacesY = high ? [1396, 1410, 1424] : [1420, 1432];
        for (const ly of lacesY) {
          out += line(
            `M ${cx - 14} ${ly} L ${cx + 14} ${ly}`,
            5,
            upper === WHITE ? '#D4CEC6' : WHITE,
          );
        }
      }
      return out;
    })
    .join('');
}

const SHOES = {
  // 奶油色低筒球鞋＋墨綠點綴＋白色長襪加兩條墨綠條紋（預設）
  shoes_classic: () =>
    drawSocks({ topY: 1306, color: WHITE, stripes: [FGREEN, FGREEN] }) +
    drawSneakers({ upper: CREAM, sole: WHITE, accent: FGREEN }),
  // 白色低筒＋短襪
  shoes_white: () =>
    drawSocks({ topY: 1372, color: WHITE }) +
    drawSneakers({ upper: WHITE, sole: '#EFEAE4', accent: null }),
  // 墨綠低筒＋奶油襪
  shoes_green: () =>
    drawSocks({ topY: 1344, color: CREAM }) +
    drawSneakers({ upper: FGREEN, sole: CREAM, accent: CREAM }),
  // 奶油色高筒
  shoes_high: () =>
    drawSocks({ topY: 1358, color: WHITE }) +
    drawSneakers({ upper: CREAM, sole: WHITE, accent: FGREEN, high: true }),
  // 墨綠高筒
  shoes_green_high: () =>
    drawSocks({ topY: 1358, color: CREAM }) +
    drawSneakers({ upper: FGREEN, sole: CREAM, accent: CREAM, high: true }),
  // 奶油色慢跑鞋、墨綠鞋底、長襪
  shoes_runner: () =>
    drawSocks({ topY: 1308, color: WHITE, stripes: [FGREEN] }) +
    drawSneakers({ upper: CREAM, sole: FGREEN, accent: FGREEN, runner: true }),
  // 奶油色懶人鞋、不穿襪
  shoes_slipon: () => drawSneakers({ upper: CREAM, sole: WHITE, accent: null, slipon: true }),
  // 深墨綠慢跑鞋＋白色條紋長襪
  shoes_dark: () =>
    drawSocks({ topY: 1306, color: WHITE, stripes: [DGREEN, DGREEN] }) +
    drawSneakers({ upper: DGREEN, sole: CREAM, accent: FGREEN, runner: true }),
};
for (const [id, draw] of Object.entries(SHOES)) add('avatar', id, AW, AH, draw());

// --- 身上配件（4 × 3，身體座標，對齊各體型 bodyGeom） ---
for (const [base, b] of Object.entries(BODY)) {
  const { sx, sxr, sy, hx, hxr, hy, ay, handR } = bodyGeom(b);
  // 手臂上的位置比例 t（0=肩、1=手腕）與角度
  const armPt = (x0, x1, t) => [x0 + (x1 - x0) * t, sy + (ay - sy) * t];
  const angL = (Math.atan2(ay - sy, hx - sx) * 180) / Math.PI - 90;
  const angR = (Math.atan2(ay - sy, hxr - sxr) * 180) / Math.PI - 90;
  const bandW = b.arm + 16;

  // 運動護腕（左手腕）
  const [wlx, wly] = armPt(sx, hx, 0.84);
  add(
    'avatar',
    `extra_wristband_${base}`,
    AW,
    AH,
    `<g transform="translate(${wlx.toFixed(1)} ${wly.toFixed(1)}) rotate(${angL.toFixed(1)})">` +
      sticker(R(-bandW / 2, -18, bandW, 36, 12), FGREEN, 5) +
      R(-bandW / 2 + 4, -5, bandW - 8, 10, 4, `fill="${CREAM}"`) +
      `</g>`,
  );

  // 運動手錶（右手腕）
  const [wrx, wry] = armPt(sxr, hxr, 0.84);
  add(
    'avatar',
    `extra_watch_${base}`,
    AW,
    AH,
    `<g transform="translate(${wrx.toFixed(1)} ${wry.toFixed(1)}) rotate(${angR.toFixed(1)})">` +
      sticker(R(-bandW / 2, -12, bandW, 24, 9), DGREEN, 5) +
      sticker(R(-20, -22, 40, 44, 12), FGREEN, 5) +
      R(-13, -15, 26, 30, 7, `fill="#2B332C"`) +
      line('M -6 0 L -1 6 L 8 -7', 4, '#9CE08A') +
      `</g>`,
  );

  // 運動毛巾（掛在脖子上，兩端垂在胸前）
  const twSpread = Math.round(b.sh * 0.44);
  const towelLoop = P(
    `M ${512 - twSpread - 28} ${J.shoulder + 2} ` +
      `Q 512 ${J.shoulder - 28} ${512 + twSpread + 28} ${J.shoulder + 2} ` +
      `L ${512 + twSpread + 36} ${J.chest + 86} L ${512 + twSpread - 12} ${J.chest + 86} ` +
      `L ${512 + twSpread - 16} ${J.shoulder + 34} ` +
      `Q 512 ${J.shoulder + 14} ${512 - twSpread + 16} ${J.shoulder + 34} ` +
      `L ${512 - twSpread + 12} ${J.chest + 74} L ${512 - twSpread - 36} ${J.chest + 74} Z`,
  );
  const towelStripes =
    line(
      `M ${512 - twSpread - 30} ${J.chest + 52} L ${512 - twSpread + 8} ${J.chest + 52}`,
      8,
      FGREEN,
    ) +
    line(
      `M ${512 + twSpread - 8} ${J.chest + 64} L ${512 + twSpread + 30} ${J.chest + 64}`,
      8,
      FGREEN,
    );
  add('avatar', `extra_towel_${base}`, AW, AH, shaded(towelLoop, CREAM) + towelStripes);

  // 水壺（握在右手，確保不超出 body region x<=844）
  const bx = Math.min(hxr + 16, 804);
  const by = hy - 14;
  add(
    'avatar',
    `extra_bottle_${base}`,
    AW,
    AH,
    `<g transform="translate(${bx.toFixed(1)} ${by.toFixed(1)}) rotate(10)">` +
      sticker(R(-26, -54, 52, 108, 16), CREAM, 5) +
      sticker(R(-21, -72, 42, 22, 8), FGREEN, 5) +
      sticker(R(-9, -86, 18, 16, 5), DGREEN, 4) +
      R(-22, -12, 44, 26, 5, `fill="${FGREEN}"`) +
      C(0, 1, 7, `fill="${CREAM}"`) +
      `</g>` +
      // 手指包住水壺側邊
      sticker(C(hxr - 2, hy + 2, Math.round(handR * 0.54)), SKIN, 5),
  );
}

// ---------------------------------------------------------------------------
// 頭部圖層（臉型、五官、氣色、頭髮、頭套、頭上配件）：原稿照大頭比例畫（頭頂 92 → 下巴 633），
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

// --- 臉型（圓臉／鵝蛋臉／方圓臉）：含耳朵、小鼻子、圓形粉色腮紅（不再有獨立 blush 圖層） ---
const FACE = {
  face_1: P(
    'M 512 136 C 660 136 764 236 764 380 C 764 468 728 536 664 590 C 618 628 560 642 512 642 C 464 642 406 628 360 590 C 296 536 260 468 260 380 C 260 236 364 136 512 136 Z',
  ),
  face_2: P(
    'M 512 132 C 654 132 758 232 758 380 C 758 468 712 542 640 596 C 588 634 548 644 512 646 C 476 644 436 634 384 596 C 312 542 266 468 266 380 C 266 232 370 132 512 132 Z',
  ),
  face_3: P(
    'M 512 138 C 668 138 770 228 770 372 C 770 470 746 546 682 596 C 630 632 568 640 512 640 C 456 640 394 632 342 596 C 278 546 254 470 254 372 C 254 228 356 138 512 138 Z',
  ),
};
const CHEEK_Y = 540;
for (const [name, shape] of Object.entries(FACE)) {
  const ears = E(268, 428, 28, 40) + E(756, 428, 28, 40);
  const rosyBlush =
    E(346, CHEEK_Y, 40, 30, `fill="${BLUSH}" opacity="0.6"`) +
    E(678, CHEEK_Y, 40, 30, `fill="${BLUSH}" opacity="0.6"`);
  addHead(
    name,
    sticker(ears + shape, SKIN) +
      shade(shape, { dx: 20, dy: 14, color: SKIN_CEL, opacity: 0.6 }) +
      E(270, 432, 12, 22, `fill="${SKIN_SHADE}"`) +
      E(754, 432, 12, 22, `fill="${SKIN_SHADE}"`) +
      rosyBlush +
      line('M 518 526 Q 515 538 507 544', 5, '#D99A80'), // 小鼻子
  );
}

// --- 膨脹臉頰：兩頰往外鼓（保持在 head region 範圍裡） ---
addHead(
  'cheeks_puff',
  sticker(E(316, 528, 86, 80) + E(708, 528, 86, 80), SKIN) +
    E(344, 528, 66, 74, `fill="${SKIN}"`) +
    E(680, 528, 66, 74, `fill="${SKIN}"`) +
    E(330, 548, 42, 24, `fill="${BLUSH}" opacity="0.6"`) +
    E(694, 548, 42, 24, `fill="${BLUSH}" opacity="0.6"`),
);

// --- 五官（3D 公仔點點眼＋簡潔表情：眼睛 y=460、EYES_X=[402, 622]、嘴巴 y=592） ---
const EYE_Y = 460;
const EYES_X = [402, 622];
const BROW = '#5A3D32';

const dotEye = (x) =>
  E(x, EYE_Y, 24, 28, `fill="${INK}"`) +
  C(x - 7, EYE_Y - 9, 8, `fill="${WHITE}"`) +
  line(`M ${x - 20} ${EYE_Y - 56} Q ${x} ${EYE_Y - 68} ${x + 20} ${EYE_Y - 56}`, 7, BROW);

const eyeDraw = {
  // 深棕點點眼＋白色高光＋小小眉毛
  eyes_dot: EYES_X.map(dotEye).join(''),
  // ＞＜
  eyes_laugh:
    line(`M 368 ${EYE_Y - 22} L 430 ${EYE_Y} L 368 ${EYE_Y + 22}`, 13) +
    line(`M 656 ${EYE_Y - 22} L 594 ${EYE_Y} L 656 ${EYE_Y + 22}`, 13),
  // 左眼點點、右眼閉成 ^
  eyes_wink:
    dotEye(EYES_X[0]) +
    line(
      `M ${EYES_X[1] - 32} ${EYE_Y + 10} Q ${EYES_X[1]} ${EYE_Y - 28} ${EYES_X[1] + 32} ${EYE_Y + 10}`,
      12,
    ) +
    line(
      `M ${EYES_X[1] - 18} ${EYE_Y - 52} Q ${EYES_X[1]} ${EYE_Y - 64} ${EYES_X[1] + 18} ${EYE_Y - 52}`,
      7,
      BROW,
    ),
  // 星星眼
  eyes_star: EYES_X.map(
    (x) =>
      sticker(P(star(x, EYE_Y, 34, 0.46)), GOLD, 5) + C(x - 6, EYE_Y - 6, 5, `fill="${WHITE}"`),
  ).join(''),
  // ^ ^
  eyes_happy: EYES_X.map((x) =>
    line(`M ${x - 34} ${EYE_Y + 12} Q ${x} ${EYE_Y - 28} ${x + 34} ${EYE_Y + 12}`, 12),
  ).join(''),
  // 眨眼用：柔和的向下弧線，不要膚色補丁
  eyes_closed: EYES_X.map((x) =>
    line(`M ${x - 32} ${EYE_Y + 2} Q ${x} ${EYE_Y + 26} ${x + 32} ${EYE_Y + 2}`, 11),
  ).join(''),
};
for (const [name, body] of Object.entries(eyeDraw)) addHead(name, body);

// 嘴巴（MY = 592）
const MY = 592;
const MOUTH_IN = '#9C4A4A';
const mouthFill = (w) =>
  `fill="${MOUTH_IN}" stroke="${INK}" stroke-width="${sw(w * LINE_K)}" stroke-linejoin="round"`;
const mouths = {
  mouth_smile: line(`M 484 ${MY - 6} Q 512 ${MY + 18} 540 ${MY - 6}`, 9),
  mouth_laugh:
    P(`M 476 ${MY - 12} Q 512 ${MY + 44} 548 ${MY - 12} Z`, mouthFill(6)) +
    E(512, MY + 10, 14, 7, `fill="${BLUSH}"`),
  mouth_o: E(512, MY + 4, 14, 18, mouthFill(6)),
  mouth_grin:
    P(`M 468 ${MY - 14} Q 512 ${MY + 50} 556 ${MY - 14} Z`, mouthFill(6)) +
    P(`M 478 ${MY - 12} L 546 ${MY - 12} Q 512 ${MY + 2} 478 ${MY - 12} Z`, `fill="${WHITE}"`) +
    E(512, MY + 14, 16, 8, `fill="${BLUSH}"`),
  mouth_smirk: line(`M 484 ${MY + 4} Q 514 ${MY + 10} 542 ${MY - 14}`, 9),
};
for (const [name, body] of Object.entries(mouths)) addHead(name, body);

// 氣色圖層（保留）
addHead(
  'overlay_tired',
  EYES_X.map(
    (x) =>
      line(
        `M ${x - 32} ${EYE_Y + 58} Q ${x} ${EYE_Y + 72} ${x + 32} ${EYE_Y + 58}`,
        7,
        '#8C7BA8',
        'opacity="0.7"',
      ) +
      line(
        `M ${x - 18} ${EYE_Y + 72} Q ${x} ${EYE_Y + 80} ${x + 18} ${EYE_Y + 72}`,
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
    P(sparkle(256, 200, 32)) +
      P(sparkle(768, 240, 26)) +
      P(sparkle(758, 590, 22)) +
      P(sparkle(266, 606, 18)),
    BUTTER,
    4,
  ) +
    E(350, CHEEK_Y - 12, 16, 8, `fill="${WHITE}" opacity="0.8"`) +
    E(674, CHEEK_Y - 12, 16, 8, `fill="${WHITE}" opacity="0.8"`),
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
 */
function fringe(points) {
  let d = '';
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const c1 = dy > 0 ? [x0 - dx * 0.05, y0 + dy * 0.55] : [x0 + dx * 0.55, y0 + dy * 0.12];
    const c2 = dy > 0 ? [x1 - dx * 0.55, y1 - dy * 0.12] : [x1 + dx * 0.05, y1 - dy * 0.5];
    d += ` C ${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${x1} ${y1}`;
  }
  return d;
}

/** 瀏海投在額頭的影子 */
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

// --- 頭髮 6 種基礎模板（1..19 對應並微調變化） ---
const HAIR_TPL = {
  // tpl1：鮑伯＋呆毛
  tpl1: {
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
  // tpl2：長直齊瀏海
  tpl2: {
    back: P(
      'M 228 400 C 220 190 360 92 512 92 C 664 92 804 190 796 400 L 812 880 C 812 920 780 936 740 926 L 284 926 C 244 936 212 920 212 880 Z',
    ),
    front: P(
      'M 244 420 C 236 200 370 100 512 100 C 654 100 788 200 780 420 L 752 420 C 748 350 736 316 716 300 Q 512 326 308 300 C 288 316 276 350 272 420 Z',
    ),
    strands: ['M 420 150 L 410 296', 'M 512 140 L 512 312', 'M 604 150 L 614 296'],
  },
  // tpl3：丸子頭
  tpl3: {
    back: E(512, 360, 282, 268) + C(512, 96, 96),
    front: P(
      'M 252 380 C 248 200 380 112 512 112 C 650 112 778 196 772 372 C 720 286 630 240 520 236 C 430 234 330 280 252 380 Z',
    ),
    strands: [
      'M 470 96 C 470 60 540 56 556 90 C 570 124 520 140 500 120',
      'M 640 160 C 690 200 720 250 736 300',
    ],
  },
  // tpl4：雙馬尾
  tpl4: {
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
  // tpl5：短髮
  tpl5: {
    back: E(512, 350, 274, 252),
    front: P(
      'M 250 360 C 248 190 376 100 512 100 C 648 100 776 190 774 360 L 732 312 L 704 360 L 660 296 L 622 350 L 572 288 L 532 344 L 486 286 L 448 346 L 400 294 L 360 352 L 318 300 L 290 360 Z',
    ),
    strands: ['M 560 130 C 540 170 520 200 500 230'],
  },
  // tpl6：捲髮
  tpl6: {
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

// 1..19 髮型：照規格表對應到 tpl1..tpl6，並對 7..19 做輕量外型變化
const HAIR = {
  1: HAIR_TPL.tpl1,
  2: HAIR_TPL.tpl2,
  3: HAIR_TPL.tpl3,
  4: HAIR_TPL.tpl4,
  5: HAIR_TPL.tpl5,
  6: HAIR_TPL.tpl6,
  // 7 層次中長髮（tpl1 拉長層次）
  7: {
    ...HAIR_TPL.tpl1,
    back: P(
      `${CROWN_L2R} C 814 510 826 620 820 710 L 784 686 L 762 732 L 732 692 L 292 692 L 262 732 L 240 686 L 204 710 C 198 620 210 510 216 392 Z`,
    ),
  },
  // 8 齊瀏海鮑伯（tpl1 齊瀏海、無呆毛）
  8: {
    ...HAIR_TPL.tpl1,
    front: HAIR_TPL.tpl2.front,
    strands: HAIR_TPL.tpl2.strands,
  },
  // 9 大波浪（tpl2 兩側波浪捲）
  9: {
    ...HAIR_TPL.tpl2,
    back:
      HAIR_TPL.tpl2.back +
      [
        [206, 540],
        [198, 690],
        [214, 830],
        [818, 540],
        [826, 690],
        [810, 830],
      ]
        .map(([x, y]) => C(x, y, 64))
        .join(''),
  },
  // 10 側邊辮子（tpl2 加上右肩側辮）
  10: {
    ...HAIR_TPL.tpl2,
    back:
      E(512, 368, 282, 266) + C(782, 580, 56) + C(798, 672, 50) + C(784, 760, 44) + C(794, 836, 36),
    extra: sticker(C(790, 868, 22), FGREEN, 5),
  },
  // 11–14 男生短髮（tpl5 變化）
  11: {
    ...HAIR_TPL.tpl5,
    front: HAIR_TPL.tpl5.front + P('M 498 106 C 482 54 522 30 554 48 C 528 56 516 78 518 106 Z'),
  },
  12: {
    ...HAIR_TPL.tpl5,
    front: P(
      'M 248 370 C 248 190 376 100 512 100 C 648 100 776 190 776 370 L 732 332 Q 624 350 546 286 Q 524 252 512 224 Q 500 252 478 286 Q 400 350 292 332 Z',
    ),
    strands: ['M 512 112 L 512 224'],
  },
  13: {
    ...HAIR_TPL.tpl5,
    front: P(
      'M 252 350 C 250 186 378 96 512 96 C 646 96 774 186 772 350 C 710 278 606 244 468 256 C 378 264 310 302 252 350 Z',
    ),
    strands: ['M 390 132 Q 460 180 540 218'],
  },
  14: {
    ...HAIR_TPL.tpl5,
    front: P(
      'M 252 340 C 254 190 380 112 512 112 C 644 112 770 190 772 340 Q 640 250 512 252 Q 384 250 252 340 Z',
    ),
    strands: ['M 440 156 L 446 218', 'M 580 156 L 574 218'],
  },
  // 15 短捲髮（tpl6 精簡短捲）
  15: {
    ...HAIR_TPL.tpl6,
    back:
      E(512, 340, 276, 246) +
      [
        [248, 340],
        [278, 224],
        [360, 146],
        [462, 108],
        [562, 108],
        [664, 146],
        [746, 224],
        [776, 340],
      ]
        .map(([x, y]) => C(x, y, 66))
        .join(''),
  },
  // 16–19 男生短髮（tpl5 變化）
  16: HAIR_TPL.tpl5,
  17: {
    ...HAIR_TPL.tpl5,
    front: P(
      'M 248 370 C 248 190 376 100 512 100 C 648 100 776 190 776 370 L 732 330 Q 618 308 512 326 Q 406 308 292 330 Z',
    ),
    strands: ['M 432 160 L 424 300', 'M 592 160 L 600 300'],
  },
  18: {
    ...HAIR_TPL.tpl5,
    front: P(
      'M 252 350 C 250 186 378 96 512 96 C 646 96 774 186 772 350 C 714 302 646 264 556 256 C 418 244 314 278 252 350 Z',
    ),
    strands: ['M 634 132 Q 564 180 484 218'],
  },
  19: {
    ...HAIR_TPL.tpl5,
    front: P(
      'M 250 364 C 248 186 376 94 512 94 C 648 94 776 186 774 364 L 742 322 L 716 374 L 672 308 L 632 368 L 580 302 L 528 362 L 478 296 L 430 364 L 382 308 L 340 370 L 306 318 L 280 366 Z',
    ),
    strands: ['M 480 132 L 466 250', 'M 556 132 L 570 250'],
  },
};

/** 光圈（天使環）：只畫在前髮範圍裡 */
const HAIR_BAND = hairBand(300, 724, 176, 250);
for (const [k, h] of Object.entries(HAIR)) {
  const clip = `hc${shadeId++}`;
  const band =
    `<defs><clipPath id="${clip}">${h.front}</clipPath></defs>` +
    `<g clip-path="url(#${clip})">${P(HAIR_BAND, `fill="${WHITE}" opacity="0.42"`)}</g>`;
  addHead(`hair_back_${k}_fill`, `<g fill="${WHITE}">${h.back}</g>`);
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

// --- 水果頭套（12 種，頭部座標，畫在前髮上面，開口露出眼睛、嘴巴、下巴與瀏海） ---
// 頭套外殼（圓橢圓）＋臉部開口（超橢圓，用 fill-rule="evenodd" 挖空）；全部在 regions.hood 裡、頂端 ≥ 8
function ovalPath(cx, cy, rx, ry, k = 0.5523) {
  const ox = rx * k;
  const oy = ry * k;
  return (
    `M ${cx} ${cy - ry} ` +
    `C ${cx + ox} ${cy - ry} ${cx + rx} ${cy - oy} ${cx + rx} ${cy} ` +
    `C ${cx + rx} ${cy + oy} ${cx + ox} ${cy + ry} ${cx} ${cy + ry} ` +
    `C ${cx - ox} ${cy + ry} ${cx - rx} ${cy + oy} ${cx - rx} ${cy} ` +
    `C ${cx - rx} ${cy - oy} ${cx - ox} ${cy - ry} ${cx} ${cy - ry} Z`
  );
}

// 臉部開口：緊貼下巴 (642–646)，露出雙眼 (y=460)、嘴巴 (592)、下巴與 y≈250 以下、x≈290–734 的瀏海
const HOOD_OPEN = ovalPath(512, 446, 238, 202, 0.64);
const HOOD_RIM = ovalPath(512, 446, 254, 218, 0.64);
const HOOD_OUTER = ovalPath(512, 404, 348, 322, 0.56);

/** 頭套基底：evenodd 挖出透明臉洞＋殼內遮罩細節＋內緣圈＋外框線 */
function fruitHood({ outer = HOOD_OUTER, fill, rim, innerDeco = '', rimDeco = '', topDeco = '' }) {
  const maskId = `hm${uid++}`;
  const rimMaskId = `hr${uid++}`;
  const swOut = sw(OUT * OUTLINE_K);
  const ringPath = `${outer} ${HOOD_OPEN}`;
  return (
    `<defs>` +
    `<mask id="${maskId}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1224" height="1000">` +
    `<path d="${outer}" fill="#fff"/><path d="${HOOD_OPEN}" fill="#000"/></mask>` +
    `<mask id="${rimMaskId}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1224" height="1000">` +
    `<path d="${HOOD_RIM}" fill="#fff"/><path d="${HOOD_OPEN}" fill="#000"/></mask>` +
    `</defs>` +
    // 水果殼底色（evenodd 透明挖空）
    `<path d="${ringPath}" fill="${fill}" fill-rule="evenodd"/>` +
    // 殼上花紋與背光陰影（只留在殼內，不進臉洞）
    `<g mask="url(#${maskId})">` +
    innerDeco +
    `<path d="${outer}" fill="${INK}" opacity="0.12" transform="translate(26 18)"/>` +
    `<path d="${outer}" fill="${fill}" transform="translate(-14 -12)" opacity="0.25"/>` +
    E(314, 210, 48, 24, `fill="${WHITE}" opacity="0.35" transform="rotate(-28 314 210)"`) +
    `</g>` +
    // 內緣（3D 厚度圈）
    `<g mask="url(#${rimMaskId})">` +
    `<path d="${HOOD_RIM}" fill="${rim}"/>` +
    rimDeco +
    `</g>` +
    // 外框線＋內洞框線
    `<path d="${outer}" fill="none" stroke="${INK}" stroke-width="${swOut}" stroke-linejoin="round"/>` +
    `<path d="${HOOD_OPEN}" fill="none" stroke="${INK}" stroke-width="${sw(OUT * 0.85 * OUTLINE_K)}" stroke-linejoin="round"/>` +
    topDeco
  );
}

const hoodLeaf = (cx, cy, ang = -24, fill = '#63A844') =>
  `<g transform="translate(${cx} ${cy}) rotate(${ang})">` +
  sticker(P('M 0 0 C 26 -38 82 -44 106 -16 C 82 20 26 24 0 0 Z'), fill, 5) +
  line('M 14 -2 Q 52 -10 88 -12', 4, '#3F7A29') +
  `</g>`;

const hoodStem = (d, color = '#7C5438', w = 18) => line(d, w + 10, INK) + line(d, w, color);

// 葡萄串外框（由一圈圓粒組成，全部留在 regions.hood 裡）
const GRAPE_BERRIES = [
  [512, 128, 70],
  [398, 146, 68],
  [626, 146, 68],
  [294, 214, 66],
  [730, 214, 66],
  [228, 318, 64],
  [796, 318, 64],
  [222, 434, 64],
  [802, 434, 64],
  [254, 546, 64],
  [770, 546, 64],
  [336, 638, 64],
  [688, 638, 64],
  [448, 682, 60],
  [576, 682, 60],
];

const HOODS = {
  // 蘋果：紅、梗、葉
  hood_apple: () =>
    fruitHood({
      fill: '#E45244',
      rim: '#F69A8C',
      topDeco: hoodStem('M 512 96 Q 506 40 526 14') + hoodLeaf(516, 74, -22),
    }),

  // 草莓：紅、黃籽、綠葉冠
  hood_strawberry: () => {
    const seeds = [
      [256, 290],
      [226, 412],
      [254, 534],
      [340, 650],
      [768, 290],
      [798, 412],
      [770, 534],
      [684, 650],
      [350, 194],
      [674, 194],
      [512, 168],
      [512, 700],
    ]
      .map(([x, y]) => E(x, y, 7, 11, `fill="#FFE066"`))
      .join('');
    const calyx =
      sticker(
        P(
          'M 512 52 L 552 84 L 622 66 L 574 114 L 614 148 L 538 124 L 512 152 L 486 124 L 410 148 L 450 114 L 402 66 L 472 84 Z',
        ),
        '#5EA443',
        5,
      ) + hoodStem('M 512 80 L 512 22', '#4B8834', 16);
    return fruitHood({ fill: '#E84D47', rim: '#F7928A', innerDeco: seeds, topDeco: calyx });
  },

  // 鳳梨：黃、菱格紋、尖刺葉冠
  hood_pineapple: () => {
    const grid = [];
    for (let x = 120; x <= 900; x += 66) {
      grid.push(line(`M ${x} 80 L ${x + 260} 740`, 5, '#D49824', 'opacity="0.55"'));
      grid.push(line(`M ${x} 80 L ${x - 260} 740`, 5, '#D49824', 'opacity="0.55"'));
    }
    const crown = sticker(
      P(
        'M 442 104 L 404 34 L 468 74 L 472 -2 L 512 66 L 552 -2 L 556 74 L 620 34 L 582 104 Q 512 118 442 104 Z',
      ),
      '#5EA443',
      5,
    );
    return fruitHood({ fill: '#F4C43E', rim: '#FCE49A', innerDeco: grid.join(''), topDeco: crown });
  },

  // 水蜜桃：粉紅、凹線、葉
  hood_peach: () =>
    fruitHood({
      fill: '#F5B2A6',
      rim: '#FDE0DA',
      innerDeco: line('M 512 86 Q 532 146 512 204', 7, '#DF8B7D'),
      topDeco: hoodStem('M 512 92 L 512 42', '#7C5438', 14) + hoodLeaf(514, 72, -18),
    }),

  // 橘子：橘、葉、一片切片
  hood_orange: () => {
    const slice =
      `<g transform="translate(742 200) rotate(28)">` +
      sticker(P('M -46 0 A 46 46 0 0 1 46 0 Z'), '#FFAC38', 4) +
      P('M -36 -2 A 36 36 0 0 1 36 -2 Z', `fill="#FFF3D2"`) +
      P('M -30 -4 A 30 30 0 0 1 30 -4 Z', `fill="#F5922E"`) +
      line('M 0 -2 L 0 -30', 3, '#FFF3D2') +
      line('M 0 -2 L -20 -22', 3, '#FFF3D2') +
      line('M 0 -2 L 20 -22', 3, '#FFF3D2') +
      `</g>`;
    return fruitHood({
      fill: '#F4912D',
      rim: '#FBC682',
      topDeco: hoodStem('M 512 92 L 512 46', '#6D4B33', 14) + hoodLeaf(514, 72, -16) + slice,
    });
  },

  // 葡萄：紫色顆粒、梗
  hood_grape: () => {
    const maskId = `gm${uid++}`;
    const rimMaskId = `gr${uid++}`;
    const berries = GRAPE_BERRIES.map(([x, y, r]) => C(x, y, r)).join('');
    const highlights = GRAPE_BERRIES.map(([x, y, r]) =>
      C(x - r * 0.28, y - r * 0.28, r * 0.2, `fill="${WHITE}" opacity="0.28"`),
    ).join('');
    return (
      `<defs>` +
      `<mask id="${maskId}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1224" height="1000">` +
      `<rect x="-100" y="-100" width="1224" height="1000" fill="#fff"/>` +
      `<path d="${HOOD_OPEN}" fill="#000"/></mask>` +
      `<mask id="${rimMaskId}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1224" height="1000">` +
      `<path d="${HOOD_RIM}" fill="#fff"/><path d="${HOOD_OPEN}" fill="#000"/></mask>` +
      `</defs>` +
      `<g mask="url(#${maskId})">` +
      sticker(berries + P(HOOD_OUTER), '#8A51B3', 6) +
      highlights +
      `</g>` +
      `<g mask="url(#${rimMaskId})"><path d="${HOOD_RIM}" fill="#BC91DA"/></g>` +
      `<path d="${HOOD_OPEN}" fill="none" stroke="${INK}" stroke-width="${sw(OUT * 0.85 * OUTLINE_K)}" stroke-linejoin="round"/>` +
      hoodStem('M 512 82 Q 506 34 528 12') +
      hoodLeaf(516, 62, -18)
    );
  },

  // 西瓜：綠、深色條紋、紅色內緣
  hood_watermelon: () => {
    const stripes = [240, 344, 456, 568, 680, 784]
      .map((x) =>
        line(
          `M ${x} 80 Q ${x - 24} 280 ${x + 12} 440 Q ${x - 16} 600 ${x} 744`,
          22,
          '#2D5E24',
          'opacity="0.8"',
        ),
      )
      .join('');
    const rindOuter = ovalPath(512, 446, 264, 228, 0.64);
    const tendril = hoodStem(
      'M 512 86 C 508 38 544 10 564 30 C 578 46 552 64 544 48',
      '#4D8B37',
      12,
    );
    return fruitHood({
      fill: '#5CA546',
      rim: '#E85A5A',
      innerDeco:
        stripes + `<path d="${rindOuter}" fill="#DDF0C2" stroke="${INK}" stroke-width="5"/>`,
      topDeco: tendril,
    });
  },

  // 檸檬：黃、尖端、葉
  hood_lemon: () => {
    const lemonOuter =
      'M 512 82 C 690 82 832 192 852 376 C 864 404 872 410 852 436 C 832 616 690 726 512 726 ' +
      'C 334 726 192 616 172 436 C 152 410 160 404 172 376 C 192 192 334 82 512 82 Z';
    return fruitHood({
      outer: lemonOuter,
      fill: '#F7D849',
      rim: '#FFF1A6',
      topDeco: hoodStem('M 512 88 L 512 42', '#5D8E38', 14) + hoodLeaf(514, 68, -16),
    });
  },

  // 火龍果：粉紅、綠色鱗片尖
  hood_dragonfruit: () => {
    const scales = [
      [240, 186, -46],
      [784, 186, 46],
      [172, 336, -78],
      [852, 336, 78],
      [184, 504, -108],
      [840, 504, 108],
      [412, 92, -18],
      [612, 92, 18],
      [512, 74, 0],
    ]
      .map(
        ([x, y, ang]) =>
          `<g transform="translate(${x} ${y}) rotate(${ang})">` +
          sticker(P('M -28 24 Q 0 -54 28 24 Z'), '#70B64B', 4) +
          `</g>`,
      )
      .join('');
    const seeds = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]
      .map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const sx = 512 + Math.cos(rad) * 246;
        const sy = 446 + Math.sin(rad) * 210;
        return C(sx.toFixed(1), sy.toFixed(1), 4, `fill="${INK}"`);
      })
      .join('');
    return (
      scales +
      fruitHood({
        fill: '#E55288',
        rim: '#F9EAF0',
        rimDeco: seeds,
      })
    );
  },

  // 藍莓：藍紫、星形花萼
  hood_blueberry: () => {
    const calyx = sticker(
      P('M 454 92 L 468 38 L 494 70 L 512 26 L 530 70 L 556 38 L 570 92 Q 512 110 454 92 Z'),
      '#3F4F92',
      5,
    );
    return fruitHood({ fill: '#5568B2', rim: '#92A2DC', topDeco: calyx });
  },

  // 奇異果：棕色毛殼、綠色內緣加黑籽
  hood_kiwi: () => {
    const fuzz = [
      [240, 270],
      [212, 410],
      [260, 560],
      [784, 270],
      [812, 410],
      [764, 560],
      [370, 156],
      [654, 156],
    ]
      .map(([x, y]) => line(`M ${x} ${y} L ${x + 12} ${y - 8}`, 4, '#6E5334'))
      .join('');
    const seeds = [15, 45, 75, 105, 135, 165, 195, 225, 255, 285, 315, 345]
      .map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const sx = 512 + Math.cos(rad) * 246;
        const sy = 446 + Math.sin(rad) * 210;
        return C(sx.toFixed(1), sy.toFixed(1), 4.5, `fill="${INK}"`);
      })
      .join('');
    return fruitHood({ fill: '#9A7950', rim: '#87B948', innerDeco: fuzz, rimDeco: seeds });
  },

  // 櫻桃：紅、梗、葉
  hood_cherry: () =>
    fruitHood({
      fill: '#DE3D43',
      rim: '#F48A8D',
      topDeco:
        hoodStem('M 512 94 Q 516 32 544 4', '#5A8536', 14) +
        hoodStem('M 544 4 Q 574 22 590 54', '#5A8536', 11) +
        hoodLeaf(542, 34, -8),
    }),
};
for (const [id, draw] of Object.entries(HOODS)) addHead(id, draw());

// --- 頭部／臉部配件（各一張，頭部座標） ---
// 眼鏡（臉上，在 face & head region 裡）
addHead(
  'extra_glasses',
  line(`M 326 ${EYE_Y - 4} L 352 ${EYE_Y - 2}`, 8) +
    line(`M 672 ${EYE_Y - 2} L 698 ${EYE_Y - 4}`, 8) +
    line(`M 454 ${EYE_Y - 4} Q 512 ${EYE_Y - 14} 570 ${EYE_Y - 4}`, 8) +
    C(
      EYES_X[0],
      EYE_Y,
      50,
      `fill="${WHITE}" fill-opacity="0.22" stroke="${INK}" stroke-width="${sw(8 * LINE_K)}"`,
    ) +
    C(
      EYES_X[1],
      EYE_Y,
      50,
      `fill="${WHITE}" fill-opacity="0.22" stroke="${INK}" stroke-width="${sw(8 * LINE_K)}"`,
    ) +
    line(`M ${EYES_X[0] - 26} ${EYE_Y - 18} L ${EYES_X[0] - 10} ${EYE_Y - 30}`, 5, WHITE) +
    line(`M ${EYES_X[1] - 26} ${EYE_Y - 18} L ${EYES_X[1] - 10} ${EYE_Y - 30}`, 5, WHITE),
);

// 頭戴式耳機（頭上，在 hood region 裡）
addHead(
  'extra_headphones',
  line('M 222 380 C 216 116 340 48 512 48 C 684 48 808 116 802 380', 40, INK) +
    line('M 222 380 C 216 116 340 48 512 48 C 684 48 808 116 802 380', 24, CREAM) +
    sticker(E(210, 418, 42, 74) + E(814, 418, 42, 74), FGREEN, 6) +
    E(234, 418, 18, 56, `fill="${DGREEN}"`) +
    E(790, 418, 18, 56, `fill="${DGREEN}"`),
);

// 運動頭帶（頭上，在 hood region 裡）
addHead(
  'extra_headband',
  sticker(P('M 234 252 Q 512 186 790 252 L 784 306 Q 512 242 240 306 Z'), CREAM, 6) +
    line('M 244 278 Q 512 214 780 278', 16, FGREEN),
);

// 棒球帽（頭上，在 hood region 裡）
addHead(
  'extra_cap',
  sticker(
    P('M 238 242 C 242 114 358 46 512 46 C 666 46 782 114 786 242 Q 512 206 238 242 Z'),
    FGREEN,
    6,
  ) +
    sticker(P('M 228 240 Q 512 178 796 240 Q 672 284 512 272 Q 352 284 228 240 Z'), DGREEN, 6) +
    sticker(C(512, 46, 16), CREAM, 4) +
    line('M 512 58 L 512 214', 5, DGREEN),
);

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
    ? `<circle cx="384" cy="410" r="335" fill="none" stroke="${MINT}" stroke-width="22" opacity="0.8"/>` +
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
// 檢查 catalog 完整性與各圖層不透明範圍（regions）
// ---------------------------------------------------------------------------
const avatarNames = new Set(assets.filter((a) => a.dir === 'avatar').map((a) => a.name));
const expectedAvatar = [
  ...CATALOG.builds.map((b) => `body_${b}`),
  ...CATALOG.tops.flatMap((t) => CATALOG.builds.map((b) => `${t}_${b}`)),
  ...CATALOG.bottoms.flatMap((bt) => CATALOG.builds.map((b) => `${bt}_${b}`)),
  ...CATALOG.shoes,
  ...CATALOG.faces,
  'cheeks_puff',
  ...CATALOG.eyes,
  ...CATALOG.mouths,
  'overlay_tired',
  'overlay_pimples',
  'overlay_glow',
  ...CATALOG.hair.flatMap((h) => {
    const n = h.replace(/^hair_/, '');
    return [
      `hair_back_${n}_fill`,
      `hair_back_${n}_line`,
      `hair_front_${n}_fill`,
      `hair_front_${n}_line`,
    ];
  }),
  ...CATALOG.hoods,
  ...Object.entries(CATALOG.extras).flatMap(([id, slot]) =>
    slot === 'body' ? CATALOG.builds.map((b) => `${id}_${b}`) : [id],
  ),
];
const missing = expectedAvatar.filter((n) => !avatarNames.has(n));
if (missing.length) {
  throw new Error(`avatarCatalog.json 缺漏圖層（${missing.length}）：${missing.join(', ')}`);
}

/** 計算渲染後 RGBA 的不透明邊界（alpha >= thr） */
function opaqueBounds(rendered, thr = 16) {
  const { width: w, height: h, pixels: d } = rendered;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (d[(row + x) * 4 + 3] < thr) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

/** 這個角色圖層必須落在哪個 catalog.regions 裡 */
function regionRule(name) {
  const reg = CATALOG.regions;
  if (name.startsWith('top_')) return { key: 'top', box: reg.top };
  if (name.startsWith('bottom_')) return { key: 'bottom', box: reg.bottom };
  if (name.startsWith('shoes_')) return { key: 'shoes', box: reg.shoes };
  if (name.startsWith('hood_')) return { key: 'hood', box: reg.hood, minY: 8 };
  if (
    name.startsWith('face_') ||
    name.startsWith('eyes_') ||
    name.startsWith('mouth_') ||
    name === 'cheeks_puff' ||
    name.startsWith('overlay_')
  ) {
    return { key: 'head', box: reg.head };
  }
  if (name.startsWith('extra_')) {
    const baseId = name.replace(/_(normal|chubby|round)$/, '');
    const slot = CATALOG.extras[baseId];
    if (slot === 'face') return { key: 'head', box: reg.head };
    if (slot === 'head') return { key: 'hood', box: reg.hood, minY: 8 };
    if (slot === 'body') return { key: 'body', box: reg.body };
  }
  if (name.startsWith('body_')) return { key: 'body', box: reg.body };
  if (name.startsWith('hair_')) return { key: 'canvas', box: { x: 0, y: 8, w: AW, h: AH - 8 } };
  return null;
}

// ---------------------------------------------------------------------------
// 輸出
// ---------------------------------------------------------------------------
const regionErrors = [];
const render = (a) => {
  const rendered = new Resvg(svg(a.w, a.h, a.body), { fitTo: { mode: 'original' } }).render();
  if (a.dir === 'avatar') {
    const rule = regionRule(a.name);
    if (rule) {
      const b = opaqueBounds(rendered);
      if (!b) {
        regionErrors.push(`${a.name}: 全透明`);
      } else {
        const { box, key, minY } = rule;
        const maxX = box.x + box.w;
        const maxY = box.y + box.h;
        const floorY = minY != null ? Math.max(box.y, minY) : box.y;
        if (b.x0 < box.x || b.y0 < floorY || b.x1 > maxX || b.y1 > maxY) {
          regionErrors.push(
            `${a.name}: bbox [${b.x0},${b.y0}..${b.x1},${b.y1}] 超出 ${key} [${box.x},${floorY}..${maxX},${maxY}]`,
          );
        }
      }
    }
  }
  return rendered.asPng();
};

const renderedPngs = new Map();
for (const a of assets) renderedPngs.set(`${a.dir}/${a.name}`, render(a));
if (regionErrors.length) {
  throw new Error(
    `圖層超出 catalog regions（${regionErrors.length}）：\n${regionErrors.join('\n')}`,
  );
}

if (REF_OUT) {
  for (const a of assets) {
    fs.mkdirSync(path.join(REF_OUT, a.dir), { recursive: true });
    fs.writeFileSync(
      path.join(REF_OUT, a.dir, `${a.name}.png`),
      renderedPngs.get(`${a.dir}/${a.name}`),
    );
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
  const png = renderedPngs.get(`${a.dir}/${a.name}`);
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
  for (const n of names) {
    const req = `require('../../../assets/${dir}/${n}.png') as number,`;
    // 跟 prettier 一樣：超過 100 字就把 require 換到下一行（重跑產生器後 lint 才不會報錯）
    if (`  ${n}: ${req}`.length > 100) lines.push(`  ${n}:`, `    ${req}`);
    else lines.push(`  ${n}: ${req}`);
  }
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
