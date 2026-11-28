// AI 重畫素材用的影像小工具：pngjs（解碼／編碼）＋ resvg（縮放、裁切、疊圖、上色）。
// 不需要原生套件；所有運算都在 RGBA Buffer 上做。
import { Resvg } from '@resvg/resvg-js';
import { Buffer } from 'node:buffer';
import { PNG } from 'pngjs';

/** @typedef {{ w: number, h: number, data: Buffer }} Img  RGBA，每像素 4 bytes */
/** @typedef {{ x: number, y: number, w: number, h: number }} Box */

export function decode(buf) {
  const png = PNG.sync.read(buf);
  return { w: png.width, h: png.height, data: png.data };
}

export function encode(img) {
  const png = new PNG({ width: img.w, height: img.h });
  img.data.copy(png.data);
  return PNG.sync.write(png, { colorType: 6 });
}

export function blank(w, h) {
  return { w, h, data: Buffer.alloc(w * h * 4) };
}

export function hexToRgb(hex) {
  const v = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
}

function sniffMime(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF') return 'image/webp';
  return 'image/png';
}

export const dataUri = (buf) => `data:${sniffMime(buf)};base64,${buf.toString('base64')}`;

/** 模型輸出的原始尺寸（PNG 讀 IHDR、JPEG 讀 SOF；其他格式回 null，只用來記錄） */
export function sizeOf(buf) {
  const mime = sniffMime(buf);
  if (mime === 'image/png') return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (mime === 'image/jpeg') {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
      }
      i += 2 + len;
    }
  }
  return null;
}

export const mimeOf = sniffMime;

/**
 * 用 SVG 疊圖 → PNG。
 * layers: [{ buf, x, y, w, h, tint, opacity, crop: Box, srcW, srcH }]
 *  - tint：把不透明像素換成單色（等同 App 的 tintColor）
 *  - crop：只取來源圖的這一塊（來源原始尺寸 srcW×srcH），拉伸到 (x,y,w,h)
 */
