// 用 AI（Gemini 或 OpenAI）重畫角色與素材，維持「可換頭髮、臉型、衣服」的分層紙娃娃（docs/04 §7.4）。
//
// 流程：占位圖當構圖參考 → 模型照選定畫風重畫 → 螢幕色去背 → 對位回 1024×1536 畫布
//       → 頭髮拆 _fill／_line（App 才能換髮色）→ 膚色統一 → 預覽表 → apply 才覆蓋 assets/
//
//   npm run art -- probe                    試打一次（列出可用模型＋畫一張小圖，約 1 張圖的費用）
//   npm run art -- style                    畫 3 張畫風樣張 → art-work/style/sheet.png 給人類挑
//   npm run art -- layers --style A         依選定畫風重畫全部圖層（已畫過的會重用，不重複花錢）
//   npm run art -- layers --style A --only "hair_front_3" --force   只重畫某幾張
//   npm run art -- preview --style A        重新產生預覽表
//   npm run art -- apply --style A          把結果複製進 assets/（同名覆蓋占位圖）
//
// 沒有 API 金鑰：交給外部 AI（ChatGPT／Gemini／Codex／Gemini CLI）自己畫（docs/06）
//   npm run art -- export --stage style     產生畫風樣張的工作包 art-work/handoff/style/（JOBS.md＋jobs.json）
//   npm run art -- import --stage style     收回 outputs/ 的樣張 → art-work/style/sheet.png
//   npm run art -- export --style A         產生圖層工作包 art-work/handoff/A/（構圖參考、提示詞、順序）
//                                           JOBS.md 只列還沒畫的；--redo "<regex>" 把已畫的也列進去重畫
//                                           （舊檔先備份到 outputs/_replaced/）；jobs.json 列全部（todo 標記）
//   npm run art -- import --style A         收回 outputs/ → 去背（螢幕色或一般底色）、對位、拆頭髮 → 預覽
//
// 其他選項：--provider gemini|openai、--model <id>、--api generate|interactions（Gemini）、
//           --size 1K|2K（Gemini）、--quality low|medium|high（OpenAI）、--concurrency 2、
//           --group avatar,sprite,platform,apple,moves、--dry（假模型：不連網、不花錢，驗證流程）
//
// 金鑰：環境變數或 %USERPROFILE%\.dorm-run\{gemini,openai}-key.txt（不要放進專案、不要貼在對話裡）。
// 所有中間檔都在 art-work/（已 gitignore）。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import {
  AVATAR_CATALOG,
  DEFAULT_GROUPS,
  GROUPS,
  PREVIEW_AVATARS,
  SAMPLE_AVATAR,
  STYLES,
  blankLayers,
  buildJobs,
  layerTask,
  styleRefsFor,
  styleTask,
} from './catalog.mjs';
import * as im from './image.mjs';
import { ASPECTS, generate, pickModel, pickProvider, probe } from './providers.mjs';

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
const DRY = Boolean(args.dry);
const ART = path.resolve('art-work');
const REFS = path.join(ART, 'refs');
const WORK = DRY ? path.join(ART, 'dry') : ART;
const SKIN = im.hexToRgb('#FFE1C8'); // 占位圖的膚色（用來在參考圖裡找出皮膚區域）
const HAIR_GUIDE = '#BDBDBD';
/** 對位外框的透明度門檻：低一點，半透明的細線兩邊才會一致算進去 */
const ALIGN_ALPHA = 64;

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      out._.push(a);
      continue;
    }
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      out[a.slice(2)] = next;
      i++;
    } else out[a.slice(2)] = true;
  }
  return out;
}

function die(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}

const readJson = (file, fallback) =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
};
const writePng = (file, buf) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
};

// ---------------------------------------------------------------------------
// 構圖參考（占位圖）
// ---------------------------------------------------------------------------
function ensureRefs() {
  const index = path.join(REFS, 'index.json');
  const gen = path.resolve('scripts/gen-placeholders.mjs');
  const stale = !fs.existsSync(index) || fs.statSync(gen).mtimeMs > fs.statSync(index).mtimeMs;
  if (stale) {
    const r = spawnSync(process.execPath, [gen, '--out', REFS], { stdio: 'inherit' });
    if (r.status !== 0) die('產生構圖參考失敗');
  }
  return readJson(index, []);
}

const INDEX = cmd && cmd !== 'help' ? ensureRefs() : [];
const DIR_OF = new Map(INDEX.map((a) => [a.name, a.dir]));
const refCache = new Map();

function refBuf(name) {
  if (!refCache.has(name)) {
    const dir = DIR_OF.get(name);
    const file = dir && path.join(REFS, dir, `${name}.png`);
    refCache.set(name, file && fs.existsSync(file) ? fs.readFileSync(file) : null);
  }
  return refCache.get(name);
}

/** 生成結果優先，沒有就用占位圖 */
function sourceFor(outDir) {
  return (name) => {
    const dir = DIR_OF.get(name);
    const file = outDir && dir && path.join(outDir, dir, `${name}.png`);
    if (file && fs.existsSync(file)) return fs.readFileSync(file);
    return refBuf(name);
  };
}

/** 疊出一個完整角色（v2 順序同 src/components/avatar/Avatar.tsx） */
function avatarPng(cfg, get, background) {
  const base = cfg.base ?? 'normal';
  const hair = cfg.hair.replace('hair_', '');
  const expr =
    AVATAR_CATALOG.expressions[cfg.expression] ??
    AVATAR_CATALOG.expressions[AVATAR_CATALOG.default.expression];
  const extraSlot = cfg.extra ? AVATAR_CATALOG.extras[cfg.extra] : null;
  const layers = [];
  const push = (name, tint) => {
    if (!name) return;
    const buf = get(name);
    if (buf) layers.push({ buf, tint });
  };
  // 戴頭套時藏起後髮
  if (!cfg.hood) {
    push(`hair_back_${hair}_fill`, cfg.hairColor);
    push(`hair_back_${hair}_line`);
  }
  push(`body_${base}`);
  push(cfg.shoes);
  push(`${cfg.bottom}_${base}`);
  push(`${cfg.top}_${base}`);
  if (extraSlot === 'body' && cfg.extra) push(`${cfg.extra}_${base}`);
  push(cfg.face);
  if (cfg.puff) push('cheeks_puff');
  push(expr.eyes);
  push(expr.mouth);
  if (extraSlot === 'face' && cfg.extra) push(cfg.extra);
  push(`hair_front_${hair}_fill`, cfg.hairColor);
  push(`hair_front_${hair}_line`);
  if (cfg.hood) push(cfg.hood);
  if (extraSlot === 'head' && cfg.extra && !cfg.hood) push(cfg.extra);
  return im.compose(1024, 1536, layers, { background });
}

