// 產生 docs/04 §7 規定檔名的「色塊占位圖」，並寫出 src/components/avatar/assetMap.ts（Metro 需要靜態 require）。
// 用法：node scripts/gen-placeholders.mjs          只補缺少的檔案（不會覆蓋美術交件）
//       node scripts/gen-placeholders.mjs --force  全部重畫（會覆蓋！）
// 純 Node（zlib 編 PNG），不需要額外套件。
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const FORCE = process.argv.includes('--force');
const ROOT = path.resolve('assets');

// ---------------------------------------------------------------------------
// 迷你點陣畫布
// ---------------------------------------------------------------------------
function canvas(w, h) {
  return { w, h, px: new Uint8ClampedArray(w * h * 4) };
}

function hex(c, a = 1) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}

function blend(cv, x, y, [r, g, b, a]) {
  if (x < 0 || y < 0 || x >= cv.w || y >= cv.h) return;
  const i = (y * cv.w + x) * 4;
  const da = cv.px[i + 3] / 255;
  const oa = a + da * (1 - a);
  if (oa <= 0) return;
  cv.px[i] = (r * a + cv.px[i] * da * (1 - a)) / oa;
  cv.px[i + 1] = (g * a + cv.px[i + 1] * da * (1 - a)) / oa;
  cv.px[i + 2] = (b * a + cv.px[i + 2] * da * (1 - a)) / oa;
  cv.px[i + 3] = oa * 255;
}

function erase(cv, x, y) {
  if (x < 0 || y < 0 || x >= cv.w || y >= cv.h) return;
  cv.px[(y * cv.w + x) * 4 + 3] = 0;
}

function ellipse(cv, cx, cy, rx, ry, color, mode = 'fill') {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d > 1) continue;
      if (mode === 'erase') erase(cv, x, y);
      else blend(cv, x, y, color);
    }
  }
}

function ring(cv, cx, cy, rx, ry, width, color) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const outer = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      const inner = ((x - cx) / (rx - width)) ** 2 + ((y - cy) / (ry - width)) ** 2;
      if (outer <= 1 && inner > 1) blend(cv, x, y, color);
    }
  }
}

function rect(cv, x0, y0, w, h, color, radius = 0) {
  for (let y = Math.floor(y0); y < y0 + h; y++) {
    for (let x = Math.floor(x0); x < x0 + w; x++) {
      if (radius > 0) {
        const dx = Math.max(x0 + radius - x, 0, x - (x0 + w - radius));
        const dy = Math.max(y0 + radius - y, 0, y - (y0 + h - radius));
        if (dx * dx + dy * dy > radius * radius) continue;
      }
      blend(cv, x, y, color);
    }
  }
}

function triangle(cv, [ax, ay], [bx, by], [cx, cy], color) {
  const minX = Math.floor(Math.min(ax, bx, cx));
  const maxX = Math.ceil(Math.max(ax, bx, cx));
  const minY = Math.floor(Math.min(ay, by, cy));
  const maxY = Math.ceil(Math.max(ay, by, cy));
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const w0 = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area;
      const w1 = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) blend(cv, x, y, color);
    }
  }
}

