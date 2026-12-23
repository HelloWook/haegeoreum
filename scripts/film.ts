import { mkdir, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { chromium, type Page } from 'playwright';

/** 시연 영상을 찍는다. 미리보기 서버(4321)와 ffmpeg가 있어야 한다: node scripts/film.ts <나올 파일.mp4> */
const out = process.argv[2] ?? '.cache/film.mp4';
const BASE = process.env.BASE ?? 'http://localhost:4321';
const FPS = 24;
const dir = '.cache/film';
const SIZE = { width: 1600, height: 900 };

type Shot = { name: string; path: string; caption: string; seconds: number; act?: (p: Page, t: number) => Promise<void> };
const now = (p: Page, m: number) => p.evaluate((v) => (window as unknown as { haegeoreum: { setNow(n: number): void } }).haegeoreum.setNow(v), m);
const to = (p: Page, selector: string, t: number) =>
  p.evaluate(([s, k]) => {
    const w = window as unknown as { from?: number };
    w.from ??= scrollY;
    const end = document.querySelector(s as string)!.getBoundingClientRect().top + scrollY - 40;
    scrollTo({ top: w.from + (end - w.from) * (k as number), behavior: 'instant' });
  }, [selector, t] as const);
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const once = (f: (p: Page) => Promise<unknown>, at: number) => {
  let done = false;
  return async (p: Page, t: number) => {
    if (!done && t >= at) {
      done = true;
      await f(p);
    }
  };
};

const shots: Shot[] = [
  { name: 'a', path: '/', caption: 'AI가 추천한 산, 몇 시에는 나서야 어두워지기 전에 내려올까요', seconds: 5 },
  { name: 'b', path: '/', caption: '하루를 돌리면 산 그늘이 등산로를 덮어 와요. 실제 지형과 그날의 태양으로 셈했어요', seconds: 9, act: (p, t) => now(p, 600 + 450 * ease(t)) },
  { name: 'c', path: '/san/jirisan-jungsanri/', caption: 'GenRank.com에 모인 AI 답변의 걷는 시간을 그대로 믿고 나서면 이렇게 돼요', seconds: 7, act: once((p) => p.evaluate(() => (document.querySelector('.heard [data-try]:not([hidden])') as HTMLElement | null)?.click()), 0.4) },
  { name: 'd', path: '/', caption: '걸음과 길 상태를 바꾸면 알람, 돌아설 시각, 도착 시각이 함께 바뀌어요', seconds: 8, act: (() => {
    const snow = once((p) => p.locator('input[name=snow][value="1"]').check({ force: true }), 0.55);
    return async (p: Page, t: number) => {
      if (t < 0.35) await to(p, '#alarm', ease(t / 0.35));
      await snow(p, t);
    };
  })() },
  { name: 'e', path: '/', caption: '늦잠을 잤다면, 아직 갈 수 있는 산부터 고르세요', seconds: 6, act: async (p, t) => { if (t < 0.5) await to(p, '#sigak', ease(t / 0.5)); } },
];

await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(
  shots.map(async (shot) => {
    const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1.2 });
    await page.goto(`${BASE}${shot.path}?shot`);
    await page.waitForSelector('[data-ready], [data-fallback]', { state: 'attached' });
    await page.evaluate((text) => {
      const p = document.createElement('p');
      p.textContent = text;
      p.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99;background:#16241f;color:#f5f7f3;padding:15px 40px;font-size:23px;font-weight:600;text-align:center;letter-spacing:-.02em';
      document.body.append(p);
    }, shot.caption);
    const frames = shot.seconds * FPS;
    for (let i = 0; i < frames; i++) {
      await shot.act?.(page, i / (frames - 1));
      await page.screenshot({ path: `${dir}/${shot.name}-${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
      if (!shot.act) {
        const last = await page.screenshot({ type: 'jpeg', quality: 92 });
        for (let k = i + 1; k < frames; k++) await writeFile(`${dir}/${shot.name}-${String(k).padStart(4, '0')}.jpg`, last);
        break;
      }
    }
    await page.close();
  }),
);
await browser.close();
const parts = shots.flatMap((s) => ['-framerate', String(FPS), '-i', `${dir}/${s.name}-%04d.jpg`]);
execFileSync('ffmpeg', ['-v', 'error', '-y', ...parts, '-filter_complex', `${shots.map((_, i) => `[${i}:v]`).join('')}concat=n=${shots.length}:v=1,format=yuv420p`, '-c:v', 'libx264', '-crf', '19', '-movflags', '+faststart', out]);
await rm(dir, { recursive: true, force: true });
console.log(out);
