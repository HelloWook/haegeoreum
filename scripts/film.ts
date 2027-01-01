import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { chromium, type Frame } from 'playwright';

/** 시연 영상을 찍는다. 미리보기 서버(4321)와 ffmpeg가 있어야 한다: node scripts/film.ts <나올 파일.mp4> */
const out = process.argv[2] ?? '.cache/film.mp4';
const BASE = process.env.BASE ?? 'http://localhost:4321';
const FPS = 24;
const dir = '.cache/film';
const SIZE = { width: 1600, height: 900 };

/** phone 이면 왼쪽에 큰 자막, 오른쪽에 휴대폰 크기 화면을 놓는다. moving 이면 시계를 멈추고 act 에서 한 장면씩 흘린다. */
type Shot = { name: string; path: string; caption: string; seconds: number; phone?: true; moving?: true; act?: (f: Frame, t: number) => Promise<void> };
const to = (f: Frame, selector: string, t: number, gap = 40) =>
  f.evaluate(([s, k, g]) => {
    const w = window as unknown as Record<string, number>;
    const from = (w[`from${s}`] ??= scrollY);
    const end = document.querySelector(s as string)!.getBoundingClientRect().top + scrollY - (g as number);
    scrollTo({ top: from + (end - from) * (k as number), behavior: 'instant' });
  }, [selector, t, gap] as const);
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const part = (t: number, a: number, b: number) => ease(Math.max(0, Math.min(1, (t - a) / (b - a))));
const once = (f: (p: Frame) => Promise<unknown>, at: number) => {
  let done = false;
  return async (p: Frame, t: number) => {
    if (!done && t >= at) {
      done = true;
      await f(p);
    }
  };
};
const all = (...steps: ((f: Frame, t: number) => Promise<unknown>)[]) => async (f: Frame, t: number) => {
  for (const s of steps) await s(f, t);
};

const shots: Shot[] = [
  { name: 'a', phone: true, path: '/', caption: 'AI 말만 믿고\n산에 가면 해 질 때\n여기 서 있어요', seconds: 5 },
  { name: 'b', phone: true, moving: true, path: '/', caption: '불을 켜고\n남은 산길을 끝까지\n내려가 보세요', seconds: 13, act: all(once((f) => f.locator('#godown').click(), 0.06), (f) => f.page().clock.runFor(54)) },
  { name: 'c', phone: true, path: '/', caption: '일찍 나섰다면\n볕이 들었을\n같은 자리예요', seconds: 5, act: once((f) => f.locator('[data-bright="1"]').click(), 0.25) },
  { name: 'd', path: '/', caption: '나서는 시각을 옮기면 해 질 때 서 있는 자리도 옮겨 가요', seconds: 7, act: (f, t) => f.locator('#leave').fill(String(595 + Math.round((part(t, 0.1, 0.5) * 180 - part(t, 0.55, 0.95) * 240) / 5) * 5)) },
  { name: 'h', path: '/', caption: 'AI가 적은 시간을 모두 믿어 봤더니, 이 산길들에서는 산속에서 해가 졌어요', seconds: 8, act: (f, t) => to(f, '#jari', part(t, 0, 0.3), 0) },
  { name: 'g', path: '/', caption: '입산 마감이 몇 시인지 적은 답은 한 편도 없었어요', seconds: 5, act: (f, t) => to(f, '#magam', part(t, 0, 0.35), 0) },
  { name: 'i', phone: true, path: '/', caption: '걸음과 길 상태를\n바꾸면 출발 시각을\n다시 계산해요', seconds: 6, act: all(
    once((f) => f.locator('#cond summary').click(), 0.12),
    once((f) => f.locator('input[value=slow]').check(), 0.38),
    once((f) => f.locator('input[name=snow][value="0"]').check(), 0.7),
  ) },
  { name: 'e', phone: true, path: '/', caption: '집에서 가는 시간을 고르면\n일어날 때부터 돌아설 때까지\n알람이 돼요', seconds: 9, act: all(
    once((f) => to(f, '#travel', 1, 330), 0),
    once((f) => f.locator('#travel').selectOption('90'), 0.18),
    (f, t) => (t > 0.3 ? to(f, '#planhead', part(t, 0.3, 0.5), 30) : Promise.resolve()),
    once((f) => f.locator('#ics').click(), 0.7),
  ) },
  { name: 'j', phone: true, path: '/san/jirisan-jungsanri/', caption: '산에서 켜면 지금 있는\n곳에서 언제 돌아설지\n신호 없이 알려 줘요', seconds: 9, act: all(
    once((f) => to(f, '.onwatch', 1, 60), 0),
    once((f) => f.locator('#hereat').selectOption({ label: '법계사' }), 0.05),
    once((f) => f.locator('#heretime').fill('08:00'), 0.05),
    once((f) => f.locator('#heretime').fill('09:30'), 0.35),
    once((f) => f.locator('#heretime').fill('12:30'), 0.68),
  ) },
  { name: 'f', path: '/', caption: '늦잠을 잤다면, 아직 갈 수 있는 산부터 고르세요. haegeoreum.vercel.app', seconds: 6, act: (f, t) => to(f, '#sigak', part(t, 0, 0.4), 0) },
];

await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });
const font = (await readFile('public/fonts/ws-full.woff2')).toString('base64');
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(
  shots.map(async (shot) => {
    const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1.2, reducedMotion: shot.moving ? 'no-preference' : 'reduce' });
    if (shot.moving) await page.clock.install();
    const url = `${BASE}${shot.path}?shot`;
    if (shot.phone) {
      await page.goto(`${BASE}/robots.txt`);
      await page.setContent(`<style>@font-face{font-family:W;src:url(data:font/woff2;base64,${font});font-weight:400 1000}body{margin:0;height:900px;background:#141d33;color:#f5f7f3;font-family:W;display:flex;align-items:center;justify-content:space-between;padding:0 190px 0 110px;box-sizing:border-box}
h1{font-size:68px;line-height:1.3;font-weight:760;letter-spacing:-.045em;white-space:pre-line}iframe{width:390px;height:844px;border:0;border-radius:34px;outline:9px solid #000}</style><h1></h1><iframe src="${url}"></iframe>`);
      await page.locator('h1').evaluate((el, text) => (el.textContent = text), shot.caption);
    } else await page.goto(url);
    const frame = shot.phone ? (await (await page.waitForSelector('iframe')).contentFrame())! : page.mainFrame();
    if (!shot.path.startsWith('/jilmun')) await frame.waitForSelector('[data-ready], [data-fallback]', { state: 'attached' });
    await page.evaluate(() => document.fonts.ready);
    if (!shot.phone) await page.evaluate((text) => {
      const p = document.createElement('p');
      p.textContent = text;
      p.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99;background:#141d33;color:#f5f7f3;padding:18px 40px;font-size:30px;font-weight:680;text-align:center;letter-spacing:-.03em';
      document.body.append(p);
    }, shot.caption);
    if (shot.moving) await page.clock.pauseAt(Date.now() + 1000);
    const frames = shot.seconds * FPS;
    for (let i = 0; i < frames; i++) {
      await shot.act?.(frame, i / (frames - 1));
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
