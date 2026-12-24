import { existsSync, globSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const css = readFileSync('src/styles/main.css', 'utf8');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, name, body]) => ({ name: name!.trim(), body: body! }));

describe('화면에 쓰지 않기로 한 꾸밈', () => {
  test('색이 번지는 그라데이션이 없다. 낮과 밤을 가르는 막대만 두 색을 한 점에서 자른다', () => {
    const soft = [...css.matchAll(/[a-z-]*gradient\((?:[^()]|\([^()]*\))*\)/g)].map(([g]) => g).filter((g) => !g.startsWith('repeating') && !(g.match(/var\(--set\)/g)?.length === 2));
    expect(soft).toEqual([]);
    expect(css).not.toMatch(/background-clip:\s*text/);
  });
  test('유리 상자와 떠 있는 카드가 없다', () => {
    expect(css).not.toMatch(/backdrop-filter|filter:\s*blur/);
    for (const { name, body } of rules) if (/box-shadow/.test(body)) expect(name).toMatch(/needle/);
  });
  test('한쪽에만 색 띠를 두른 상자가 없다', () => {
    for (const { name, body } of rules) {
      if (/border-(left|inline-start):\s*[3-9]px/.test(body)) expect(name).toBe('');
    }
  });
  test.skipIf(!existsSync('dist'))('이모지가 없다', () => {
    for (const f of globSync('dist/**/index.html')) expect(readFileSync(f, 'utf8').match(/\p{Extended_Pictographic}/gu)?.filter((c) => c !== '©') ?? []).toEqual([]);
  });
});
