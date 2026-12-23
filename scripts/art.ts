import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { courses, mountains } from '../data/courses.ts';
import { questions, views } from '../src/lib/site.ts';

/** 미리보기 서버(4321)를 띄운 채 돌린다. 모형 정지 그림과 공유 그림을 public 에 적는다. 코스를 적으면 그 코스만 그린다. */
const BASE = process.env.BASE ?? 'http://localhost:4321';
await Promise.all(['public/model', 'public/og'].map((d) => mkdir(d, { recursive: true })));
const font = (await readFile('public/fonts/ws-full.woff2')).toString('base64');
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });

type Api = { haegeoreum: { setNow(n: number): void; image(): string } };
const shoot = async (slug: string) => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/san/${slug}/?shot&d=2027-01-09`);
  await page.addStyleTag({ content: '.model{position:fixed!important;inset:0!important;width:1200px!important;height:840px!important;margin:0!important}' });
  await page.waitForSelector('[data-ready]', { state: 'attached' });
  await page.waitForTimeout(200);
  const [day, late] = await page.evaluate(() => {
    const h = (window as unknown as Api).haegeoreum;
    h.setNow(14 * 60);
    const a = h.image();
    h.setNow(15 * 60 + 50);
    return [a, h.image()];
  });
  await page.close();
  await writeFile(`public/model/${slug}.webp`, Buffer.from(day!.split(',')[1]!, 'base64'));
  return late!;
};

const card = async (file: string, title: string, sub: string, model: string) => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<style>@font-face{font-family:W;src:url(data:font/woff2;base64,${font});font-weight:400 1000}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#f0cd9e;color:#16241f;font-family:W;overflow:hidden;position:relative}
img{position:absolute;right:-60px;top:20px;width:860px}b{position:absolute;left:64px;top:54px;font-size:34px;font-weight:820;letter-spacing:-.03em}
h1{position:absolute;left:64px;top:128px;font-size:84px;line-height:1.08;font-weight:780;letter-spacing:-.05em;white-space:pre-line;max-width:470px;word-break:keep-all;text-wrap:balance}
p{position:absolute;left:64px;bottom:58px;font-size:31px;font-weight:600;letter-spacing:-.02em;line-height:1.4;white-space:pre-line}</style>
<img src="${model}"><b>해거름</b><h1>${title}</h1><p>${sub}</p>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(120);
  await page.screenshot({ path: `public/og/${file}.png` });
  await page.close();
};

const only = process.argv.slice(2);
const queue = courses.filter((c) => !only.length || only.includes(c.slug));
const lateBySlug = new Map<string, string>();
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const late = await shoot(c.slug);
      lateBySlug.set(c.slug, late);
      const m = mountains.find((x) => x.slug === c!.mountain)!;
      await card(c.slug, m.name, `${c.name}\n해 지기 전에 내려오려면 몇 시에 나설까`, late);
      if (c.slug === 'taebaeksan-yuilsa') await card('home', '그 산,\n몇 시에\n나설까', 'AI가 추천한 산, 해 지기 전에 내려오기', late);
    }
  }),
);
// 질문마다 그 질문에서 많이 나온 산을 하나씩, 서로 겹치지 않게 놓는다.
const used = new Set<string>();
for (const q of only.length ? [] : questions) {
  const top = q.mountains.map((m) => views.find((v) => v.mountain.slug === m.slug)!).find((v) => !used.has(v.course.slug)) ?? views[0]!;
  used.add(top.course.slug);
  await card(q.slug, q.short, `AI가 권한 산, 늦어도 몇 시에 나설까`, lateBySlug.get(top.course.slug)!);
}
await browser.close();
