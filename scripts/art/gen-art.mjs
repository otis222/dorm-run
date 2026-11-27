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
  DEFAULT_GROUPS,
  GROUPS,
  PREVIEW_AVATARS,
  SAMPLE_AVATAR,
  STYLES,
  buildJobs,
  layerTask,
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

/** 疊出一個完整角色（順序同 src/components/avatar/Avatar.tsx） */
function avatarPng(cfg, get, background) {
  const base = cfg.base ?? 'normal';
  const hair = cfg.hair.replace('hair_', '');
  const layers = [];
  const push = (name, tint) => {
    const buf = get(name);
    if (buf) layers.push({ buf, tint });
  };
  push(`hair_back_${hair}_fill`, cfg.hairColor);
  push(`hair_back_${hair}_line`);
  push(get(`${cfg.outfit}_${base}`) ? `${cfg.outfit}_${base}` : `body_${base}`);
  push(cfg.face);
  if (cfg.puff) push('cheeks_puff');
  push(cfg.eyes);
  push(cfg.brows);
  push(cfg.mouth);
  push('blush');
  push(`hair_front_${hair}_fill`, cfg.hairColor);
  push(`hair_front_${hair}_line`);
  if (cfg.acc) push(cfg.acc);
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

/** 送給模型的構圖參考：螢幕色底、長邊至少 1024 */
function guideFor(job, keyName, frame) {
  const s = Math.max(1, 1024 / Math.max(frame.w, frame.h));
  const pieces = jobPieces(job).map((p) => ({
    ...p,
    x: frame.ox * s,
    y: frame.oy * s,
    w: job.w * s,
    h: job.h * s,
  }));
  return im.compose(Math.round(frame.w * s), Math.round(frame.h * s), pieces, {
    background: im.KEY_HEX[keyName],
  });
}

// ---------------------------------------------------------------------------
// 後製：正規化 → 去背 → 去雜點 → 對位 → 膚色 → 頭髮拆層
// ---------------------------------------------------------------------------
function processRaw(job, raw, { keyName, frame, refImg, refBox, skinTarget }) {
  const canvas = im.compose(job.w, job.h, [
    {
      buf: raw,
      srcW: frame.w,
      srcH: frame.h,
      crop: { x: frame.ox, y: frame.oy, w: job.w, h: job.h },
    },
  ]);
  let img = im.decode(canvas);
  if (!im.hasTransparentBorder(img)) img = im.chromaKey(img, keyName);
  const { removed } = im.removeSpecks(img);
  const got = im.bbox(img, ALIGN_ALPHA);
  if (!got) throw new Error('去背後什麼都沒有（模型可能沒用螢幕色背景）');
  const aligned = im.decode(im.placeBox(im.encode(img), job.w, job.h, got, job.w, job.h, refBox));
  const score = im.iou(aligned, refImg);
  const distortion = Math.abs(Math.log(refBox.w / got.w / (refBox.h / got.h)));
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
  return { files, score, distortion, removed };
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

function styleImage(style) {
  const file = path.join(WORK, 'style', `${style}.png`);
  if (fs.existsSync(file)) return fs.readFileSync(file);
  if (DRY) return avatarPng(SAMPLE_AVATAR, refBuf, '#FFFFFF');
  return die(`找不到畫風樣張 ${path.relative(process.cwd(), file)}：先跑 npm run art -- style`);
}

function selectJobs() {
  const groups = args.group ? String(args.group).split(',') : DEFAULT_GROUPS;
  for (const g of groups)
    if (!GROUPS.includes(g)) die(`不認得的 --group ${g}（${GROUPS.join('／')}）`);
  const only = args.only ? new RegExp(String(args.only)) : null;
  return buildJobs(INDEX).filter((j) => groups.includes(j.group) && (!only || only.test(j.name)));
}

async function layersCmd() {
  const style = args.style ? String(args.style) : DRY ? 'A' : die('請加 --style（例：--style A）');
  const provider = pickProvider(args.provider, DRY);
  const model = await pickModel(provider, args.model);
  const styleBuf = styleImage(style);
  const out = path.join(WORK, 'out', style);
  const jobs = selectJobs();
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
    const pieces = jobPieces(job);
    const keyName = cached ? info.keyName : im.pickKey(im.decode(im.compose(job.w, job.h, pieces)));
    // 參考剪影跟模型輸出走同一套去背（頭髮的半透明高光、細線兩邊才算得一樣）
    const refImg = im.chromaKey(
      im.decode(im.compose(job.w, job.h, pieces, { background: im.KEY_HEX[keyName] })),
      keyName,
    );
    im.removeSpecks(refImg);
    const refBox = im.bbox(refImg, ALIGN_ALPHA);
    let raw;
    if (cached) {
      raw = fs.readFileSync(rawFile);
    } else {
      const frame = frameFor(job.w, job.h, provider);
      const guide = guideFor(job, keyName, frame);
      writePng(path.join(out, 'inputs', `${job.name}.png`), guide);

      const parts = [
        { text: 'Image 1 — STYLE REFERENCE: a finished character drawn in the target art style.' },
        { buf: styleBuf },
      ];
      let n = 2;
      for (const dep of job.deps) {
        await running.get(dep)?.catch(() => null);
        const depFile = path.join(out, 'raw', `${dep}.png`);
        if (job.designNote && fs.existsSync(depFile)) {
          parts.push({ text: `Image ${n++} — DESIGN REFERENCE: ${job.designNote}` });
          parts.push({ buf: fs.readFileSync(depFile) });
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
    for (const [name, img] of Object.entries(result.files)) {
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
      const flags = [];
      if (r.score < 0.85) flags.push('對位差');
      if (r.distortion > 0.15) flags.push('比例跑掉');
      report.push({ name: job.name, score: r.score, flags });
      console.log(
        `${tag}  IoU ${r.score.toFixed(3)}${flags.length ? `  ⚠️ ${flags.join('、')}` : ''}`,
      );
    } catch (e) {
      report.push({ name: job.name, error: e.message });
      console.log(`${tag}  ✖ ${e.message}`);
    } finally {
      if (job.skinSource) resolveSkin?.();
    }
  });

  writeJson(metaFile, { ...meta, style, provider, model, updatedAt: new Date().toISOString() });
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
    const scores = report.filter((r) => r.score != null).map((r) => r.score);
    const min = Math.min(...scores);
    console.log(`dry 驗證：最低 IoU ${min.toFixed(3)}（≥ 0.9 代表去背＋對位流程正常）`);
    if (min < 0.9 || bad.some((b) => b.error)) process.exitCode = 1;
  }
}

function makePreview(style) {
  const out = path.join(WORK, 'out', style);
  const get = sourceFor(out);
  const avatars = PREVIEW_AVATARS.map((cfg) => avatarPng(cfg, get, '#FFF8F0'));
  const labels = PREVIEW_AVATARS.map((c) =>
    [c.outfit.replace('outfit_', '衣'), c.base ?? '', c.hair.replace('hair_', '髮')]
      .join(' ')
      .trim(),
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
};

if (!cmd || !commands[cmd]) {
  console.log(HELP);
  process.exit(cmd && cmd !== 'help' ? 1 : 0);
}
await Promise.resolve(commands[cmd]()).catch((e) => die(e.message));
