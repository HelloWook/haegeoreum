/**
 * 휴대폰 너비에서 모든 화면을 열어 넘침, 누르는 자리, 글자 크기, 대비를 잰다.
 * npm run build && npx astro preview --port 4330 을 띄워 두고 npm run phone 으로 돌린다.
 */
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BASE ?? 'http://localhost:4330';
const WIDTHS = [320, 360, 390, 430];
const paths = [...readFileSync('dist/sitemap-0.xml', 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
const jobs = WIDTHS.flatMap((width) => paths.map((path) => ({ width, path })));
const total = jobs.length;
const least = { tap: Infinity, font: Infinity, contrast: Infinity };
const bad: string[] = [];

const browser = await chromium.launch();
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let job; (job = jobs.pop()); ) {
    const page = await browser.newPage({ viewport: { width: job.width, height: 844 }, reducedMotion: 'reduce' });
    await page.goto(BASE + job.path);
    await page.waitForTimeout(300);
    const seen = await page.evaluate(() => {
      const shown = (e: Element) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest('.sr, .skip, svg, [aria-hidden="true"], .model');
      const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
      const lum = (c: number[]) => {
        const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const behind = (e: Element | null): number[] | null => {
        for (; e; e = e.parentElement) {
          const s = getComputedStyle(e);
          if (s.backgroundImage !== 'none') return null;
          const c = rgb(s.backgroundColor);
          if (s.backgroundColor.startsWith('rgb') && (c[3] ?? 1) === 1) return c;
        }
        return [255, 255, 255];
      };
      const taps = [...document.querySelectorAll('a[href], button, summary, select, input:not([type=range])')].filter(shown).map((e) => {
        const box = (e.matches('.seg input') ? e.parentElement! : e).getBoundingClientRect();
        return { size: Math.min(box.height, box.width), name: `${e.tagName} ${(e.textContent || e.id).trim().slice(0, 24)}` };
      }).filter((t) => t.size > 0);
      const texts = [...document.querySelectorAll('body *')].filter((e) => shown(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())).map((e) => {
        const s = getComputedStyle(e);
        const back = behind(e);
        const front = rgb(s.color);
        const [hi, lo] = back ? [lum(front), lum(back)].sort((a, b) => b - a) as [number, number] : [1, 0];
        return { font: parseFloat(s.fontSize), contrast: s.color.startsWith('rgb') && !e.closest(':disabled') ? (hi + 0.05) / (lo + 0.05) : 21, name: `${e.tagName}.${e.className} ${e.textContent!.trim().slice(0, 24)}` };
      }).filter((t) => t.font > 0);
      const min = <T,>(list: T[], by: (x: T) => number) => list.reduce((a, b) => (by(b) < by(a) ? b : a));
      return { over: document.documentElement.scrollWidth - innerWidth, tap: min(taps, (t) => t.size), font: min(texts, (t) => t.font), contrast: min(texts, (t) => t.contrast) };
    });
    least.tap = Math.min(least.tap, seen.tap.size);
    least.font = Math.min(least.font, seen.font.font);
    least.contrast = Math.min(least.contrast, seen.contrast.contrast);
    const at = `${job.width}px ${job.path}`;
    if (seen.over > 0) bad.push(`${at} 옆으로 ${seen.over}px 넘침`);
    if (seen.tap.size < 24) bad.push(`${at} 누르는 자리 ${seen.tap.size.toFixed(0)}px: ${seen.tap.name}`);
    if (seen.font.font < 13) bad.push(`${at} 글자 ${seen.font.font}px: ${seen.font.name}`);
    if (seen.contrast.contrast < 4.5) bad.push(`${at} 대비 ${seen.contrast.contrast.toFixed(2)}: ${seen.contrast.name}`);
    await page.close();
  }
}));
await browser.close();
console.log(`${paths.length}쪽을 ${WIDTHS.join(', ')}px에서 ${total}번 열었어요. 가장 작은 누르는 자리 ${least.tap.toFixed(0)}px, 글자 ${least.font}px, 대비 ${least.contrast.toFixed(2)}:1`);
if (bad.length) {
  console.log([...new Set(bad)].join('\n'));
  process.exit(1);
}
