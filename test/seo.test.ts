import { existsSync, readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { describe, expect, test } from 'vitest';
import { questions, views } from '../src/lib/site.ts';

const read = (file: string) => readFileSync(file, 'utf8');
const pages = [
  { path: '/', slug: 'home', name: '' },
  { path: '/kijun/', slug: 'kijun', name: '' },
  { path: '/san/', slug: 'san', name: '산 및 등산로' },
  ...views.map(({ url, course, mountain }) => ({ path: url, slug: course.slug, name: `${mountain.name} ${course.name}` })),
  ...questions.map(({ slug, text }) => ({ path: `/jilmun/${slug}/`, slug, name: text })),
];

function dimensions(data: Buffer, width: number, height = width) {
  const png = PNG.sync.read(data);
  expect([png.width, png.height]).toEqual([width, height]);
}

test('아이콘 크기와 매니페스트', () => {
  const ico = readFileSync('public/favicon.ico');
  expect(ico.readUInt16LE(4)).toBe(3);
  for (const [i, size] of [16, 32, 48].entries()) {
    const entry = 6 + 16 * i;
    const start = ico.readUInt32LE(entry + 12);
    expect([ico[entry], ico[entry + 1]]).toEqual([size, size]);
    dimensions(ico.subarray(start, start + ico.readUInt32LE(entry + 8)), size);
  }
  dimensions(readFileSync('public/apple-touch-icon.png'), 180);
  const manifest = JSON.parse(read('public/site.webmanifest'));
  expect(manifest.short_name).toBe('해거름');
  expect(manifest.theme_color).toBe('#cfe2e4');
  expect(manifest.icons).toMatchObject([
    { sizes: '192x192' }, { sizes: '512x512' }, { sizes: '512x512', purpose: 'maskable' },
  ]);
  for (const icon of manifest.icons) dimensions(readFileSync('public' + icon.src), parseInt(icon.sizes));
});

test.each(pages)('$slug 공유 그림 크기와 용량', ({ slug }) => {
  const data = readFileSync(`public/og/${slug}.png`);
  expect(data.length).toBeLessThanOrEqual(300000);
  dimensions(data, 1200, 630);
});

describe.skipIf(!existsSync('dist'))('빌드한 검색 정보', () => {
  const html = (path: string) => read(`dist${path}index.html`);
  const canonical = (s: string) => s.match(/<link rel="canonical" href="([^"]+)"/)![1]!;
  const base = () => canonical(html('/'));
  const meta = (s: string, key: string) => s.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]+)"`))?.[1];
  const ld = (s: string) => JSON.parse(s.match(/<script type="application\/ld\+json">(.+?)<\/script>/)![1]!);

  test('robots와 사이트맵에 같은 주소를 쓰고 공개할 32쪽만 실어요', () => {
    expect(pages).toHaveLength(32);
    expect(read('dist/robots.txt').trim()).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${base()}sitemap-index.xml`);
    expect(read('dist/sitemap-index.xml')).toContain(`<loc>${base()}sitemap-0.xml</loc>`);
    const urls = [...read('dist/sitemap-0.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(urls.sort()).toEqual(pages.map(({ path }) => new URL(path, base()).href).sort());
    for (const s of [read('dist/404.html'), html('/offline/')]) expect(meta(s, 'robots')).toBe('noindex');
  });

  test('제목과 설명이 쪽마다 달라요', () => {
    const all = [...pages.map(({ path }) => html(path)), read('dist/404.html'), html('/offline/')];
    const titles = all.map((s) => s.match(/<title>(.*?)<\/title>/)![1]!);
    const descriptions = all.map((s) => meta(s, 'description')!);
    expect(new Set(titles).size).toBe(all.length);
    expect(new Set(descriptions).size).toBe(all.length);
    for (const t of titles) expect(t.length).to.be.within(1, 60);
    for (const d of descriptions) expect(d.length).to.be.within(80, 150);
  });

  test.each(pages)('$path 공유 정보와 구조화 자료', ({ path, slug, name }) => {
    const s = html(path);
    const url = new URL(path, base()).href;
    expect(canonical(s)).toBe(url);
    expect(meta(s, 'robots')).not.toBe('noindex');
    expect(meta(s, 'og:url')).toBe(url);
    expect(meta(s, 'og:image:type')).toBe('image/png');
    expect(meta(s, 'og:image:width')).toBe('1200');
    expect(meta(s, 'og:image:height')).toBe('630');
    expect(meta(s, 'twitter:card')).toBe('summary_large_image');
    for (const key of ['og', 'twitter']) {
      expect(meta(s, key + ':image')).toBe(`${base()}og/${slug}.png`);
      expect(meta(s, key + ':image:alt')).toBeTruthy();
      expect(meta(s, key + ':title')).toBe(s.match(/<title>(.*?)<\/title>/)![1]);
      expect(meta(s, key + ':description')).toBe(meta(s, 'description'));
    }
    expect(meta(s, 'theme-color')).toBe('#cfe2e4');
    expect(meta(s, 'apple-mobile-web-app-title')).toBe('해거름');
    for (const file of ['icon.svg', 'favicon.ico', 'apple-touch-icon.png', 'site.webmanifest']) expect(s).toContain(`href="/${file}"`);
    if (path === '/') expect(ld(s)['@graph']).toMatchObject([{ '@type': 'WebSite', url }, { '@type': 'WebApplication', url }]);
    if (name) expect(ld(s)).toMatchObject({
      '@type': 'BreadcrumbList',
      itemListElement: [{ position: 1, item: base(), name: '해거름' }, { position: 2, item: url, name }],
    });
    if (name || path === '/') expect(JSON.stringify(ld(s))).not.toMatch(/aggregateRating|review|offers/i);
  });
});
