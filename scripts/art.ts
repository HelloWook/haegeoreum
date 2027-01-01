import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { courses, mountains } from '../data/courses.ts';
import { questions, views } from '../src/lib/site.ts';

/** node scripts/art.ts [코스 이름]으로 공유 그림을 만들어요. --models를 붙일 때만 4351 서버에서 모형도 새로 받아요. */
const BASE = process.env.BASE ?? 'http://localhost:4351';
await Promise.all(['public/model', 'public/stand', 'public/og'].map((d) => mkdir(d, { recursive: true })));
const font = (await readFile('public/fonts/ws-full.woff2')).toString('base64');
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });

type Api = { haegeoreum: { setNow(n: number): void; image(): string } };
const shoot = async (slug: string) => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/san/${slug}/?shot&d=2027-01-09`);
  await page.addStyleTag({ content: '.model{position:fixed!important;inset:0!important;width:1200px!important;height:840px!important;margin:0!important}' });
  await page.waitForSelector('[data-ready]', { state: 'attached' });
  await page.waitForTimeout(200);
  const day = await page.evaluate(() => {
    const h = (window as unknown as Api).haegeoreum;
    h.setNow(14 * 60);
    return h.image();
  });
  await page.close();
  await writeFile(`public/model/${slug}.webp`, Buffer.from(day.split(',')[1]!, 'base64'));
};

/** 해 질 때 서 있을 자리의 눈높이 그림 */
const shootStand = async (slug: string) => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/san/${slug}/?shot&d=2027-01-09`);
  await page.addStyleTag({ content: '.standview{position:fixed!important;inset:0!important;width:1200px!important;height:760px!important;min-height:0!important;z-index:9}.standview .flag{display:none}' });
  await page.waitForSelector('#standview[data-ready]', { state: 'attached' });
  await page.waitForTimeout(300);
  await writeFile(`public/stand/${slug}.webp`, await sharp(await page.locator('#standview').screenshot()).webp({ quality: 82 }).toBuffer());
  await page.close();
};

/** 그 자리의 그림 위에 글을 얹은 공유 그림 */
const duskCard = async (file: string, small: string, title: string, slug: string) => {
  const view = await readFile(`public/stand/${slug}.webp`, 'base64');
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<style>
@font-face{font-family:W;src:url(data:font/woff2;base64,${font});font-weight:400 1000}
*{margin:0}body{color:#f5f7f3;font-family:W;letter-spacing:-.04em;overflow:hidden}
img{position:absolute;width:1200px;left:0;top:0}
main{position:absolute;left:58px;top:38px;white-space:nowrap}
b{font-size:34px;font-weight:850}p{font-size:42px;font-weight:620;margin-top:14px}
h1{font-size:86px;letter-spacing:-.055em;line-height:1.15;font-weight:800}
</style><img src="data:image/webp;base64,${view}"><main><b>해거름</b><p>${small}</p><h1>${title}</h1></main>`);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await document.images[0]!.decode();
  });
  const png = await sharp(await page.screenshot()).png({ palette: true, dither: 0 }).toBuffer();
  if (png.length > 300000) throw new Error(`${file} ${png.length}`);
  await writeFile(`public/og/${file}.png`, png);
  await page.close();
};

const card = async (file: string, title: string, detail: string, line: string, slug: string) => {
  const model = await readFile(`public/model/${slug}.webp`, 'base64');
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<style>
@font-face{font-family:W;src:url(data:font/woff2;base64,${font});font-weight:400 1000}
*{margin:0}body{background:#cfe2e4;color:#16241f;font:700 40px W;letter-spacing:-.04em;overflow:hidden}
img{position:absolute;width:835px;right:-95px;top:66px}
aside{position:absolute;right:132px;top:61px;width:214px;height:214px;background:#ffc52e;border-radius:50%}
main{position:absolute;left:62px;top:48px;white-space:nowrap}
b{font-size:36px;font-weight:850}
h1{margin:85px 0 10px;font-size:${title.length > 6 ? 69 : title.length > 4 ? 88 : 118}px;letter-spacing:-.055em;line-height:1.12;font-weight:830}
p{font-size:53px;font-weight:650}
footer{position:absolute;bottom:60px;left:62px;font-size:45px;line-height:1.28;white-space:pre}
</style><aside></aside><img src="data:image/webp;base64,${model}">
<main><b>해거름</b><h1>${title}</h1><p>${detail}</p></main><footer>${line}</footer>`);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await document.images[0]!.decode();
  });
  const png = await sharp(await page.screenshot()).png({ palette: true, dither: 0 }).toBuffer();
  if (png.length > 300000) throw new Error(file);
  await writeFile(`public/og/${file}.png`, png);
  await page.close();
};

const only = process.argv.slice(2).filter((arg) => arg !== '--models');
try {
  for (const c of courses) {
    if (only.length && !only.includes(c.slug)) continue;
    if (process.argv.includes('--models')) await Promise.all([shoot(c.slug), shootStand(c.slug)]);
    const mountain = mountains.find((m) => m.slug === c.mountain)!;
    await duskCard(c.slug, `${mountain.name} ${c.name}`, '해 질 때 서 있을 자리', c.slug);
  }
  if (!only.length) {
    await duskCard('home', 'AI 말만 믿고 산에 가면', '해 질 때 여기 서 있어요', 'jirisan-jungsanri');
    await card('san', '산 고르기', `AI가 추천한 ${mountains.length}곳`, '늦게 나서도 되는\n산부터 골라 보세요', 'seoraksan-osaek');
    await duskCard('kijun', '해 질 때 서 있을 자리', '이렇게 계산해요', 'seoraksan-osaek');
    const used = new Set<string>();
    for (const q of questions) {
      const top = q.mountains.map((m) => views.find((v) => v.mountain.slug === m.slug))
        .find((v) => v && !used.has(v.course.slug)) ?? views[0]!;
      used.add(top.course.slug);
      await duskCard(q.slug, `AI가 추천한 산, ${q.short}`, '해 질 때 서 있을 자리', top.course.slug);
    }
  }
} finally {
  await browser.close();
}
