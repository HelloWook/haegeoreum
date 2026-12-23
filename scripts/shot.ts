import { chromium } from 'playwright';

/** node scripts/shot.ts <폴더> <이름:경로:너비x높이[:시각][:full]>... */
const [out, ...jobs] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(
  jobs.map(async (job) => {
    const [name, path, size, at, full] = job.split(':') as [string, string, string, string?, string?];
    const [width, height] = size.split('x').map(Number) as [number, number];
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 600 && full !== 'full' ? 2 : 1 });
    page.on('console', (m) => m.type() === 'error' && console.log(name, m.text().slice(0, 600)));
    page.on('pageerror', (e) => console.log(name, e.message.slice(0, 600)));
    await page.goto(`${process.env.BASE ?? 'http://localhost:4321'}${path}${path.includes('?') ? '&' : '?'}shot`);
    await page.waitForSelector('[data-ready], [data-fallback]', { timeout: 6000, state: 'attached' }).catch(() => console.log(name, '모형 없음'));
    if (at) await page.evaluate((t) => (window as unknown as { haegeoreum: { setNow(n: number): void } }).haegeoreum.setNow(t), Number(at));
    await page.waitForTimeout(350);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 0) console.log(name, `가로 넘침 ${wide}px`);
    await page.screenshot({ path: `${out}/${name}.png`, fullPage: full === 'full' });
  }),
);
await browser.close();
