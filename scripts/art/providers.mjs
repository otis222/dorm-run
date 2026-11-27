// 生圖供應商：Gemini（generateContent／Interactions API）、OpenAI（images/edits）、dry（假模型，不花錢）。
//
// 金鑰只從環境變數（GEMINI_API_KEY／OPENAI_API_KEY）或使用者家目錄讀：
//   %USERPROFILE%\.dorm-run\gemini-key.txt、%USERPROFILE%\.dorm-run\openai-key.txt
// 絕不印出、絕不寫進專案、不會出現在錯誤訊息裡。
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { addNoise, compose, decode, encode, mimeOf } from './image.mjs';

export const KEY_DIR = path.join(os.homedir(), '.dorm-run');
const PROVIDERS = ['gemini', 'openai'];
/** 環境變數要寫死名稱（不能動態取 process.env）*/
const envKey = (provider) =>
  provider === 'gemini' ? process.env.GEMINI_API_KEY : process.env.OPENAI_API_KEY;

export const keyFile = (provider) => path.join(KEY_DIR, `${provider}-key.txt`);

export function hasKey(provider) {
  return Boolean(envKey(provider)) || fs.existsSync(keyFile(provider));
}

function readKey(provider) {
  const env = envKey(provider);
  if (env) return env.trim();
  const file = keyFile(provider);
  if (!fs.existsSync(file)) {
    throw new Error(`找不到 ${provider} 金鑰：請存成 ${file}（放在專案資料夾外面）`);
  }
  const key = fs.readFileSync(file, 'utf8').trim();
  if (!key) throw new Error(`${file} 是空的`);
  return key;
}

/** 各家支援的長寬比（Gemini 文件列出的、OpenAI 只有三種尺寸） */
export const ASPECTS = {
  gemini: ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'],
  openai: ['1:1', '2:3', '3:2'],
  dry: ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'],
};
const OPENAI_SIZE = { '1:1': '1024x1024', '2:3': '1024x1536', '3:2': '1536x1024' };

/** 沒指定 --model 時，從帳號可用的模型裡依序挑（名稱前綴比對，可能帶 -preview 之類的尾巴） */
const PREFERRED = {
  gemini: [
    'gemini-nano-banana-2',
    'gemini-3.1-flash-image',
    'gemini-3-pro-image',
    'gemini-2.5-flash-image',
  ],
  openai: ['gpt-image-2', 'gpt-image-1.5', 'gpt-image-1'],
};

const RETRY_STATUS = new Set([408, 429, 500, 502, 503, 504]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** fetch＋重試；build() 每次重建 request（FormData 只能送一次） */
async function request(build, { tries = 4, timeoutMs = 240_000 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt < tries; attempt++) {
    const { url, init } = build();
    let res;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (e) {
      lastErr = new Error(`連線失敗：${e.name === 'TimeoutError' ? '逾時' : e.message}`);
      await sleep(4000 * (attempt + 1));
      continue;
    }
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // 非 JSON（例如 HTML 錯誤頁）
    }
    if (res.ok) return json;
    const message = json?.error?.message ?? text.slice(0, 300);
    lastErr = new Error(`HTTP ${res.status}：${message}`);
    lastErr.status = res.status;
    if (!RETRY_STATUS.has(res.status)) throw lastErr;
    const after = Number(res.headers.get('retry-after'));
    await sleep(after > 0 ? after * 1000 : ([4000, 12000, 30000][attempt] ?? 30000));
  }
  throw lastErr;
}

/** 在任何形狀的回應 JSON 裡找出第一張圖（各 API 版本欄位名稱不同） */
export function findImage(node) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const v of node) {
      const r = findImage(v);
      if (r) return r;
    }
    return null;
  }
  const inline = node.inlineData ?? node.inline_data;
  if (inline?.data) return Buffer.from(inline.data, 'base64');
  if (typeof node.b64_json === 'string') return Buffer.from(node.b64_json, 'base64');
  if (['image', 'output_image'].includes(node.type) && typeof node.data === 'string') {
    return Buffer.from(node.data, 'base64');
  }
  for (const v of Object.values(node)) {
    const r = findImage(v);
    if (r) return r;
  }
  return null;
}

/** 找出回應裡的文字（模型拒畫時會用文字解釋） */
function findText(node) {
  if (!node || typeof node !== 'object') return null;
  if (typeof node.text === 'string' && node.text.trim()) return node.text.trim();
  for (const v of Object.values(node)) {
    const r = findText(v);
    if (r) return r;
  }
  return null;
}

/** 回應結構摘要（probe 用；只列欄位名稱，不含任何內容） */
export function shape(node, depth = 0) {
  if (depth > 5 || node == null) return typeof node;
  if (Array.isArray(node)) return [node.length ? shape(node[0], depth + 1) : 'empty'];
  if (typeof node !== 'object') return typeof node;
  return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, shape(v, depth + 1)]));
}

// ---------------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------------
const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta';