/** 對照表：圖片排成格子，底下加標籤 */
function sheet(cells, { cols, cellW, cellH, labels = [], background = '#FFF8F0' }) {
  const rows = Math.ceil(cells.length / cols);
  const labelH = labels.length ? 56 : 0;
  const W = cols * cellW;
  const H = rows * (cellH + labelH);
  let body = `<rect width="${W}" height="${H}" fill="${background}"/>`;
  cells.forEach((buf, i) => {
    const x = (i % cols) * cellW;
    const y = Math.floor(i / cols) * (cellH + labelH);
    body += `<image href="${im.dataUri(buf)}" x="${x}" y="${y}" width="${cellW}" height="${cellH}"/>`;
    if (labels[i]) {
      body += `<text x="${x + cellW / 2}" y="${y + cellH + 38}" font-size="30" text-anchor="middle" fill="#3A2E2B" font-family="Microsoft JhengHei, PingFang TC, Noto Sans CJK TC, sans-serif">${labels[i]}</text>`;
    }
  });
  return im.svgToPng(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`,
  );
}

// ---------------------------------------------------------------------------
// 框架：模型只吃固定長寬比 → 把畫布置中放進最接近的長寬比，畫完再裁回來
// ---------------------------------------------------------------------------
function frameFor(w, h, provider) {
  const r = w / h;
  let best = ASPECTS[provider][0];
  let bestD = Infinity;
  for (const a of ASPECTS[provider]) {
    const [aw, ah] = a.split(':').map(Number);
    const d = Math.abs(Math.log(aw / ah / r));
    if (d < bestD) {
      best = a;
      bestD = d;
    }
  }
  const [aw, ah] = best.split(':').map(Number);
  const ar = aw / ah;
  const fw = ar >= r ? Math.round(h * ar) : w;
  const fh = ar >= r ? h : Math.round(w / ar);
  return { aspect: best, w: fw, h: fh, ox: Math.round((fw - w) / 2), oy: Math.round((fh - h) / 2) };
}

function jobPieces(job) {
  return job.kind === 'hair'
    ? [{ buf: refBuf(`${job.name}_fill`), tint: HAIR_GUIDE }, { buf: refBuf(`${job.name}_line`) }]
    : [{ buf: refBuf(job.name) }];
}

/** 頭部圖層（臉、五官、膨脹臉頰、頭髮、頭套、頭／臉配件）：只佔畫布上方一塊，放大畫才有細節 */
const isHeadName = (name) =>
  /^(face_|eyes_|mouth_|cheeks_puff|hair_|hood_)/.test(name) ||
  (name.startsWith('extra_') && !/_(normal|chubby|round)$/.test(name));
const isHeadJob = (job) => job.group === 'avatar' && isHeadName(job.name);
let headZoomBox = null;

/**
 * 頭部圖層構圖參考要放大的範圍：所有頭部圖層的外框聯集＋留邊，補成畫布的長寬比（2:3）。
 * 全部頭部圖層用同一個放大倍率（線條粗細才一致）；收回時照外框自動縮回原位。
 */
function headZoom() {
  if (headZoomBox) return headZoomBox;
  const W = 1024;
  const H = 1536;
  let [x0, y0, x1, y1] = [W, H, 0, 0];
  for (const a of INDEX) {
    if (a.dir !== 'avatar' || !isHeadName(a.name)) continue;
    const buf = refBuf(a.name);
    const b = buf && im.bbox(im.decode(buf), 16);
    if (!b) continue;
    [x0, y0] = [Math.min(x0, b.x), Math.min(y0, b.y)];
    [x1, y1] = [Math.max(x1, b.x + b.w), Math.max(y1, b.y + b.h)];
  }
  const pad = 24;
  let w = Math.min(W, x1 - x0 + pad * 2);
  let h = Math.min(H, y1 - y0 + pad * 2);
  if (w / h > W / H) h = (w * H) / W;
  else w = (h * W) / H;
  const x = Math.min(Math.max(0, (x0 + x1) / 2 - w / 2), W - w);
  const y = Math.min(Math.max(0, (y0 + y1) / 2 - h / 2), H - h);
  headZoomBox = { x, y, w, h };
  return headZoomBox;
}

/** 送給模型的構圖參考：螢幕色底、長邊至少 1024；頭部圖層放大畫（AI 才畫得出眼睛、髮絲的細節） */
function guideFor(job, keyName, frame) {
  const s = Math.max(1, 1024 / Math.max(frame.w, frame.h));
  const zoom = isHeadJob(job) ? headZoom() : null;
  const pieces = jobPieces(job).map((p) => ({
    ...p,
    ...(zoom && { srcW: job.w, srcH: job.h, crop: zoom }),
    x: frame.ox * s,
    y: frame.oy * s,
    w: job.w * s,
    h: job.h * s,
  }));
  return im.compose(Math.round(frame.w * s), Math.round(frame.h * s), pieces, {
    background: im.KEY_HEX[keyName],
  });
}

/** 參考剪影：跟模型輸出走同一套去背（頭髮的半透明高光、細線兩邊才算得一樣） */
function refFor(job, keyName) {
  const refImg = im.chromaKey(
    im.decode(im.compose(job.w, job.h, jobPieces(job), { background: im.KEY_HEX[keyName] })),
    keyName,
  );
  im.removeSpecks(refImg);
  return { refImg, refBox: im.bbox(refImg, ALIGN_ALPHA) };
}

/** 等比例放進 W×H（置中、留白） */
function fitContain(buf, W, H, background) {
  const size = im.sizeOf(buf);
  const ar = size ? size.w / size.h : W / H;
  let w = W;
  let h = W / ar;
  if (h > H) {
    h = H;
    w = H * ar;
  }
  return im.compose(W, H, [{ buf, x: (W - w) / 2, y: (H - h) / 2, w, h }], { background });
}

// ---------------------------------------------------------------------------
// 後製：正規化 → 去背 → 去雜點 → 對位 → 膚色 → 頭髮拆層
// native：外部 AI 畫的圖（不知道長寬比、東西畫在哪、背景是不是螢幕色）→ 照原比例處理、自動判斷背景
// 對位：五官（keepSize）保留 AI 畫的大小和位置；其他圖層照占位圖的外框對齊（要貼合身體、互相疊得起來）
// ---------------------------------------------------------------------------
/** 五官中心離占位圖超過這麼多（畫布 px；頭寬約 385 px 的 5%）就要重畫 */
const MAX_SHIFT = 20;

function processRaw(job, raw, { keyName, frame, refImg, refBox, skinTarget, native = false }) {
  let workW = job.w;
  let workH = job.h;
  let canvas;
  if (native) {
    // 外部 AI 原圖解析度處理：長邊上限 2048、不低於工作尺寸（避免先縮再放變糊）
    const size = im.sizeOf(raw);
    const minLong = Math.max(job.w, job.h);
    const rawLong = size ? Math.max(size.w, size.h) : minLong;
    const targetLong = Math.min(2048, Math.max(minLong, rawLong));
    const ar = size ? size.w / size.h : job.w / job.h;
    workW = Math.round(ar >= 1 ? targetLong : targetLong * ar);
    workH = Math.round(ar >= 1 ? targetLong / ar : targetLong);
    canvas = im.compose(workW, workH, [{ buf: raw }]);
  } else {
    canvas = im.compose(job.w, job.h, [
      {
        buf: raw,
        srcW: frame.w,
        srcH: frame.h,
        crop: { x: frame.ox, y: frame.oy, w: job.w, h: job.h },
      },
    ]);
  }
  let img = im.decode(canvas);
  let background = 'transparent';
  let floodBg = null;
  let seamKey = null;
  if (!im.hasTransparentBorder(img)) {
    const bg = im.borderColor(img);
    // 邊框是哪個螢幕色就用哪個去背：模型常自己換（衣服是綠的就改用洋紅底）。
    // 淹水只從邊框往內，被手腳圍住的底色淹不到，所以只留給白底這種一般底色。
    const used = native ? (bg ? im.keyNear(bg) : keyName) : (im.keyNear(bg) ?? keyName);
    if (used) {
      img = im.keyOut(img, used, bg);
      seamKey = used;
      background = used === keyName ? used : `${used}（工作包指定 ${keyName}）`;
    } else {
      floodBg = bg;
      img = im.floodKey(img, bg);
      background = `flood rgb(${bg.join(',')})`;
    }
  }
  const { removed } = im.removeSpecks(img);
  const got = im.bbox(img, ALIGN_ALPHA);
  if (!got) throw new Error('去背後什麼都沒有（模型可能沒用螢幕色背景）');
  // 五官照構圖參考的取景（頭部放大的那一塊）直接縮回畫布：點點眼、小嘴巴這種跟占位圖大小不同的畫風
  // 才不會被撐成占位圖的外框。圖的長寬比跟構圖參考不同（不知道 AI 怎麼縮放的）→ 退回外框對位。
  const sameFrame = Math.abs(Math.log(workW / workH / (job.w / job.h))) < 0.02;
  const keep = Boolean(job.keepSize) && sameFrame;
  const view = isHeadJob(job) ? headZoom() : { x: 0, y: 0, w: job.w, h: job.h };
  const dst = keep ? im.mapBox(got, workW, workH, view) : refBox;
  const aligned = im.decode(im.placeBox(im.encode(img), workW, workH, got, job.w, job.h, dst));
  // 白底淹不到的「底色洞」：對位後用參考剪影清掉
  if (floodBg) im.clearBackgroundOutside(aligned, refImg, floodBg);
  // 兩腿之間的細縫（下裝、身體）：對位後在畫布座標的固定範圍裡清
  if (job.seams && seamKey) im.cleanSeams(aligned, seamKey, { zone: job.seams });
  const score = im.iou(aligned, refImg);
  const center = (b) => [b.x + b.w / 2, b.y + b.h / 2];
  const [dx, dy] = center(dst).map((v, i) => v - center(refBox)[i]);
  const shift = keep ? Math.hypot(dx, dy) : null;
  const distortion = keep ? 0 : Math.abs(Math.log(refBox.w / got.w / (refBox.h / got.h)));
  if (job.harmonize && skinTarget) {
    const own = im.sampleColorAt(aligned, refImg, SKIN);
    if (own) im.shiftColor(aligned, own, skinTarget);
  }
  const files = {};
  if (job.kind === 'hair') {
    const split = im.splitHair(aligned);
    files[`${job.name}_fill`] = split.fill;
    files[`${job.name}_line`] = split.line;
  } else {
    files[job.name] = aligned;
  }
  return { files, score, keep, shift, distortion, removed, background };
}

/** 收圖後的補強：閉眼借點點眼的眉毛（眨眼時眉毛才不會閃掉）；來源圖還沒收回就跳過 */
function finishFiles(job, files, out) {
  if (!job.browsFrom) return files;
  const src = path.join(out, job.dir, `${job.browsFrom}.png`);
  if (!fs.existsSync(src)) return files;
  const brows = im.browsOf(im.decode(fs.readFileSync(src)));
  if (!brows) return files;
  return { ...files, [job.name]: im.over(files[job.name], brows) };
}

/** 收回結果要不要重畫；API 生成用嚴格一點的門檻 */
function flagsFor(job, r, { iou, iouRefine, distortion }) {
  const flags = [];
  if (job.keepSize && !r.keep) flags.push('長寬比跟構圖參考不同（五官被撐成占位圖大小）');
  if (r.keep) {
    if (r.shift > MAX_SHIFT) flags.push(`位置偏了 ${Math.round(r.shift)} px`);
  } else if (r.score < (job.refine ? iouRefine : iou)) {
    flags.push('對位差（多畫了東西或形狀差太多）');
  }
  if (r.distortion > distortion) flags.push('比例跑掉');
  return flags;
}

/** 對位品質：五官看中心偏移，其他看跟占位圖的重疊（IoU） */
const measure = (r) => (r.keep ? `偏移 ${r.shift.toFixed(1)} px` : `IoU ${r.score.toFixed(3)}`);

/** 這個畫風用不到的占位圖層換成透明圖（例：繪本風的臉自帶腮紅 → blush），預覽和套用才一致 */
function writeBlanks(style, out) {
  for (const name of blankLayers(style)) {
    const a = INDEX.find((x) => x.name === name);
    if (a) writePng(path.join(out, a.dir, `${name}.png`), im.encode(im.blank(a.w, a.h)));
  }
}

async function runPool(items, n, fn) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
}

function appendLog(entry) {
  fs.mkdirSync(WORK, { recursive: true });
  fs.appendFileSync(path.join(WORK, 'log.jsonl'), JSON.stringify(entry) + '\n');
}

/** 畫風參考圖（單張樣張或多張拆件表）：回傳 [{ name, src, note, buf }] */
function styleReferences(style) {
  const custom = styleRefsFor(style);
  if (custom) {
    return custom.map((r) => {
      const src = path.resolve(r.src);
      if (fs.existsSync(src)) return { ...r, src, buf: fs.readFileSync(src) };
      if (DRY) return { ...r, src, buf: avatarPng(SAMPLE_AVATAR, refBuf, '#FFFFFF') };
      return die(`找不到畫風參考圖 ${rel(src)}`);
    });
  }
  const file = path.join(WORK, 'style', `${style}.png`);
  const note = 'STYLE REFERENCE: a finished character drawn in the target art style.';
  if (fs.existsSync(file))
    return [{ name: 'style.png', src: file, note, buf: fs.readFileSync(file) }];
  if (DRY)
    return [
      { name: 'style.png', src: file, note, buf: avatarPng(SAMPLE_AVATAR, refBuf, '#FFFFFF') },
    ];
  return die(`找不到畫風樣張 ${path.relative(process.cwd(), file)}：先跑 npm run art -- style`);
}

function selectJobs(style) {
  const groups = args.group ? String(args.group).split(',') : DEFAULT_GROUPS;
  for (const g of groups)
    if (!GROUPS.includes(g)) die(`不認得的 --group ${g}（${GROUPS.join('／')}）`);
  const only = args.only ? new RegExp(String(args.only)) : null;
  return buildJobs(INDEX, style).filter(
    (j) => groups.includes(j.group) && (!only || only.test(j.name)),
  );
}

/** 去背用的螢幕色：畫風可以指定（例：綠色衣服要用洋紅底），不然挑離占位圖所有顏色最遠的 */
const keyFor = (job) => job.key ?? im.pickKey(im.decode(im.compose(job.w, job.h, jobPieces(job))));

async function layersCmd() {
  const style = args.style ? String(args.style) : DRY ? 'A' : die('請加 --style（例：--style A）');
  const provider = pickProvider(args.provider, DRY);
  const model = await pickModel(provider, args.model);
  const styleRefs = styleReferences(style);
  const out = path.join(WORK, 'out', style);
  const jobs = selectJobs(style);
  const concurrency = Number(args.concurrency ?? 2);
  const metaFile = path.join(out, 'meta.json');
  const meta = readJson(metaFile, {});
  console.log(`畫風 ${style}｜${provider}／${model}｜${jobs.length} 張圖層｜並行 ${concurrency}`);

  // 膚色基準＝face_1 的膚色；這次沒畫 face_1 就沿用上次量到的
  let skinTarget = meta.skinTarget ?? null;
  let resolveSkin;
  const skinReady = jobs.some((j) => j.skinSource)
    ? new Promise((r) => (resolveSkin = r))
    : Promise.resolve();

  const running = new Map();
  const report = [];
  let calls = 0;

  const doJob = async (job) => {
    const rawFile = path.join(out, 'raw', `${job.name}.png`);
    const infoFile = path.join(out, 'raw', `${job.name}.json`);
    let info = readJson(infoFile, null);
    const cached = !args.force && info && fs.existsSync(rawFile);
    const keyName = cached ? info.keyName : keyFor(job);
    const { refImg, refBox } = refFor(job, keyName);
    let raw;
    if (cached) {
      raw = fs.readFileSync(rawFile);
    } else {
      const frame = frameFor(job.w, job.h, provider);
      const guide = guideFor(job, keyName, frame);
      writePng(path.join(out, 'inputs', `${job.name}.png`), guide);

      const parts = [];
      let n = 1;
      for (const ref of styleRefs) {
        parts.push({ text: `Image ${n++} — ${ref.note}` });
        parts.push({ buf: ref.buf });
      }
      for (const dep of job.deps) {
        await running.get(dep)?.catch(() => null);
        const depFile = path.join(out, 'raw', `${dep}.png`);
        if (job.designNote && fs.existsSync(depFile)) {
          parts.push({ text: `Image ${n++} — DESIGN REFERENCE: ${job.designNote}` });
          parts.push({ buf: fs.readFileSync(depFile) });
        }
      }
      if (job.designRef) {
        const cropFile = path.resolve(job.designRef);
        if (fs.existsSync(cropFile)) {
          parts.push({ text: `Image ${n++} — DESIGN REFERENCE: ${job.designRefNote}` });
          parts.push({ buf: fs.readFileSync(cropFile) });
        }
      }
      parts.push({
        text: `Image ${n} — LAYOUT GUIDE: a flat placeholder of ONE layer of a paper-doll character rig.`,
      });
      parts.push({ buf: guide });
      parts.push({ text: layerTask(job, keyName, im.KEY_HEX[keyName]) });

      const t0 = Date.now();
      calls++;
      try {
        raw = await generate(provider, {
          model,
          parts,
          aspect: frame.aspect,
          size: args.size,
          api: args.api,
          quality: args.quality,
          frame,
          keyHex: im.KEY_HEX[keyName],
        });
      } catch (e) {
        appendLog({
          at: new Date().toISOString(),
          style,
          name: job.name,
          provider,
          model,
          ok: false,
          error: e.message,
        });
        throw e;
      }
      writePng(rawFile, raw);
      info = { keyName, frame, provider, model, ms: Date.now() - t0, size: im.sizeOf(raw) };
      writeJson(infoFile, info);
      appendLog({
        at: new Date().toISOString(),
        style,
        name: job.name,
        provider,
        model,
        ok: true,
        ms: info.ms,
      });
    }

    if (job.harmonize) await skinReady;
    const result = processRaw(job, raw, { ...info, refImg, refBox, skinTarget });
    for (const [name, img] of Object.entries(finishFiles(job, result.files, out))) {
      writePng(path.join(out, job.dir, `${name}.png`), im.encode(img));
    }
    if (job.skinSource) {
      skinTarget = im.sampleColorAt(result.files[job.name], refImg, SKIN) ?? skinTarget;
      meta.skinTarget = skinTarget;
    }
    return result;
  };

  await runPool(jobs, concurrency, async (job, i) => {
    const p = doJob(job);
    running.set(job.name, p);
    const tag = `[${String(i + 1).padStart(2)}/${jobs.length}] ${job.name}`;
    try {
      const r = await p;
      const flags = flagsFor(job, r, { iou: 0.85, iouRefine: 0.65, distortion: 0.15 });
      report.push({ name: job.name, score: r.score, keep: r.keep, shift: r.shift, flags });
      console.log(`${tag}  ${measure(r)}${flags.length ? `  ⚠️ ${flags.join('、')}` : ''}`);
    } catch (e) {
      report.push({ name: job.name, error: e.message });
      console.log(`${tag}  ✖ ${e.message}`);
    } finally {
      if (job.skinSource) resolveSkin?.();
    }
  });

  writeJson(metaFile, { ...meta, style, provider, model, updatedAt: new Date().toISOString() });
  writeBlanks(style, out);
  makePreview(style);

  const bad = report.filter((r) => r.error || r.flags?.length);
  console.log(
    `\n完成：${report.length - bad.length} 張 OK、${bad.length} 張要看一下；本次呼叫模型 ${calls} 次`,
  );
  if (bad.length) {
    console.log(
      `重畫：npm run art -- layers --style ${style} --only "${bad.map((b) => b.name).join('|')}" --force`,
    );
  }
  console.log(`預覽：${path.relative(process.cwd(), path.join(out, 'preview.png'))}`);
  if (DRY) {
    // 外框對位的圖層：門檻同正式圖層（0.85）。
    // 五官保留「模型畫的」大小和位置，假模型故意加的縮小 6%＋偏移不會被修掉 → 改看中心偏移（≤ MAX_SHIFT）
    const scores = report.filter((r) => r.score != null && !r.keep).map((r) => r.score);
    const shifts = report.filter((r) => r.keep).map((r) => r.shift);
    const min = Math.min(...scores);
    const maxShift = shifts.length ? Math.max(...shifts) : 0;
    console.log(
      `dry 驗證：最低 IoU ${min.toFixed(3)}（≥ 0.85）、五官最大偏移 ${maxShift.toFixed(1)} px（≤ ${MAX_SHIFT}）→ 都達標代表去背＋對位流程正常`,
    );
    if (min < 0.85 || maxShift > MAX_SHIFT || bad.some((b) => b.error)) process.exitCode = 1;
  }
}

function makePreview(style) {
  const out = path.join(WORK, 'out', style);
  const get = sourceFor(out);
  const avatars = PREVIEW_AVATARS.map((cfg) => avatarPng(cfg, get, '#FFF8F0'));
  const labels = PREVIEW_AVATARS.map((c) =>
    [
      c.top.replace('top_', ''),
      c.base ?? '',
      c.hood ? c.hood.replace('hood_', '套:') : c.hair.replace('hair_', '髮'),
    ]
      .filter(Boolean)
      .join(' '),
  );
  writePng(
    path.join(out, 'preview.png'),
    sheet(avatars, { cols: 6, cellW: 256, cellH: 384, labels }),
  );
  const items = INDEX.filter((a) => /^(sprite_|platform_|apple_)/.test(a.name)).map((a) => {
    const buf = get(a.name);
    // 統一放進 384×384 的格子（台座比較扁，置中）
    const s = Math.min(384 / a.w, 384 / a.h);
    return im.compose(384, 384, [
      { buf, x: (384 - a.w * s) / 2, y: (384 - a.h * s) / 2, w: a.w * s, h: a.h * s },
    ]);
  });
  if (items.length) {
    writePng(
      path.join(out, 'preview_items.png'),
      sheet(items, { cols: 6, cellW: 256, cellH: 256 }),
    );
  }
}

// ---------------------------------------------------------------------------
// 指令
// ---------------------------------------------------------------------------
async function styleCmd() {
  const provider = pickProvider(args.provider, DRY);
  const model = await pickModel(provider, args.model);
  const reference = avatarPng(SAMPLE_AVATAR, refBuf, '#FFFFFF');
  const dir = path.join(WORK, 'style');
  writePng(path.join(dir, 'reference.png'), reference);
  const styles = { ...STYLES };
  if (args.custom) styles.X = { name: '自訂', prompt: String(args.custom) };
  const ids = args.styles ? String(args.styles).split(',') : Object.keys(styles);
  for (const id of ids) if (!styles[id]) die(`沒有畫風 ${id}`);
  console.log(`畫風樣張：${ids.join('、')}｜${provider}／${model}`);
  const frame = frameFor(1024, 1536, provider);
  await runPool(ids, Number(args.concurrency ?? 3), async (id) => {
    const file = path.join(dir, `${id}.png`);
    if (!args.force && fs.existsSync(file)) {
      console.log(`  ${id} 已存在（--force 重畫）`);
      return;
    }
    const t0 = Date.now();
    try {
      const raw = await generate(provider, {
        model,
        parts: [{ buf: reference }, { text: styleTask(styles[id]) }],
        aspect: frame.aspect,
        size: args.size,
        api: args.api,
        quality: args.quality,
        frame,
        keyHex: '#FFFFFF',
        passthrough: true,
      });
      // 統一成 1024×1536 PNG
      writePng(file, im.compose(1024, 1536, [{ buf: raw }]));
      appendLog({
        at: new Date().toISOString(),
        style: id,
        name: 'style',
        provider,
        model,
        ok: true,
        ms: Date.now() - t0,
      });
      console.log(`  ${id} ${styles[id].name} ✓（${((Date.now() - t0) / 1000).toFixed(1)}s）`);
    } catch (e) {
      appendLog({
        at: new Date().toISOString(),
        style: id,
        name: 'style',
        provider,
        model,
        ok: false,
        error: e.message,
      });
      console.log(`  ${id} ✖ ${e.message}`);
    }
  });
  const done = ids.filter((id) => fs.existsSync(path.join(dir, `${id}.png`)));
  if (!done.length) die('一張樣張都沒畫出來');
  const cells = [reference, ...done.map((id) => fs.readFileSync(path.join(dir, `${id}.png`)))];
  const labels = ['目前（占位）', ...done.map((id) => `${id} ${styles[id].name}`)];
  writePng(
    path.join(dir, 'sheet.png'),
    sheet(cells, { cols: cells.length, cellW: 512, cellH: 768, labels }),
  );
  console.log(`對照表：${path.relative(process.cwd(), path.join(dir, 'sheet.png'))}`);
}

async function probeCmd() {
  const provider = pickProvider(args.provider, false);
  const r = await probe(provider, { model: args.model, api: args.api });
  console.log(`供應商：${provider}`);
  console.log(`可用的生圖模型：\n  ${r.models.join('\n  ') || '（沒有）'}`);
  console.log(`這次用：${r.chosen}（${(r.ms / 1000).toFixed(1)}s）`);
  console.log(`回應結構：${JSON.stringify(r.shape).slice(0, 800)}`);
  if (!r.image) die('回應裡沒有圖片');
  const file = path.join(ART, 'probe.png');
  writePng(file, r.image);
  console.log(
    `測試圖：${path.relative(process.cwd(), file)}（${JSON.stringify(im.sizeOf(r.image))}）`,
  );
}

function applyCmd() {
  if (DRY) die('--dry 的結果只是流程測試，不能套用');
  const style = args.style ? String(args.style) : die('請加 --style');
  const out = path.join(WORK, 'out', style);
  if (!fs.existsSync(out)) die(`還沒有 ${style} 的結果：先跑 layers --style ${style}`);
  const only = args.only ? new RegExp(String(args.only)) : null;
  let copied = 0;
  let bytes = 0;
  for (const dir of fs.readdirSync(out)) {
    const src = path.join(out, dir);
    if (['raw', 'inputs'].includes(dir) || !fs.statSync(src).isDirectory()) continue;
    if (!fs.existsSync(path.resolve('assets', dir))) {
      console.log(`  略過 ${dir}/（assets 裡沒有這個資料夾，例如外部 AI 自己放的試作）`);
      continue;
    }
    for (const f of fs.readdirSync(src).filter((x) => x.endsWith('.png'))) {
      if (only && !only.test(f.slice(0, -4))) continue;
      const dest = path.resolve('assets', dir, f);
      if (!fs.existsSync(dest)) {
        console.warn(`  跳過 ${dir}/${f}：assets 裡沒有這個素材名稱`);
        continue;
      }
      fs.copyFileSync(path.join(src, f), dest);
      copied++;
      bytes += fs.statSync(dest).size;
    }
  }
  console.log(`已覆蓋 ${copied} 張（共 ${(bytes / 1024 / 1024).toFixed(1)} MB）。`);
  console.log(
    '占位圖產生器之後不會再動它們（雜湊跟 manifest 不同）；要還原就 git checkout assets/。',
  );
}

// ---------------------------------------------------------------------------
// 外部 AI 工作包（docs/06）：沒有 API 金鑰時，交給 ChatGPT／Gemini／Codex／Gemini CLI 自己畫，
// 畫好的圖放回 outputs/，再用跟 API 一樣的後製（去背、對位、拆頭髮、膚色）收回來。
// ---------------------------------------------------------------------------
const HANDOFF = path.join(WORK, 'handoff');
const rel = (p) => path.relative(process.cwd(), p).replaceAll('\\', '/');

const HANDOFF_RULES = [
  '一次只畫一張，照 order 的順序（後面的會拿前面畫好的圖當「設計參考」）。',
  '附圖照 attach 的順序附加；提示詞整段照貼，不要改寫、不要翻譯、不要加字。',
  '長寬比用 aspect；工具不支援就用最接近的（比例不對沒關係，import 會自動對位）。',
  '存成 output 指定的檔名（PNG 最好；只能下載 JPG 就存成同名 .jpg）。',
  '畫面不能有文字、浮水印、簽名、邊框；背景要是單一平塗色。',
  '畫歪、多畫了別的部位、背景不是單色 → 重畫同一張、覆蓋同一個檔案。',
];

/** 外部 AI 存的圖：outputs/<name>.png（也接受 jpg／jpeg／webp） */
function findOutput(dir, name) {
  for (const ext of ['png', 'jpg', 'jpeg', 'webp']) {
    const file = path.join(dir, 'outputs', `${name}.${ext}`);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

/** 要重畫的舊圖先備份（外部 AI 會覆蓋同名檔）：outputs/_replaced/<名稱>.v<n>.<副檔名>；跟上一份一樣就不重存 */
function backupOutput(dir, file) {
  const bak = path.join(dir, 'outputs', '_replaced');
  fs.mkdirSync(bak, { recursive: true });
  const ext = path.extname(file);
  const name = path.basename(file, ext);
  let n = 1;
  while (fs.existsSync(path.join(bak, `${name}.v${n}${ext}`))) n++;
  const prev = path.join(bak, `${name}.v${n - 1}${ext}`);
  if (n === 1 || !fs.readFileSync(prev).equals(fs.readFileSync(file))) {
    fs.copyFileSync(file, path.join(bak, `${name}.v${n}${ext}`));
  }
  return name;
}

function jobsMarkdown(title, intro, entries) {
  const out = [`# ${title}`, '', ...intro, '', '## 規則', ''];
  HANDOFF_RULES.forEach((r, i) => out.push(`${i + 1}. ${r}`));
  out.push('');
  for (const e of entries) {
    out.push(`## ${e.order}. \`${e.name}\``, '');
    out.push(`- 存成：\`${e.output}\``);
    out.push(`- 附圖（依序）：${e.attach.map((a) => `\`${a}\``).join(' → ')}`);
    out.push(`- 長寬比：${e.aspect}`);
    if (e.after?.length) out.push(`- 要先畫好：${e.after.map((a) => `\`${a}\``).join('、')}`);
    out.push('', '```text', e.prompt, '```', '');
  }
  return out.join('\n');
}

function exportStyle() {
  const dir = path.join(HANDOFF, 'style');
  fs.mkdirSync(path.join(dir, 'outputs'), { recursive: true });
  writePng(path.join(dir, 'reference.png'), avatarPng(SAMPLE_AVATAR, refBuf, '#FFFFFF'));
  const styles = { ...STYLES };
  if (args.custom) styles.X = { name: '自訂', prompt: String(args.custom) };
  const entries = Object.entries(styles).map(([id, s], i) => ({
    order: i + 1,
    name: id,
    label: s.name,
    aspect: '2:3',
    attach: ['reference.png'],
    prompt: styleTask(s),
    output: `outputs/${id}.png`,
  }));
  writeJson(path.join(dir, 'jobs.json'), {
    stage: 'style',
    createdAt: new Date().toISOString(),
    rules: HANDOFF_RULES,
    jobs: entries,
  });
  fs.writeFileSync(
    path.join(dir, 'JOBS.md'),
    jobsMarkdown(
      `畫風樣張（${entries.length} 張，給人類挑）`,
      [
        '附上 `reference.png`（目前的占位角色），照每一段提示詞各畫一張完整角色。',
        '全部畫完：`npm run art -- import --stage style` → 人類看 `art-work/style/sheet.png` 挑一個。',
      ],
      entries,
    ),
  );
  console.log(`畫風樣張工作包：${rel(dir)}（${entries.length} 張）`);
  console.log('照 JOBS.md（或 jobs.json）畫 → 存進 outputs/ → npm run art -- import --stage style');
}

function exportLayers() {
  const style = args.style
    ? String(args.style)
    : die('請加 --style（例：--style A）；畫風樣張用 --stage style');
  const styleRefs = styleReferences(style);
  const dir = path.join(HANDOFF, style);
  fs.mkdirSync(path.join(dir, 'outputs'), { recursive: true });
  for (const ref of styleRefs) {
    const dest = path.join(dir, ref.name);
    if (path.resolve(ref.src) !== path.resolve(dest)) {
      fs.copyFileSync(ref.src, dest);
    }
  }
  const copiedCrops = new Map();
  const copyCrop = (srcRel) => {
    if (copiedCrops.has(srcRel)) return copiedCrops.get(srcRel);
    const srcAbs = path.resolve(srcRel);
    if (!fs.existsSync(srcAbs)) return null;
    // 轉成工作包內相對路徑 refs/<套件>/<子類>-<檔名>
    const clean = srcRel.replace(/^art-work\/out\//, '').replaceAll('\\', '/');
    const relPath = `refs/${clean}`;
    const dest = path.join(dir, relPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(srcAbs, dest);
    copiedCrops.set(srcRel, relPath);
    return relPath;
  };
  // 已經有 outputs/ 的不用再畫（JOBS.md 不列）；--redo 指定的照樣列出來重畫，舊檔先備份
  const redo = args.redo ? new RegExp(String(args.redo)) : null;
  const replaced = [];
  const entries = selectJobs(style).map((job, i) => {
    const keyName = keyFor(job);
    const frame = frameFor(job.w, job.h, 'gemini');
    const drawn = findOutput(dir, job.name);
    const todo = !drawn || Boolean(redo?.test(job.name));
    const guide = path.join(dir, 'guides', `${job.name}.png`);
    if (todo || !fs.existsSync(guide)) writePng(guide, guideFor(job, keyName, frame));
    if (drawn && todo) replaced.push(backupOutput(dir, drawn));
    const attach = styleRefs.map((ref) => ({ file: ref.name, text: ref.note }));
    if (job.designNote) {
      for (const dep of job.deps) {
        attach.push({ file: `outputs/${dep}.png`, text: `DESIGN REFERENCE: ${job.designNote}` });
      }
    }
    if (job.designRef) {
      const cropRel = copyCrop(job.designRef);
      if (cropRel) {
        attach.push({ file: cropRel, text: `DESIGN REFERENCE: ${job.designRefNote}` });
      }
    }
    attach.push({
      file: `guides/${job.name}.png`,
      text: 'LAYOUT GUIDE: a flat placeholder of ONE layer of a paper-doll character rig.',
    });
    return {
      order: i + 1,
      name: job.name,
      group: job.group,
      after: job.deps,
      aspect: frame.aspect,
      keyName,
      keyColor: im.KEY_HEX[keyName],
      todo,
      attach: attach.map((a) => a.file),
      prompt: [
        ...attach.map((a, k) => `Image ${k + 1} — ${a.text}`),
        '',
        layerTask(job, keyName, im.KEY_HEX[keyName]),
      ].join('\n'),
      output: `outputs/${job.name}.png`,
    };
  });
  writeJson(path.join(dir, 'jobs.json'), {
    stage: 'layers',
    style,
    createdAt: new Date().toISOString(),
    rules: HANDOFF_RULES,
    jobs: entries,
  });
  const todo = entries.filter((e) => e.todo).map((e, k) => ({ ...e, order: k + 1 }));
  const skipped = entries.length - todo.length;
  const refList = styleRefs.map((r) => `\`${r.name}\``).join('、');
  fs.writeFileSync(
    path.join(dir, 'JOBS.md'),
    jobsMarkdown(
      `圖層重畫：畫風 ${style}（待畫 ${todo.length} 張${skipped ? `；另 ${skipped} 張已畫好，不用動` : ''}）`,
      [
        `畫風參考：${refList}。每張的構圖參考在 \`guides/\`${copiedCrops.size ? '，設計參考小圖在 `refs/`' : ''}。`,
        ...(replaced.length
          ? [
              `要重畫、直接覆蓋 outputs/ 同名檔（舊檔已備份到 \`outputs/_replaced/\`）：${replaced.map((n) => `\`${n}\``).join('、')}。`,
            ]
          : []),
        `畫完（或畫一部分）就可以跑 \`npm run art -- import --style ${style}\`：自動去背、對位、拆頭髮，產生預覽並列出要重畫的。`,
        '不要跑 apply：人類看過預覽、在 App 試過才套用。',
      ],
      todo,
    ),
  );
  console.log(`圖層工作包：${rel(dir)}（待畫 ${todo.length}／共 ${entries.length} 張）`);
  if (replaced.length) console.log(`要重畫 ${replaced.length} 張，舊檔備份在 outputs/_replaced/`);
  const z = headZoom();
  console.log(`頭部圖層的構圖參考放大 ${(1024 / z.w).toFixed(2)} 倍（收回時自動縮回原位）`);
  console.log(
    `照 JOBS.md（或 jobs.json）畫 → 存進 outputs/ → npm run art -- import --style ${style}`,
  );
}