export function compose(W, H, layers, { background } = {}) {
  let defs = '';
  let body = background ? `<rect width="${W}" height="${H}" fill="${background}"/>` : '';
  layers.forEach((l, i) => {
    const x = l.x ?? 0;
    const y = l.y ?? 0;
    const w = l.w ?? W;
    const h = l.h ?? H;
    let filter = '';
    if (l.tint) {
      const [r, g, b] = hexToRgb(l.tint).map((v) => (v / 255).toFixed(4));
      defs +=
        `<filter id="t${i}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">` +
        `<feColorMatrix type="matrix" values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 1 0"/></filter>`;
      filter = ` filter="url(#t${i})"`;
    }
    const op = l.opacity != null ? ` opacity="${l.opacity}"` : '';
    if (l.crop) {
      const c = l.crop;
      body +=
        `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${c.x} ${c.y} ${c.w} ${c.h}" preserveAspectRatio="none"${op}>` +
        `<image href="${dataUri(l.buf)}" width="${l.srcW}" height="${l.srcH}" preserveAspectRatio="none"${filter}/></svg>`;
    } else {
      body += `<image href="${dataUri(l.buf)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"${filter}${op}/>`;
    }
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}</defs>${body}</svg>`;
  return new Resvg(svg, { fitTo: { mode: 'original' } }).render().asPng();
}

/** SVG 文字標籤（樣張對照表用） */
export function svgToPng(svg) {
  return new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: true } })
    .render()
    .asPng();
}

/** 不透明像素（alpha ≥ thr）的外框；全透明 → null */
export function bbox(img, thr = 128) {
  let x0 = img.w;
  let y0 = img.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < img.h; y++) {
    const row = y * img.w;
    for (let x = 0; x < img.w; x++) {
      if (img.data[(row + x) * 4 + 3] < thr) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** 去背用的螢幕色：挑離這個圖層所有顏色最遠的那個 */
export const KEYS = { green: [0, 255, 0], magenta: [255, 0, 255] };
export const KEY_HEX = { green: '#00FF00', magenta: '#FF00FF' };

const cheb = (d, i, k) =>
  Math.max(Math.abs(d[i] - k[0]), Math.abs(d[i + 1] - k[1]), Math.abs(d[i + 2] - k[2]));

export function pickKey(img) {
  let best = 'green';
  let bestScore = -1;
  for (const [name, k] of Object.entries(KEYS)) {
    const ds = [];
    for (let i = 0; i < img.data.length; i += 4 * 5) {
      if (img.data[i + 3] >= 250) ds.push(cheb(img.data, i, k));
    }
    ds.sort((a, b) => a - b);
    const score = ds.length ? ds[Math.floor(ds.length * 0.02)] : 255;
    if (score > bestScore) {
      best = name;
      bestScore = score;
    }
  }
  return best;
}

/** 邊框像素大多已經透明 → 模型直接給了透明背景，不用去背 */
export function hasTransparentBorder(img) {
  let clear = 0;
  let n = 0;
  const check = (x, y) => {
    n++;
    if (img.data[(y * img.w + x) * 4 + 3] < 16) clear++;
  };
  for (let x = 0; x < img.w; x += 4) {
    check(x, 0);
    check(x, img.h - 1);
  }
  for (let y = 0; y < img.h; y += 4) {
    check(0, y);
    check(img.w - 1, y);
  }
  return clear / n > 0.8;
}

const clamp8 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/**
 * 螢幕色去背：跟螢幕色的距離（Chebyshev，0–1）在 lo–hi 之間線性轉成透明度，
 * 半透明邊緣把螢幕色「扣回去」還原原色，再壓掉溢色（綠邊／紫邊）。
 */
export function chromaKey(img, keyName, { lo = 0.22, hi = 0.55 } = {}) {
  const k = KEYS[keyName];
  const out = blank(img.w, img.h);
  const d = img.data;
  const o = out.data;
  for (let i = 0; i < d.length; i += 4) {
    const dist = cheb(d, i, k) / 255;
    const a = Math.min(1, Math.max(0, (dist - lo) / (hi - lo)));
    const alpha = a * (d[i + 3] / 255);
    if (alpha < 0.02) continue;
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];
    if (a < 1) {
      r = (r - (1 - a) * k[0]) / a;
      g = (g - (1 - a) * k[1]) / a;
      b = (b - (1 - a) * k[2]) / a;
    }
    if (keyName === 'green') {
      g = Math.min(g, Math.max(r, b));
    } else {
      const m = Math.min(r, b);
      if (m > g) {
        r -= m - g;
        b -= m - g;
      }
    }
    o[i] = clamp8(r);
    o[i + 1] = clamp8(g);
    o[i + 2] = clamp8(b);
    o[i + 3] = clamp8(alpha * 255);
  }
  return out;
}

/** 二值遮罩（0/1）往外膨脹 r 像素（可分離的方形膨脹） */
function dilateBits(mask, w, h, r) {
  const row = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let last = -1e9;
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) last = x;
      if (x - last <= r) row[y * w + x] = 1;
    }
    last = 1e9;
    for (let x = w - 1; x >= 0; x--) {
      if (mask[y * w + x]) last = x;
      if (last - x <= r) row[y * w + x] = 1;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let last = -1e9;
    for (let y = 0; y < h; y++) {
      if (row[y * w + x]) last = y;
      if (y - last <= r) out[y * w + x] = 1;
    }
    last = 1e9;
    for (let y = h - 1; y >= 0; y--) {
      if (row[y * w + x]) last = y;
      if (last - y <= r) out[y * w + x] = 1;
    }
  }
  return out;
}

/**
 * 螢幕色去背（改良版，保護畫的內部顏色＋邊緣重估）：
 *  1. 先找出「確定是背景」的像素，往內擴 band px 形成邊緣帶；畫裡面的像素直接保留原色（綠葉、綠條紋不會變灰）。
 *  2. 邊緣帶用螢幕色去背（透明度、扣色、壓溢色）。
 *  3. 邊緣帶中半透明／非純背景的像素，視為「最近畫內像素 F」與背景色 K 的混合，投影重算透明度並把顏色換回 F
 *     （殘差 ≤ tol 才換），去掉顆粒狀暗點與白邊，不傷外框線。
 *  4. 畫裡面還偏螢幕色的細縫（例：兩腿貼在一起，正中間 1～3 px 的縫被陰影壓暗、沒被當成背景）
 *     → 用半徑 seam 內不偏螢幕色的不透明像素平均色補起來；附近找不到就清成透明。
 */
export function keyOut(
  img,
  keyName,
  bgColor = null,
  { lo = 0.22, hi = 0.55, band = 3, reach = 6, tol = 60, seam = 2 } = {},
) {
  const k = KEYS[keyName];
  const K = bgColor ?? k;
  const { w, h, data: d } = img;
  const N = w * h;
  const bg = new Uint8Array(N);
  const bgThr = lo + 0.02 * (hi - lo);
  for (let p = 0; p < N; p++) {
    const i = p * 4;
    if (d[i + 3] < 16 || cheb(d, i, k) / 255 < bgThr) bg[p] = 1;
  }
  const near = dilateBits(bg, w, h, band);
  const out = blank(w, h);
  const o = out.data;

  // 第一步：保護內部，只對邊緣帶做去背與壓溢色
  for (let p = 0; p < N; p++) {
    const i = p * 4;
    if (!near[p]) {
      o[i] = d[i];
      o[i + 1] = d[i + 1];
      o[i + 2] = d[i + 2];
      o[i + 3] = d[i + 3];
      continue;
    }
    const dist = cheb(d, i, k) / 255;
    const a = Math.min(1, Math.max(0, (dist - lo) / (hi - lo)));
    const alpha = a * (d[i + 3] / 255);
    if (alpha < 0.02) continue;
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];
    if (a < 1) {
      r = (r - (1 - a) * k[0]) / a;
      g = (g - (1 - a) * k[1]) / a;
      b = (b - (1 - a) * k[2]) / a;
    }
    if (keyName === 'green') {
      g = Math.min(g, Math.max(r, b));
    } else {
      const m = Math.min(r, b);
      if (m > g) {
        r -= m - g;
        b -= m - g;
      }
    }
    o[i] = clamp8(r);
    o[i + 1] = clamp8(g);
    o[i + 2] = clamp8(b);
    o[i + 3] = clamp8(alpha * 255);
  }

  // 第二步：邊緣重估（把殘留的背景混合像素還原成最近的畫內顏色）
  for (let p = 0; p < N; p++) {
    const i = p * 4;
    if (!near[p] || bg[p] || o[i + 3] === 0) continue;
    const x = p % w;
    const y = (p - x) / w;
    let best = -1;
    let bd = 1e9;
    for (let dy = -reach; dy <= reach; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= h) continue;
      for (let dx = -reach; dx <= reach; dx++) {
        const xx = x + dx;
        if (xx < 0 || xx >= w) continue;
        const q = yy * w + xx;
        if (near[q] || d[q * 4 + 3] < 250) continue;
        const dd = dx * dx + dy * dy;
        if (dd < bd) {
          bd = dd;
          best = q;
        }
      }
    }
    if (best < 0) continue;
    const f0 = d[best * 4];
    const f1 = d[best * 4 + 1];
    const f2 = d[best * 4 + 2];
    const fk0 = f0 - K[0];
    const fk1 = f1 - K[1];
    const fk2 = f2 - K[2];
    const den = fk0 * fk0 + fk1 * fk1 + fk2 * fk2;
    if (den < 900) continue;
    const ck0 = d[i] - K[0];
    const ck1 = d[i + 1] - K[1];
    const ck2 = d[i + 2] - K[2];
    const a = Math.min(1, Math.max(0, (ck0 * fk0 + ck1 * fk1 + ck2 * fk2) / den));
    const res = Math.max(
      Math.abs(d[i] - (K[0] + a * fk0)),
      Math.abs(d[i + 1] - (K[1] + a * fk1)),
      Math.abs(d[i + 2] - (K[2] + a * fk2)),
    );
    if (res > tol) continue;
    o[i] = f0;
    o[i + 1] = f1;
    o[i + 2] = f2;
    o[i + 3] = clamp8(a * 255 * (d[i + 3] / 255));
  }

  // 第三步：畫裡面殘留的螢幕色細縫 → 用旁邊的顏色補（先全部算好再寫回，結果跟掃描順序無關）
  const keyish = (j) => isKeyish(o, j, keyName);
  const fills = [];
  for (let p = 0; p < N; p++) {
    const i = p * 4;
    if (o[i + 3] < 16 || !keyish(i)) continue;
    const x = p % w;
    const y = (p - x) / w;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let n = 0;
    for (let dy = -seam; dy <= seam; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= h) continue;
      for (let dx = -seam; dx <= seam; dx++) {
        const xx = x + dx;
        if (xx < 0 || xx >= w) continue;
        const j = (yy * w + xx) * 4;
        if (o[j + 3] < 250 || keyish(j)) continue;
        sr += o[j];
        sg += o[j + 1];
        sb += o[j + 2];
        n++;
      }
    }
    fills.push(i, n ? sr / n : -1, sg / (n || 1), sb / (n || 1));
  }
  for (let f = 0; f < fills.length; f += 4) {
    const i = fills[f];
    if (fills[f + 1] < 0) {
      o[i] = o[i + 1] = o[i + 2] = o[i + 3] = 0;
      continue;
    }
    o[i] = clamp8(fills[f + 1]);
    o[i + 1] = clamp8(fills[f + 2]);
    o[i + 2] = clamp8(fills[f + 3]);
  }
  return out;
}

/**
 * 細縫去螢幕色（下裝、身體：兩腿貼在一起那條縫，混到被陰影壓暗的底色，比 keyOut 第三步的門檻淡）。
 * 只看「細縫」：比左右（或上下）2～maxW px 外的兩側都偏螢幕色 margin 以上的像素（布料本身的亮暗漸層不算）。
 * 兩側平均當布料色 F，用最小平方拆成 c ≈ αF + βK；螢幕色成分夠多（β·255 ≥ minKey）而且拆得準（殘差 ≤ fit）
 * → 扣掉 βK：陰影深淺保留，只拿掉混進來的底色。
 * 亮部反光也會被誤判（綠布＋洋紅≈白、皮膚粉紅陰影≈膚色＋洋紅），所以只在 zone（兩腿之間）裡清，
 * 而且只給下裝／綠底的身體用。回傳改了幾個像素。
 */
export function cleanSeams(
  img,
  keyName,
  { zone = null, maxW = 5, margin = 20, minKey = 8, fit = 25 } = {},
) {
  const { w, h, data: d } = img;
  const K = KEYS[keyName];
  const kk = K[0] * K[0] + K[1] * K[1] + K[2] * K[2];
  const N = w * h;
  const kv = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    const i = p * 4;
    kv[p] =
      keyName === 'green'
        ? d[i + 1] - Math.max(d[i], d[i + 2])
        : Math.min(d[i], d[i + 2]) - d[i + 1];
  }
  const solid = (q) => d[q * 4 + 3] >= 250;
  /** p 夾在 q1、q2 中間、而且比兩邊都偏螢幕色 → 回傳兩邊（布料）的平均色 */
  const sides = (p, q1, q2) => {
    if (!solid(q1) || !solid(q2)) return null;
    if (kv[p] - kv[q1] < margin || kv[p] - kv[q2] < margin) return null;
    return [0, 1, 2].map((c) => (d[q1 * 4 + c] + d[q2 * 4 + c]) / 2);
  };
  const edits = [];
  const zx0 = Math.max(0, zone?.x0 ?? 0);
  const zx1 = Math.min(w - 1, zone?.x1 ?? w - 1);
  const zy0 = Math.max(0, zone?.y0 ?? 0);
  const zy1 = Math.min(h - 1, zone?.y1 ?? h - 1);
  for (let p = 0; p < N; p++) {
    const i = p * 4;
    if (d[i + 3] < 128) continue;
    const x = p % w;
    const y = (p - x) / w;
    if (x < zx0 || x > zx1 || y < zy0 || y > zy1) continue;
    let F = null;
    for (let s = 2; s <= maxW && !F; s++) {
      if (x - s >= 0 && x + s < w) F = sides(p, p - s, p + s);
      if (!F && y - s >= 0 && y + s < h) F = sides(p, p - s * w, p + s * w);
    }
    if (!F) continue;
    const [f0, f1, f2] = F;
    const c0 = d[i];
    const c1 = d[i + 1];
    const c2 = d[i + 2];
    const ff = f0 * f0 + f1 * f1 + f2 * f2;
    const fk = f0 * K[0] + f1 * K[1] + f2 * K[2];
    const det = ff * kk - fk * fk;
    if (det < 1) continue;
    const fc = f0 * c0 + f1 * c1 + f2 * c2;
    const kc = K[0] * c0 + K[1] * c1 + K[2] * c2;
    const a = (fc * kk - fk * kc) / det;
    const b = (ff * kc - fk * fc) / det;
    if (a <= 0 || b * 255 < minKey) continue;
    const res = Math.max(
      Math.abs(a * f0 + b * K[0] - c0),
      Math.abs(a * f1 + b * K[1] - c1),
      Math.abs(a * f2 + b * K[2] - c2),
    );
    if (res > fit) continue;
    edits.push(i, c0 - b * K[0], c1 - b * K[1], c2 - b * K[2]);
  }
  for (let e = 0; e < edits.length; e += 4) {
    const i = edits[e];
    d[i] = clamp8(edits[e + 1]);
    d[i + 1] = clamp8(edits[e + 2]);
    d[i + 2] = clamp8(edits[e + 3]);
  }
  return edits.length / 4;
}

/** 明顯偏螢幕色（畫裡不該有的顏色）：綠底看 G 比 R、B 高很多；洋紅底看 R、B 比 G 高很多 */
export function isKeyish(data, i, keyName) {
  const r = data[i];
  const g = data[i + 1];
  const b = data[i + 2];
  return keyName === 'green' ? g - Math.max(r, b) > 50 : Math.min(r, b) - g > 60;
}

/**
 * 從點點眼圖層取出眉毛：最上面那一塊、跟眼睛之間隔著空白列。
 * 沒有明確的空白分隔，或最上面那塊太高（可能根本沒畫眉毛、拿到的是眼睛）→ null。
 */
export function browsOf(img, { thr = 16, minGap = 3, maxFrac = 0.4 } = {}) {
  const { w, h, data } = img;
  const rows = new Uint8Array(h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] >= thr) {
        rows[y] = 1;
        break;
      }
    }
  }
  const top = rows.indexOf(1);
  if (top < 0) return null;
  const bottom = rows.lastIndexOf(1);
  let y = top;
  while (y <= bottom && rows[y]) y++;
  const browEnd = y;
  while (y <= bottom && !rows[y]) y++;
  const gap = y - browEnd;
  if (y > bottom || gap < minGap) return null;
  if (browEnd - top > maxFrac * (bottom - top + 1)) return null;
  const out = blank(w, h);
  out.data.set(data.subarray(0, (browEnd + Math.floor(gap / 2)) * w * 4));
  return out;
}

/** top 疊在 base 上（同尺寸、一般 alpha 合成），回傳新圖 */
export function over(base, top) {
  const out = blank(base.w, base.h);
  const a = base.data;
  const b = top.data;
  const o = out.data;
  for (let i = 0; i < o.length; i += 4) {
    const ta = b[i + 3] / 255;
    const ba = (a[i + 3] / 255) * (1 - ta);
    const oa = ta + ba;
    if (oa <= 0) continue;
    for (let c = 0; c < 3; c++) o[i + c] = clamp8((b[i + c] * ta + a[i + c] * ba) / oa);
    o[i + 3] = clamp8(oa * 255);
  }
  return out;
}

/** 去掉雜點：面積太小的連通塊（8 連通）清掉；全透明像素的顏色歸零（PNG 壓得比較小） */
export function removeSpecks(img, { minArea = 48, minFrac = 0.002 } = {}) {
  const { w, h, data } = img;
  const label = new Int32Array(w * h).fill(-1);
  const stack = new Int32Array(w * h);
  const sizes = [];
  for (let p = 0; p < w * h; p++) {
    if (label[p] !== -1 || data[p * 4 + 3] < 16) continue;
    const id = sizes.length;
    let n = 0;
    let sp = 0;
    stack[sp++] = p;
    label[p] = id;
    while (sp) {
      const q = stack[--sp];
      n++;
      const qx = q % w;
      const qy = (q - qx) / w;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = qy + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = qx + dx;
          if ((dx === 0 && dy === 0) || nx < 0 || nx >= w) continue;
          const r = ny * w + nx;
          if (label[r] !== -1 || data[r * 4 + 3] < 16) continue;
          label[r] = id;
          stack[sp++] = r;
        }
      }
    }
    sizes.push(n);
  }
  let largest = 0;
  for (const s of sizes) if (s > largest) largest = s;
  const thr = Math.max(minArea, largest * minFrac);
  let removed = 0;
  for (let p = 0; p < w * h; p++) {
    const id = label[p];
    if (id === -1 || sizes[id] < thr) {
      if (id !== -1) removed++;
      data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = data[p * 4 + 3] = 0;
    }
  }
  return { img, removed };
}

const expand = (b, p) => ({ x: b.x - p, y: b.y - p, w: b.w + 2 * p, h: b.h + 2 * p });

/**
 * 對位：把 src（srcW×srcH）裡 srcBox 的內容，逐軸縮放放到 W×H 畫布的 dstBox。
 * 兩邊各多留幾像素，半透明的反鋸齒邊才不會被切掉。
 */
export function placeBox(buf, srcW, srcH, srcBox, W, H, dstBox, pad = 4) {
  const sx = dstBox.w / srcBox.w;
  const sy = dstBox.h / srcBox.h;
  const s = expand(srcBox, pad);
  const d = { x: dstBox.x - pad * sx, y: dstBox.y - pad * sy, w: s.w * sx, h: s.h * sy };
  return compose(W, H, [{ buf, srcW, srcH, crop: s, ...d }]);
}

/** 工作圖（srcW×srcH，畫的是畫布上 view 這一塊）裡的 box → 畫布座標（保留原本的大小比例） */
export function mapBox(box, srcW, srcH, view) {
  const sx = view.w / srcW;
  const sy = view.h / srcH;
  return { x: view.x + box.x * sx, y: view.y + box.y * sy, w: box.w * sx, h: box.h * sy };
}

/** 兩張同尺寸圖的不透明區域 IoU（對位品質） */
export function iou(a, b, thr = 128) {
  let inter = 0;
  let uni = 0;
  for (let i = 3; i < a.data.length; i += 4) {
    const x = a.data[i] >= thr;
    const y = b.data[i] >= thr;
    if (x && y) inter++;
    if (x || y) uni++;
  }
  return uni ? inter / uni : 1;
}

const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

function percentile(hist, total, q) {
  let acc = 0;
  for (let v = 0; v < hist.length; v++) {
    acc += hist[v];
    if (acc >= total * q) return v;
  }
  return hist.length - 1;
}

/**
 * 頭髮拆兩層（App 用 tintColor 上色 _fill，再疊 _line）：
 *  - fill：純白剪影（保留透明度）
 *  - line：比主色暗的地方 → 墨色、按暗的程度給透明度（線稿、陰影）；
 *          比主色亮的地方 → 白色（高光）。換任何髮色都保留明暗。
 */
export function splitHair(img, ink = [58, 46, 43]) {
  const { w, h, data } = img;
  const fill = blank(w, h);
  const line = blank(w, h);
  const hist = new Uint32Array(256);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 230) continue;
    hist[Math.round(lum(data, i))]++;
    n++;
  }
  const base = n ? percentile(hist, n, 0.5) : 190; // 主色亮度
  const dark = n ? Math.min(base - 30, percentile(hist, n, 0.02)) : 50; // 線稿亮度
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (!a) continue;
    fill.data[i] = fill.data[i + 1] = fill.data[i + 2] = 255;
    fill.data[i + 3] = a;
    const L = lum(data, i);
    if (L < base - 4) {
      const t = Math.min(1, (base - L) / Math.max(1, base - dark));
      line.data[i] = ink[0];
      line.data[i + 1] = ink[1];
      line.data[i + 2] = ink[2];
      line.data[i + 3] = clamp8(a * t);
    } else if (L > base + 4) {
      const t = Math.min(1, (L - base) / Math.max(1, 255 - base));
      line.data[i] = line.data[i + 1] = line.data[i + 2] = 255;
      line.data[i + 3] = clamp8(a * t * 0.85);
    }
  }
  return { fill, line, base, dark };
}

/** 參考圖裡「是 refColor 的位置」上，生成圖的中位數顏色（量膚色用） */
export function sampleColorAt(img, ref, refColor, tol = 10) {
  const ch = [[], [], []];
  for (let i = 0; i < img.data.length; i += 4 * 3) {
    if (ref.data[i + 3] < 250 || img.data[i + 3] < 240) continue;
    if (cheb(ref.data, i, refColor) > tol) continue;
    ch[0].push(img.data[i]);
    ch[1].push(img.data[i + 1]);
    ch[2].push(img.data[i + 2]);
  }
  if (ch[0].length < 200) return null;
  return ch.map((c) => c.sort((a, b) => a - b)[c.length >> 1]);
}

/**
 * 膚色統一：把圖中接近 own 的顏色整體平移到 target（距離越遠平移越少）。
 * 臉、脖子、手腳分開生成，顏色會有一點差，這一步讓它們接得起來。
 */
export function shiftColor(img, own, target, radius = 0.2) {
  const delta = [target[0] - own[0], target[1] - own[1], target[2] - own[2]];
  if (Math.max(...delta.map(Math.abs)) < 3) return img;
  const r = radius * 255;
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const dist = cheb(d, i, own);
    if (dist >= r) continue;
    const wgt = 1 - dist / r;
    d[i] = clamp8(d[i] + delta[0] * wgt);
    d[i + 1] = clamp8(d[i + 1] + delta[1] * wgt);
    d[i + 2] = clamp8(d[i + 2] + delta[2] * wgt);
  }
  return img;
}

/** 加一點雜訊（--dry 假模型用，測試去背夠不夠穩） */
export function addNoise(img, amount, seed = 1) {
  let s = seed;
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    for (let c = 0; c < 3; c++)
      img.data[i + c] = clamp8(img.data[i + c] + (rand() * 2 - 1) * amount);
  }
  return img;
}

/** 兩個顏色的距離（Chebyshev，0–255） */
export const colorDistance = (a, b) =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

/**
 * 這個底色是哪個螢幕色（綠／洋紅）；都不像 → null（白底之類的一般底色）。
 * 模型常自己換螢幕色（例：衣服是綠的就改用洋紅底），收回時要照實際用的那個去背。
 */
export function keyNear(rgb, tol = 90) {
  if (!rgb) return null;
  return Object.keys(KEYS).find((k) => colorDistance(rgb, KEYS[k]) <= tol) ?? null;
}

/** 背景色：邊框（不透明）像素的中位數；邊框幾乎都透明 → null */
export function borderColor(img) {
  const ch = [[], [], []];
  const take = (x, y) => {
    const i = (y * img.w + x) * 4;
    if (img.data[i + 3] < 200) return;
    for (let c = 0; c < 3; c++) ch[c].push(img.data[i + c]);
  };
  for (let x = 0; x < img.w; x += 3) {
    take(x, 0);
    take(x, img.h - 1);
  }
  for (let y = 0; y < img.h; y += 3) {
    take(0, y);
    take(img.w - 1, y);
  }
  if (ch[0].length < 10) return null;
  return ch.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
}

/**
 * 一般底色去背（外部模型沒照指示用螢幕色，例如白底）：從畫面四邊往內「淹水」，
 * 跟底色接近、而且跟邊框連在一起的才變透明——角色裡面的白色（眼白、白上衣）不會被挖掉。
 * 緊貼背景的那一圈依「像底色的程度」給半透明，邊緣比較柔。
 */
export function floodKey(img, bg, tol = 20) {
  const { w, h, data } = img;
  const out = { w, h, data: Buffer.from(data) };
  const isBg = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let sp = 0;
  const push = (p) => {
    if (isBg[p]) return;
    const i = p * 4;
    if (data[i + 3] >= 16 && cheb(data, i, bg) > tol) return;
    isBg[p] = 1;
    stack[sp++] = p;
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (sp) {
    const p = stack[--sp];
    const x = p % w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (p >= w) push(p - w);
    if (p + w < w * h) push(p + w);
  }
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (isBg[p]) {
      out.data[i] = out.data[i + 1] = out.data[i + 2] = out.data[i + 3] = 0;
      continue;
    }
    const x = p % w;
    const edge =
      (x > 0 && isBg[p - 1]) ||
      (x < w - 1 && isBg[p + 1]) ||
      (p >= w && isBg[p - w]) ||
      (p + w < w * h && isBg[p + w]);
    if (!edge) continue;
    const t = (cheb(data, i, bg) - tol) / (tol * 2);
    if (t < 1) out.data[i + 3] = clamp8(Math.max(0, t) * data[i + 3]);
  }
  return out;
}

/** 不透明區域（alpha ≥ thr）往外擴 radius 像素的遮罩（可分離的方形膨脹） */
function dilateMask(img, radius, thr = 64) {
  const { w, h, data } = img;
  const row = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let last = -Infinity;
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] >= thr) last = x;
      if (x - last <= radius) row[y * w + x] = 1;
    }
    last = Infinity;
    for (let x = w - 1; x >= 0; x--) {
      if (data[(y * w + x) * 4 + 3] >= thr) last = x;
      if (last - x <= radius) row[y * w + x] = 1;
    }
  }
  const mask = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let last = -Infinity;
    for (let y = 0; y < h; y++) {
      if (row[y * w + x]) last = y;
      if (y - last <= radius) mask[y * w + x] = 1;
    }
    last = Infinity;
    for (let y = h - 1; y >= 0; y--) {
      if (row[y * w + x]) last = y;
      if (last - y <= radius) mask[y * w + x] = 1;
    }
  }
  return mask;
}

/**
 * 白底（淹水）去背的補強：被線條圍起來的「底色洞」（手臂和身體之間、髮箍弧線裡）淹不到，
 * 對位後用參考剪影判斷——底色像素落在參考剪影（往外擴 radius）以外的才清掉；眼白這種在剪影裡的保留。
 */
export function clearBackgroundOutside(img, ref, bg, tol = 20, radius = 14) {
  const mask = dilateMask(ref, radius);
  let cleared = 0;
  for (let p = 0; p < img.w * img.h; p++) {
    const i = p * 4;
    if (!img.data[i + 3] || mask[p] || cheb(img.data, i, bg) > tol * 2) continue;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = img.data[i + 3] = 0;
    cleared++;
  }
  return cleared;
}