// ---------------------------------------------------------------------------
// PNG 編碼
// ---------------------------------------------------------------------------
const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(cv) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(cv.w, 0);
  ihdr.writeUInt32BE(cv.h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((cv.w * 4 + 1) * cv.h);
  for (let y = 0; y < cv.h; y++) {
    raw[y * (cv.w * 4 + 1)] = 0;
    Buffer.from(cv.px.buffer, y * cv.w * 4, cv.w * 4).copy(raw, y * (cv.w * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// 素材定義（畫布、對位依 docs/04 §7.1：1024×1536、腳底中心 (512,1480)、頭部 (212,60)–(812,660)）
// ---------------------------------------------------------------------------
const AW = 1024;
const AH = 1536;
const HEAD = { cx: 512, cy: 370 };
const INK = hex('#3A2E2B');
const WHITE = hex('#FFFFFF');
const SKIN = ['#FFE1C8', '#F3C9A5'];
const SHIRT = hex('#A9D6EE');
const SHORTS = hex('#F08A5D');

const assets = []; // { dir, name, draw }
const add = (dir, name, w, h, draw) => assets.push({ dir, name, w, h, draw });

function drawBody(cv, width, belly) {
  const skin = hex(SKIN[0]);
  // 腿
  rect(cv, 512 - width * 0.32, 1180, width * 0.24, 300, skin, 30);
  rect(cv, 512 + width * 0.08, 1180, width * 0.24, 300, skin, 30);
  // 鞋
  ellipse(cv, 512 - width * 0.2, 1470, width * 0.17, 22, INK);
  ellipse(cv, 512 + width * 0.2, 1470, width * 0.17, 22, INK);
  // 手
  ellipse(cv, 512 - width / 2 - 30, 900, 45, 170, skin);
  ellipse(cv, 512 + width / 2 + 30, 900, 45, 170, skin);
  // 上衣＋短褲（圓滾滾＝氣球感，不畫邋遢）
  ellipse(cv, 512, 880 + belly * 40, width / 2, 260 + belly * 30, SHIRT);
  rect(cv, 512 - width * 0.42, 1060, width * 0.84, 160, SHORTS, 40);
  // 脖子
  rect(cv, 472, 600, 80, 80, skin, 20);
}
add('avatar', 'body_normal', AW, AH, (cv) => drawBody(cv, 340, 0));
add('avatar', 'body_chubby', AW, AH, (cv) => drawBody(cv, 440, 1));
add('avatar', 'body_round', AW, AH, (cv) => drawBody(cv, 560, 2));

SKIN.forEach((c, i) =>
  add('avatar', `face_${i + 1}`, AW, AH, (cv) => {
    ellipse(cv, HEAD.cx, HEAD.cy, 250, 270, hex(c));
    ellipse(cv, HEAD.cx - 255, HEAD.cy + 10, 35, 55, hex(c)); // 耳
    ellipse(cv, HEAD.cx + 255, HEAD.cy + 10, 35, 55, hex(c));
  }),
);
add('avatar', 'cheeks_puff', AW, AH, (cv) => {
  ellipse(cv, HEAD.cx - 200, HEAD.cy + 110, 110, 95, hex(SKIN[0]));
  ellipse(cv, HEAD.cx + 200, HEAD.cy + 110, 110, 95, hex(SKIN[0]));
  ellipse(cv, HEAD.cx - 200, HEAD.cy + 110, 70, 45, hex('#F4A9A0', 0.55));
  ellipse(cv, HEAD.cx + 200, HEAD.cy + 110, 70, 45, hex('#F4A9A0', 0.55));
});

const EYE_Y = HEAD.cy + 20;
const eyeDraw = {
  1: (cv, x) => ellipse(cv, x, EYE_Y, 26, 30, INK),
  2: (cv, x) => {
    ellipse(cv, x, EYE_Y, 34, 42, INK);
    ellipse(cv, x + 10, EYE_Y - 12, 11, 11, WHITE);
  },
  3: (cv, x) => rect(cv, x - 34, EYE_Y - 6, 68, 14, INK, 7),
  4: (cv, x) => {
    ellipse(cv, x, EYE_Y, 44, 48, INK);
    ellipse(cv, x + 12, EYE_Y - 14, 14, 14, WHITE);
    ellipse(cv, x - 12, EYE_Y + 14, 7, 7, WHITE);
  },
};
for (const k of [1, 2, 3, 4]) {
  add('avatar', `eyes_${k}`, AW, AH, (cv) => {
    eyeDraw[k](cv, HEAD.cx - 95);
    eyeDraw[k](cv, HEAD.cx + 95);
  });
}
for (const k of [1, 2, 3]) {
  add('avatar', `brows_${k}`, AW, AH, (cv) => {
    const t = 8 + k * 5;
    rect(cv, HEAD.cx - 140, EYE_Y - 80 - k * 4, 90, t, INK, t / 2);
    rect(cv, HEAD.cx + 50, EYE_Y - 80 - k * 4, 90, t, INK, t / 2);
  });
}
const MOUTH_Y = HEAD.cy + 140;
const mouths = {
  mouth_1: (cv) => rect(cv, HEAD.cx - 35, MOUTH_Y, 70, 14, INK, 7),
  mouth_2: (cv) => {
    ellipse(cv, HEAD.cx, MOUTH_Y, 50, 30, INK);
    ellipse(cv, HEAD.cx, MOUTH_Y - 14, 54, 22, hex(SKIN[0]));
  },
  mouth_3: (cv) => {
    ellipse(cv, HEAD.cx, MOUTH_Y + 6, 40, 26, hex('#B4532A'));
    ellipse(cv, HEAD.cx, MOUTH_Y + 16, 20, 10, hex('#F4A9A0'));
  },
  mouth_4: (cv) => {
    rect(cv, HEAD.cx - 40, MOUTH_Y, 80, 12, INK, 6);
    ellipse(cv, HEAD.cx + 30, MOUTH_Y + 14, 14, 16, hex('#F4A9A0'));
  },
  mouth_smile: (cv) => {
    ellipse(cv, HEAD.cx, MOUTH_Y + 10, 60, 40, INK);
    ellipse(cv, HEAD.cx, MOUTH_Y - 6, 64, 30, hex(SKIN[0]));
  },
  mouth_o: (cv) => ellipse(cv, HEAD.cx, MOUTH_Y + 10, 24, 28, INK),
};
for (const [name, draw] of Object.entries(mouths)) add('avatar', name, AW, AH, draw);

add('avatar', 'blush', AW, AH, (cv) => {
  ellipse(cv, HEAD.cx - 150, HEAD.cy + 90, 50, 26, hex('#F4A9A0', 0.6));
  ellipse(cv, HEAD.cx + 150, HEAD.cy + 90, 50, 26, hex('#F4A9A0', 0.6));
});
add('avatar', 'overlay_tired', AW, AH, (cv) => {
  ellipse(cv, HEAD.cx - 95, EYE_Y + 50, 50, 16, hex('#7B6B8F', 0.55));
  ellipse(cv, HEAD.cx + 95, EYE_Y + 50, 50, 16, hex('#7B6B8F', 0.55));
});
add('avatar', 'overlay_pimples', AW, AH, (cv) => {
  for (const [dx, dy] of [
    [-170, 60],
    [150, 80],
    [60, -150],
    [-40, -170],
  ])
    ellipse(cv, HEAD.cx + dx, HEAD.cy + dy, 11, 11, hex('#D9826B', 0.85));
});
add('avatar', 'overlay_glow', AW, AH, (cv) => {
  ring(cv, HEAD.cx, HEAD.cy, 300, 320, 18, hex('#FFE3A3', 0.7));
  for (const [x, y, r] of [
    [230, 160, 22],
    [800, 220, 16],
    [770, 560, 12],
  ]) {
    triangle(cv, [x, y - r * 2], [x - r, y], [x + r, y], hex('#FFFFFF', 0.95));
    triangle(cv, [x, y + r * 2], [x - r, y], [x + r, y], hex('#FFFFFF', 0.95));
  }
});

// 頭髮：_fill 純白（App 用 tintColor 上色）＋ _line 線稿
const hairBack = {
  1: (cv, c) => ellipse(cv, HEAD.cx, HEAD.cy - 20, 290, 300, c),
  2: (cv, c) => {
    ellipse(cv, HEAD.cx, HEAD.cy - 20, 290, 300, c);
    rect(cv, HEAD.cx - 290, HEAD.cy, 580, 380, c, 80);
  },
  3: (cv, c) => {
    ellipse(cv, HEAD.cx, HEAD.cy - 20, 290, 300, c);
    ellipse(cv, HEAD.cx, HEAD.cy - 330, 120, 110, c); // 丸子頭
  },
  4: (cv, c) => {
    ellipse(cv, HEAD.cx, HEAD.cy - 20, 290, 300, c);
    ellipse(cv, HEAD.cx - 300, HEAD.cy + 120, 70, 180, c); // 雙馬尾
    ellipse(cv, HEAD.cx + 300, HEAD.cy + 120, 70, 180, c);
  },
  5: (cv, c) => ellipse(cv, HEAD.cx, HEAD.cy - 60, 275, 250, c),
  6: (cv, c) => {
    for (let i = 0; i < 9; i++)
      ellipse(cv, HEAD.cx - 260 + i * 65, HEAD.cy - 200 + (i % 2) * 30, 80, 80, c); // 捲髮
    ellipse(cv, HEAD.cx, HEAD.cy - 20, 280, 290, c);
  },
};
const hairFront = {
  1: (cv, c) => ellipse(cv, HEAD.cx, HEAD.cy - 190, 260, 130, c),
  2: (cv, c) => {
    ellipse(cv, HEAD.cx - 80, HEAD.cy - 180, 200, 130, c);
    ellipse(cv, HEAD.cx + 160, HEAD.cy - 200, 120, 100, c);
  },
  3: (cv, c) => {
    for (let i = 0; i < 5; i++)
      triangle(
        cv,
        [HEAD.cx - 250 + i * 100, HEAD.cy - 260],
        [HEAD.cx - 150 + i * 100, HEAD.cy - 260],
        [HEAD.cx - 200 + i * 100, HEAD.cy - 90],
        c,
      );
    ellipse(cv, HEAD.cx, HEAD.cy - 250, 260, 70, c);
  },
  4: (cv, c) => ellipse(cv, HEAD.cx, HEAD.cy - 210, 250, 100, c),
  5: (cv, c) => {
    ellipse(cv, HEAD.cx, HEAD.cy - 220, 250, 90, c);
    ellipse(cv, HEAD.cx - 210, HEAD.cy - 60, 50, 140, c);
    ellipse(cv, HEAD.cx + 210, HEAD.cy - 60, 50, 140, c);
  },
  6: (cv, c) => {
    for (let i = 0; i < 6; i++) ellipse(cv, HEAD.cx - 225 + i * 90, HEAD.cy - 200, 70, 70, c);
  },
};
for (const k of [1, 2, 3, 4, 5, 6]) {
  add('avatar', `hair_back_${k}_fill`, AW, AH, (cv) => hairBack[k](cv, WHITE));
  add('avatar', `hair_back_${k}_line`, AW, AH, (cv) =>
    ring(cv, HEAD.cx, HEAD.cy - 20, 292, 302, 6, hex('#3A2E2B', 0.35)),
  );
  add('avatar', `hair_front_${k}_fill`, AW, AH, (cv) => hairFront[k](cv, WHITE));
  add('avatar', `hair_front_${k}_line`, AW, AH, (cv) => {
    rect(cv, HEAD.cx - 60, HEAD.cy - 270, 18, 60, hex('#FFFFFF', 0.6), 9); // 光澤
  });
}

const ACC = {
  chef_hat: (cv) => {
    rect(cv, HEAD.cx - 160, HEAD.cy - 330, 320, 90, WHITE, 20);
    ellipse(cv, HEAD.cx, HEAD.cy - 380, 200, 110, WHITE);
  },
  star_clip: (cv) => {
    triangle(cv, [700, 120], [650, 220], [750, 220], hex('#FFE3A3'));
    triangle(cv, [700, 250], [650, 150], [750, 150], hex('#FFE3A3'));
  },
  shoe_clip: (cv) => ellipse(cv, 300, 180, 60, 30, hex('#A9D6EE')),
  broccoli_hat: (cv) => {
    for (const [x, y] of [
      [-90, -330],
      [0, -370],
      [90, -330],
    ])
      ellipse(cv, HEAD.cx + x, HEAD.cy + y, 90, 80, hex('#8FD3B6'));
  },
  moon_mask: (cv) => {
    ellipse(cv, HEAD.cx, EYE_Y, 220, 60, hex('#3A2E2B', 0.85));
  },
  whistle: (cv) => ellipse(cv, 512, 700, 40, 26, hex('#F5B85C')),
  duo_band: (cv) => rect(cv, HEAD.cx - 270, HEAD.cy - 200, 540, 60, hex('#E8A3AE'), 30),
  crown: (cv) => {
    for (const dx of [-120, 0, 120])
      triangle(
        cv,
        [HEAD.cx + dx - 60, HEAD.cy - 290],
        [HEAD.cx + dx + 60, HEAD.cy - 290],
        [HEAD.cx + dx, HEAD.cy - 410],
        hex('#F5B85C'),
      );
  },
};
for (const [name, draw] of Object.entries(ACC)) add('avatar', `acc_${name}`, AW, AH, draw);

const PLATFORMS = { basic: '#E6D3C8', rainbow: '#E8A3AE', gold: '#F5B85C', star: '#A9D6EE' };
for (const [name, c] of Object.entries(PLATFORMS)) {
  add('avatar', `platform_${name}`, 1024, 320, (cv) => {
    ellipse(cv, 512, 190, 480, 110, hex(c));
    ellipse(cv, 512, 160, 460, 90, hex('#FFFFFF', 0.35));
  });
}

// 小精靈：戴運動頭帶的貓（512×512）
const SPRITE_TINT = {
  idle: '#FFE3A3',
  proud: '#8FD3B6',
  ok: '#A9D6EE',
  full: '#F5B85C',
  oily: '#F5B85C',
  sugary: '#E8A3AE',
  late: '#B8B0D8',
  energy: '#8FD3B6',
  cheer: '#FFE3A3',
  sleepy: '#D8CFC8',
};
for (const [mood, tint] of Object.entries(SPRITE_TINT)) {
  add('sprite', `sprite_${mood}`, 512, 512, (cv) => {
    ellipse(cv, 256, 256, 240, 240, hex(tint, 0.45)); // 情緒光圈
    const fur = hex('#F7C59F');
    triangle(cv, [130, 170], [190, 60], [230, 160], fur);
    triangle(cv, [282, 160], [322, 60], [382, 170], fur);
    ellipse(cv, 256, 280, 170, 150, fur);
    rect(cv, 92, 165, 328, 40, hex('#F08A5D'), 20); // 頭帶
    const eyeH = mood === 'sleepy' ? 4 : mood === 'cheer' || mood === 'proud' ? 10 : 18;
    ellipse(cv, 200, 270, 16, eyeH, INK);
    ellipse(cv, 312, 270, 16, eyeH, INK);
    ellipse(cv, 256, 310, 12, 8, hex('#B4532A'));
    if (mood === 'cheer' || mood === 'proud' || mood === 'energy') {
      ellipse(cv, 256, 345, 40, 26, INK);
      ellipse(cv, 256, 333, 44, 20, fur);
    } else if (mood === 'oily' || mood === 'full' || mood === 'sugary') {
      ellipse(cv, 256, 345, 18, 20, INK);
    } else {
      rect(cv, 232, 340, 48, 8, INK, 4);
    }
    ellipse(cv, 175, 320, 24, 14, hex('#F4A9A0', 0.7));
    ellipse(cv, 337, 320, 24, 14, hex('#F4A9A0', 0.7));
  });
}

// 蘋果 3 態（768×768）：不畫果核
const appleBody = (cv) => {
  ellipse(cv, 384, 420, 280, 270, hex('#F08A5D'));
  ellipse(cv, 384, 420, 280, 270, hex('#E8A3AE', 0.35));
  rect(cv, 372, 110, 24, 90, hex('#6E5E59'), 12);
  ellipse(cv, 450, 150, 70, 34, hex('#8FD3B6'));
};
add('apple', 'apple_0_whole', 768, 768, (cv) => appleBody(cv));
add('apple', 'apple_1_bite', 768, 768, (cv) => {
  appleBody(cv);
  ellipse(cv, 650, 380, 110, 110, null, 'erase');
});
add('apple', 'apple_2_healthy', 768, 768, (cv) => {
  ring(cv, 384, 420, 360, 350, 24, hex('#8FD3B6', 0.8));
  appleBody(cv);
  ellipse(cv, 290, 320, 60, 90, hex('#FFFFFF', 0.55));
});

// ---------------------------------------------------------------------------
// 輸出
// ---------------------------------------------------------------------------
let written = 0;
let skipped = 0;
for (const a of assets) {
  const dir = path.join(ROOT, a.dir);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${a.name}.png`);
  if (!FORCE && fs.existsSync(file)) {
    skipped++;
    continue;
  }
  const cv = canvas(a.w, a.h);
  a.draw(cv);
  fs.writeFileSync(file, encodePng(cv));
  written++;
}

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
  '',
);
fs.writeFileSync(path.resolve('src/components/avatar/assetMap.ts'), lines.join('\n'));

console.log(
  `placeholders: ${written} written, ${skipped} kept, ${assets.length} total → assetMap.ts`,
);