function importStyle() {
  const dir = path.join(HANDOFF, 'style');
  const handoff = readJson(path.join(dir, 'jobs.json'), null);
  if (!handoff) die('還沒有工作包：先跑 npm run art -- export --stage style');
  const target = path.join(WORK, 'style');
  const done = [];
  const missing = [];
  for (const e of handoff.jobs) {
    const file = findOutput(dir, e.name);
    if (!file) {
      missing.push(e.name);
      continue;
    }
    writePng(
      path.join(target, `${e.name}.png`),
      fitContain(fs.readFileSync(file), 1024, 1536, '#FFFFFF'),
    );
    done.push(e);
  }
  if (!done.length)
    die(`outputs/ 裡還沒有圖（要的檔名：${handoff.jobs.map((e) => e.output).join('、')}）`);
  const reference = fs.readFileSync(path.join(dir, 'reference.png'));
  const cells = [
    reference,
    ...done.map((e) => fs.readFileSync(path.join(target, `${e.name}.png`))),
  ];
  const labels = ['目前（占位）', ...done.map((e) => `${e.name} ${e.label}`)];
  writePng(
    path.join(target, 'sheet.png'),
    sheet(cells, { cols: cells.length, cellW: 512, cellH: 768, labels }),
  );
  console.log(
    `收回 ${done.length} 張樣張${missing.length ? `（還缺：${missing.join('、')}）` : ''}`,
  );
  console.log(
    `對照表：${rel(path.join(target, 'sheet.png'))} → 人類挑一個，再 export --style <代號>`,
  );
}

