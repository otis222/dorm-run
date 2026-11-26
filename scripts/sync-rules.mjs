// 把 src/domain/rules.ts 複製到 supabase/functions/_shared/rules.ts（Edge Function 用同一份規則）。
// rules.ts 必須零 import，否則 Deno 端會壞掉；這裡會檢查。
import fs from 'node:fs';
import path from 'node:path';

const src = path.resolve('src/domain/rules.ts');
const dest = path.resolve('supabase/functions/_shared/rules.ts');
const code = fs.readFileSync(src, 'utf8');

if (/^\s*import\s/m.test(code) || /\brequire\(/.test(code)) {
  console.error('sync:rules 失敗：src/domain/rules.ts 不可有 import／require。');
  process.exit(1);
}

const header = '// ⚠️ 自動產生，請勿手改。來源：src/domain/rules.ts（npm run sync:rules）\n\n';
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, header + code);
console.log('synced →', path.relative(process.cwd(), dest));
