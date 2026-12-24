import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

/** README 에 옮겨 적은 코드가 실제 파일과 어긋나지 않게 한다. */
const readme = readFileSync('README.md', 'utf8');
const blocks = [...readme.matchAll(/`((?:src|test)\/[^`]+)`\]\([^)]+\)[^\n]*\n\n```\w+\n([\s\S]*?)```/g)].map(([, file, code]) => ({ file: file!, lines: code!.split('\n').filter((l) => l.trim()) }));

test('README 에 옮긴 코드가 있다', () => expect(blocks.length).toBeGreaterThanOrEqual(8));
test.each(blocks)('$file', ({ file, lines }) => {
  const source = readFileSync(file, 'utf8');
  for (const line of lines) expect(source).toContain(line.trim());
});