function importLayers() {
  const style = args.style ? String(args.style) : die('請加 --style（例：--style A）');
  const dir = path.join(HANDOFF, style);
  const handoff = readJson(path.join(dir, 'jobs.json'), null);
  if (!handoff) die(`還沒有工作包：先跑 npm run art -- export --style ${style}`);
  const out = path.join(WORK, 'out', style);
  const metaFile = path.join(out, 'meta.json');
  const meta = readJson(metaFile, {});
  const byName = new Map(buildJobs(INDEX, style).map((j) => [j.name, j]));
  const only = args.only ? new RegExp(String(args.only)) : null;
  // face_1 先做：它的膚色是其他圖層的基準
  const entries = handoff.jobs
    .filter((e) => !only || only.test(e.name))
    .sort((a, b) => (a.name === 'face_1' ? -1 : b.name === 'face_1' ? 1 : a.order - b.order));
  let skinTarget = meta.skinTarget ?? null;
  const report = [];
  const missing = [];
  entries.forEach((e, i) => {
    const job = byName.get(e.name);
    const file = findOutput(dir, e.name);
    if (!job) return;
    if (!file) {
      missing.push(e.name);
      return;
    }
    const tag = `[${String(i + 1).padStart(2)}/${entries.length}] ${e.name}`;
    try {
      const { refImg, refBox } = refFor(job, e.keyName);
      const r = processRaw(job, fs.readFileSync(file), {
        keyName: e.keyName,
        refImg,
        refBox,
        skinTarget,
        native: true,
      });
      for (const [name, img] of Object.entries(finishFiles(job, r.files, out))) {
        writePng(path.join(out, job.dir, `${name}.png`), im.encode(img));
      }
      if (job.skinSource) {
        skinTarget = im.sampleColorAt(r.files[job.name], refImg, SKIN) ?? skinTarget;
        meta.skinTarget = skinTarget;
      }
      const flags = flagsFor(job, r, { iou: 0.8, iouRefine: 0.6, distortion: 0.2 });
      report.push({ name: e.name, score: r.score, flags });
      console.log(
        `${tag}  ${measure(r)}  背景：${r.background}${flags.length ? `  ⚠️ ${flags.join('、')}` : ''}`,
      );
    } catch (err) {
      report.push({ name: e.name, error: err.message });
      console.log(`${tag}  ✖ ${err.message}`);
    }
  });
  if (!report.length) die(`outputs/ 裡還沒有圖：照 ${rel(path.join(dir, 'JOBS.md'))} 畫`);
  writeJson(metaFile, { ...meta, style, provider: 'handoff', updatedAt: new Date().toISOString() });
  writeBlanks(style, out);
  makePreview(style);
  const bad = report.filter((r) => r.error || r.flags?.length);
  console.log(
    `\n收回 ${report.length - bad.length} 張 OK、${bad.length} 張要重畫、${missing.length} 張還沒畫`,
  );
  if (bad.length)
    console.log(
      `要重畫：${bad.map((b) => b.name).join('、')}（覆蓋 outputs/ 同名檔案後再 import）`,
    );
  if (missing.length)
    console.log(`還沒畫：${missing.slice(0, 12).join('、')}${missing.length > 12 ? '…' : ''}`);
  console.log(
    `預覽：${rel(path.join(out, 'preview.png'))}、${rel(path.join(out, 'preview_items.png'))}`,
  );
  console.log(`人類看過預覽才套用：npm run art -- apply --style ${style}`);
}

const lines = fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n');
const HELP = lines
  .slice(
    0,
    lines.findIndex((l) => !l.startsWith('//')),
  )
  .map((l) => l.replace(/^\/\/ ?/, ''))
  .join('\n');

const commands = {
  refs: () => console.log(`構圖參考：${INDEX.length} 張 → ${path.relative(process.cwd(), REFS)}`),
  probe: probeCmd,
  style: styleCmd,
  layers: layersCmd,
  preview: () => {
    const style = args.style ? String(args.style) : die('請加 --style');
    makePreview(style);
    console.log(`預覽：${path.relative(process.cwd(), path.join(WORK, 'out', style))}`);
  },
  apply: applyCmd,
  export: () => (args.stage === 'style' ? exportStyle() : exportLayers()),
  import: () => (args.stage === 'style' ? importStyle() : importLayers()),
};

if (!cmd || !commands[cmd]) {
  console.log(HELP);
  process.exit(cmd && cmd !== 'help' ? 1 : 0);
}
await Promise.resolve(commands[cmd]()).catch((e) => die(e.message));
