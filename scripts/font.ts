import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import subsetFont from 'subset-font';

/** 만들어진 화면과 스크립트에 나오는 글자만 남겨 글꼴을 줄인다. */
const chars = new Set(Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)));
for (const f of await readdir('dist', { recursive: true })) {
  if (/\.(html|js)$/.test(f)) for (const ch of await readFile(join('dist', f), 'utf8')) if (ch > '~') chars.add(ch);
}
const out = await subsetFont(await readFile('public/fonts/ws-full.woff2'), [...chars].join(''), { targetFormat: 'woff2' });
await writeFile('dist/fonts/ws.woff2', out);
await rm('dist/fonts/ws-full.woff2', { force: true });
console.log(`글꼴 ${chars.size}자, ${(out.length / 1024).toFixed(0)}KB`);
