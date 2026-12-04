// 產生 Backdrop 用的顆粒紋（128×128 可平鋪的灰階雜訊，透明 PNG）
// 用法：node scripts/gen-grain.mjs → assets/ui/grain.png
import { writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

const SIZE = 128;
const png = new PNG({ width: SIZE, height: SIZE });

// 固定種子，每次產生的圖一樣（git 才不會一直變）
let seed = 20261204;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

for (let i = 0; i < SIZE * SIZE; i++) {
  const v = rand();
  const light = v > 0.5;
  png.data[i * 4] = light ? 255 : 40;
  png.data[i * 4 + 1] = light ? 255 : 30;
  png.data[i * 4 + 2] = light ? 255 : 50;
  // 大部分像素幾乎透明，少數比較明顯 → 細細的底片顆粒
  png.data[i * 4 + 3] = Math.round(Math.abs(v - 0.5) * 2 * 90);
}

writeFileSync(new URL('../assets/ui/grain.png', import.meta.url), PNG.sync.write(png));
console.log('assets/ui/grain.png');
