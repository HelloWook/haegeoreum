import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

/** README 에 옮겨 적은 코드가 실제 파일과 어긋나지 않게 한다. */
const readme = readFileSync('README.md', 'utf8');
const blocks = [...readme.matchAll(/`((?:src|test)\/[^`]+)`\]\([^)]+\)[^\n]*\n\n```\w+\n([\s\S]*?)```/g)].map(([, file, code]) => ({ file: file!, lines: code!.split('\n').filter((l) => l.trim()) }));

test('README 에 옮긴 코드가 있다', () => expect(blocks.length).toBeGreaterThanOrEqual(2));
test('실행 방법과 API, 오류 화면이 앞쪽에 있다', () => {
  for (const title of ['## 실행', '## 사용한 GenRank.com API', '## 비었거나 늦거나 실패했을 때']) expect(readme.slice(0, 2500)).toContain(title);
  expect(readme.length).toBeLessThan(6000);
});
test.each(blocks)('$file', ({ file, lines }) => {
  const source = readFileSync(file, 'utf8');
  for (const line of lines) expect(source).toContain(line.trim());
});