async function geminiModels(key) {
  const json = await request(() => ({
    url: `${GOOGLE}/models?pageSize=1000`,
    init: { headers: { 'x-goog-api-key': key } },
  }));
  return (json?.models ?? []).map((m) => m.name.replace(/^models\//, ''));
}

async function geminiGenerate(key, { model, parts, aspect, size, api }) {
  if (api === 'interactions') {
    // 新版 Interactions API（欄位依官方文件；第一次用先跑 probe 確認）
    const input = parts.map((p) =>
      p.text != null
        ? { type: 'text', text: p.text }
        : { type: 'image', mime_type: mimeOf(p.buf), data: p.buf.toString('base64') },
    );
    const response_format = { type: 'image', mime_type: 'image/png', aspect_ratio: aspect };
    if (size) response_format.image_size = size;
    return request(() => ({
      url: `${GOOGLE}/interactions`,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
          'Api-Revision': '2026-05-20',
        },
        body: JSON.stringify({ model, input, response_format }),
      },
    }));
  }
  const imageConfig = { aspectRatio: aspect };
  if (size) imageConfig.imageSize = size;
  const body = {
    contents: [
      {
        role: 'user',
        parts: parts.map((p) =>
          p.text != null
            ? { text: p.text }
            : { inlineData: { mimeType: mimeOf(p.buf), data: p.buf.toString('base64') } },
        ),
      },
    ],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig },
  };
  return request(() => ({
    url: `${GOOGLE}/models/${model}:generateContent`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
    },
  }));
}

// ---------------------------------------------------------------------------
// OpenAI
// ---------------------------------------------------------------------------
async function openaiModels(key) {
  const json = await request(() => ({
    url: 'https://api.openai.com/v1/models',
    init: { headers: { Authorization: `Bearer ${key}` } },
  }));
  return (json?.data ?? []).map((m) => m.id);
}

async function openaiGenerate(key, { model, parts, aspect, quality }) {
  const prompt = parts
    .filter((p) => p.text != null)
    .map((p) => p.text)
    .join('\n');
  const images = parts.filter((p) => p.buf);
  return request(() => {
    const form = new FormData();
    form.append('model', model);
    form.append('prompt', prompt);
    form.append('size', OPENAI_SIZE[aspect] ?? '1024x1024');
    form.append('quality', quality ?? 'medium');
    form.append('n', '1');
    images.forEach((p, i) =>
      form.append('image[]', new Blob([p.buf], { type: mimeOf(p.buf) }), `ref${i + 1}.png`),
    );
    return {
      url: 'https://api.openai.com/v1/images/edits',
      init: { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form },
    };
  });
}

// ---------------------------------------------------------------------------
// 對外介面
// ---------------------------------------------------------------------------
export function pickProvider(requested, dry) {
  if (dry) return 'dry';
  if (requested) {
    if (!PROVIDERS.includes(requested))
      throw new Error(`不認得的 --provider ${requested}（gemini／openai）`);
    return requested;
  }
  if (hasKey('gemini')) return 'gemini';
  if (hasKey('openai')) return 'openai';
  throw new Error(
    `還沒有金鑰。請把 Gemini 金鑰存成 ${keyFile('gemini')}（或 OpenAI：${keyFile('openai')}），` +
      '不要放進專案資料夾、不要貼在對話裡。',
  );
}

export async function listModels(provider) {
  const key = readKey(provider);
  const all = provider === 'gemini' ? await geminiModels(key) : await openaiModels(key);
  return all.filter((m) => /image|banana/i.test(m)).sort();
}

export async function pickModel(provider, requested) {
  if (requested) return requested;
  if (provider === 'dry') return 'dry';
  const available = await listModels(provider);
  for (const want of PREFERRED[provider]) {
    const hit = available.find((m) => m === want) ?? available.find((m) => m.startsWith(want));
    if (hit) return hit;
  }
  if (available.length) return available[0];
  throw new Error(`這個金鑰看不到任何生圖模型（${provider}）；請用 --model 指定`);
}

/**
 * 生一張圖。parts＝依序的文字與圖片：[{ text } | { buf }]。
 * 回傳圖片 Buffer（PNG／JPEG／WebP，之後一律交給 resvg 正規化）。
 */
export async function generate(provider, opts) {
  if (provider === 'dry') return dryGenerate(opts);
  const key = readKey(provider);
  const json =
    provider === 'gemini' ? await geminiGenerate(key, opts) : await openaiGenerate(key, opts);
  const img = findImage(json);
  if (!img) {
    const why = findText(json) ?? json?.candidates?.[0]?.finishReason ?? '沒有回傳圖片';
    throw new Error(`模型沒有畫圖：${String(why).slice(0, 200)}`);
  }
  return img;
}

/** 試打一次：列出可用的生圖模型＋畫一張小圖，確認端點與回應格式 */
export async function probe(provider, { model, api }) {
  const models = await listModels(provider);
  const chosen = await pickModel(provider, model);
  const key = readKey(provider);
  const parts = [
    {
      text: 'A small cute yellow star sticker with a dark brown outline, centered, on a perfectly flat #00FF00 green background.',
    },
  ];
  const t0 = Date.now();
  const json =
    provider === 'gemini'
      ? await geminiGenerate(key, { model: chosen, parts, aspect: '1:1', api })
      : await openaiGenerate(key, { model: chosen, parts, aspect: '1:1', quality: 'low' });
  return { models, chosen, ms: Date.now() - t0, shape: shape(json), image: findImage(json) };
}

/**
 * 假模型（--dry）：拿最後一張圖（構圖參考）模擬模型會有的誤差——
 * 解析度不同、整體縮小 6%、偏移、加雜訊——用來驗證去背與對位，不花錢。
 */
function dryGenerate({ parts, frame, keyHex, passthrough }) {
  const guide = [...parts].reverse().find((p) => p.buf).buf;
  if (passthrough) return guide;
  const W = Math.round(frame.w * 0.75);
  const H = Math.round(frame.h * 0.75);
  const s = 0.94;
  const buf = compose(
    W,
    H,
    [{ buf: guide, x: (W * (1 - s)) / 2 + 11, y: (H * (1 - s)) / 2 - 7, w: W * s, h: H * s }],
    { background: keyHex },
  );
  return encode(addNoise(decode(buf), 8, frame.w + frame.h));
}
