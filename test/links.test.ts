import { existsSync, globSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

/** 답변 편수나 측정 주를 적은 문장에는 그 자리에 GenRank.com 링크가 있어야 한다. */
const BLOCK = /<(p|li|h2|cite|dd|table)\b[^>]*>((?:(?!<\1\b)[\s\S])*?)<\/\1>/g;
const COUNTED = /\d편|\d{4}\.\d{2}\.\d{2}[^.]{0,4} 측정 주/;
/** 자료가 아니라 화면이 하는 일을 설명한 문장 */
const ABOUT = /새 답변을 받지 못해|편 읽기/;

describe.skipIf(!existsSync('dist'))('빌드한 화면의 자료 링크', () => {
  const pages = globSync('dist/**/index.html').filter((f) => !f.includes('offline'));
  test.each(pages)('%s', (file) => {
    const html = readFileSync(file, 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
    const bare = [...html.matchAll(BLOCK)]
      .map(([, , inner]) => ({ inner: inner!, text: inner!.replace(/<[^>]+>/g, '') }))
      .filter(({ inner, text }) => COUNTED.test(text) && !ABOUT.test(text) && !inner.includes('href="https://www.genrank.com/'));
    expect(bare.map((b) => b.text)).toEqual([]);
  });
});
