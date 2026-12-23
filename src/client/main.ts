import { buildDay, buildWalk, clock, isWinter, latestStart, makePlan, span, sunAt, Trail, turnBack, type Turn, type Cutoff, type CourseShape, type Day, type LatestStart, type Pace, type Walk } from '../lib/plan.ts';
import { stripBox, stripSvg, whereAt, type StripBox } from '../lib/strip.ts';
import { addDays, todayKst } from '../lib/sun.ts';
import type { TerrainFile } from '../lib/terrain.ts';
import { trust, trustWords, type Told } from '../lib/told.ts';
import { askWords, cutoffNote, dateWords, nearestStop, verdictWords, whereWords } from '../lib/words.ts';
import { downloadCalendar } from './calendar.ts';
import { loadHeights, Scene } from './scene.ts';

interface Payload {
  slug: string; mountain: string; course: string; start: string; end: string;
  terrain: TerrainFile; shape: CourseShape; cutoffs: Cutoff[]; rest: number; date: string; check: string;
}
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const c: Payload = JSON.parse($('course').textContent!);
const trail = new Trail(c.terrain);
const form = $<HTMLFormElement>('set');
const slider = $<HTMLInputElement>('clock');
const model = $('model');

const store = {
  get: (): Record<string, string> => {
    try {
      return JSON.parse(localStorage.getItem('haegeoreum') ?? '{}');
    } catch {
      return {};
    }
  },
  set: (v: Record<string, string>) => {
    try {
      localStorage.setItem('haegeoreum', JSON.stringify({ ...store.get(), ...v }));
    } catch {}
  },
};

let day: Day;
let walk: Walk;
let best: LatestStart;
let turn: Turn;
let cutoffs: Cutoff[] = [];
let start = 0;
let now = 0;
let box: StripBox;
let scene: Scene | null = null;

const query = new URLSearchParams(location.search);
const saved = store.get();
const tomorrow = addDays(todayKst(), 1);
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
const asked = query.get('d');
field('date').value = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) ? asked : tomorrow;
for (const [name, value] of [['pace', query.get('p') ?? saved.pace], ['snow', query.get('n') ?? saved.snow], ['travel', saved.travel], ['ready', saved.ready]] as const) {
  if (value == null) continue;
  const known = name === 'pace' || name === 'snow'
    ? form.querySelector(`input[name="${name}"][value="${CSS.escape(value)}"]`)
    : form.querySelector(`select[name="${name}"] option[value="${CSS.escape(value)}"]`);
  if (known) (form.elements.namedItem(name) as RadioNodeList | HTMLSelectElement).value = value;
}

function recompute(keep?: number): void {
  const values = new FormData(form);
  const date = String(values.get('date') || tomorrow);
  day = buildDay(date, c.terrain.center);
  walk = buildWalk(c.terrain, c.shape, { pace: values.get('pace') as Pace, snow: values.get('snow') === '1', rest: c.rest });
  cutoffs = isWinter(date) ? c.cutoffs : [];
  best = latestStart(walk, day, c.cutoffs);
  setStart(keep ?? best.start);
  for (const el of document.querySelectorAll<HTMLElement>('[data-until]')) el.hidden = day.date > el.dataset.until!;
  document.dispatchEvent(new CustomEvent('haegeoreum:day', { detail: { date: day.date, pace: values.get('pace'), snow: values.get('snow') === '1' } }));
  for (const el of document.querySelectorAll<HTMLElement>('[data-told]')) el.textContent = trustWords(trust(JSON.parse(el.dataset.told!) as Told, walk, day, c.rest), day);
  for (const b of document.querySelectorAll<HTMLElement>('[data-try]')) b.hidden = Math.abs(trust(JSON.parse(b.dataset.try!) as Told, walk, day, c.rest).over) < 15;
}

function minutesNow(): number {
  const kst = new Date(Date.now() + 9 * 3_600_000);
  return kst.getUTCHours() * 60 + kst.getUTCMinutes();
}

function layout(finish: number): void {
  const width = Math.round($('day').clientWidth);
  box = stripBox(day, width, width < 700 ? 170 : 210, start, finish);
  slider.min = String(box.from);
  slider.max = String(box.to);
}

function setStart(value: number): void {
  start = Math.max(180, Math.min(1080, value));
  const plan = makePlan(trail, walk, day, start);
  layout(plan.finish);
  const [ask, tail] = askWords($('ask').dataset.who!, start, best);
  $('ask').textContent = ask;
  $('tail').textContent = tail;
  $('asktime').textContent = clock(start) + tail;
  $('reset').hidden = start === best.start;
  $('reset').textContent = `가장 늦은 시각(${clock(best.start)})으로 되돌리기`;
  $('start').textContent = clock(start);
  const shut = cutoffs.find((x) => x.point === 0 && start > x.time);
  $('verdict').textContent = shut ? `${shut.at} 입산 마감(${clock(shut.time)})이 지나 들어갈 수 없어요.` : verdictWords(plan, day, best);
  $('strip').innerHTML = stripSvg(trail, walk, day, start, box);
  const travel = Number(field('travel').value);
  const ready = Number(field('ready').value);
  const wake = start - travel - ready;
  $('planhead').textContent = `${dateWords(day.date)}, ${c.mountain}`;
  $('t-wake').textContent = clock(wake);
  $('n-wake').textContent = `${wake < 0 ? '전날 밤이에요. ' : ''}${clock(wake + ready)}에 집을 나서면 돼요.`;
  $('t-go').textContent = clock(start);
  $('n-go').textContent = cutoffNote(c.cutoffs, day.date);
  turn = turnBack(walk, c.shape, day, start);
  const go = !shut && turn.kind !== 'never';
  $('plan').hidden = $('acts').hidden = !go;
  $('nogo').hidden = go;
  $('nogo').textContent = shut
    ? `${clock(start)}에는 들어갈 수 없어요. ${clock(best.start)} 전에 나서거나 다른 날을 고르세요.`
    : `${clock(start)}에는 이 코스를 시작하지 마세요. 해 지기 두 시간 전까지 돌아올 수 없어요.`;
  $('t-turn').textContent = clock(turn.time);
  $('n-turn').textContent = turn.kind === 'mid'
    ? `꼭대기까지는 못 가요. ${nearestStop(c.terrain.stops, turn.point).name} 근처여도 이 시각이면 온 길로 돌아서세요.`
    : '꼭대기가 눈앞이어도 이 시각이면 내려오기 시작하세요.';
  $('w-end').textContent = turn.kind === 'mid' ? c.start : c.end;
  $('t-end').textContent = clock(turn.finish);
  $('n-end').textContent = `해 지기 ${span(day.sunset - turn.finish)} 전이에요.`;
  const live = minutesNow();
  if (day.date === todayKst() && live >= start && live <= plan.finish) setNow(live);
  else setNow(Math.min(box.to, plan.shadeFrom && plan.shadeFrom < plan.finish ? plan.shadeFrom : plan.finish));
}

const SKY: [number, [number, number, number]][] = [
  [-9, [30, 41, 72]], [-5, [68, 84, 122]], [-1, [190, 160, 152]], [3, [240, 205, 158]], [9, [231, 222, 196]], [16, [207, 226, 228]],
];
function skyColor(alt: number): [number, number, number] {
  if (alt <= SKY[0]![0]) return SKY[0]![1];
  for (let i = 1; i < SKY.length; i++) {
    const [a, ca] = SKY[i - 1]!;
    const [b, cb] = SKY[i]!;
    if (alt <= b) return ca.map((v, k) => Math.round(v + ((cb[k]! - v) * (alt - a)) / (b - a))) as [number, number, number];
  }
  return SKY.at(-1)![1];
}

function setNow(value: number, speak = true): void {
  now = Math.max(box.from, Math.min(box.to, value));
  slider.value = String(Math.round(now));
  const sun = sunAt(day, now);
  const rgb = skyColor(sun.altitude);
  const light = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000 > 128;
  const sky = $('sky').style;
  sky.setProperty('--sky', `rgb(${rgb.join(' ')})`);
  sky.setProperty('--on-sky', light ? '#16241f' : '#f5f7f3');
  const needle = $('needle');
  needle.hidden = false;
  needle.style.transform = `translateX(${(((now - box.from) / (box.to - box.from)) * box.width).toFixed(1)}px)`;
  const where = whereAt(trail, walk, day, start, now);
  const words = whereWords(where, now, c.terrain.stops);
  slider.setAttribute('aria-valuetext', words);
  if (speak) $('now').textContent = words;
  scene?.set({ azimuth: sun.azimuth, altitude: sun.altitude, night: Math.max(0, Math.min(1, (1 - sun.altitude) / 7)) });
  placeWalker = () => {
    const p = scene!.project(where.point, where.next, where.t);
    walker.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    walker.dataset.light = where.light;
  };
}

const walker = document.createElement('div');
walker.className = 'walker';
let placeWalker = () => {};

async function openModel(): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  model.append(canvas);
  try {
    scene = new Scene(canvas, c.terrain, await loadHeights(`/terrain/${c.slug}.png`), c.shape.topPoint);
  } catch {
    canvas.remove();
    model.dataset.fallback = '';
    $('broken').hidden = false;
    return;
  }
  const flags = [c.terrain.stops[0]!, c.terrain.stops.find((s) => s.at === c.shape.topPoint)!].map((s) => {
    const el = document.createElement('div');
    el.className = 'flag';
    el.innerHTML = '<span></span>';
    el.firstElementChild!.textContent = s.name;
    model.append(el);
    return { el, at: s.at };
  });
  model.append(walker);
  scene.onDraw = () => {
    for (const f of flags) {
      const p = scene!.project(f.at);
      f.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    }
    placeWalker();
    model.classList.add('live');
    model.dataset.ready = '';
  };
  let x: number | null = null;
  model.addEventListener('pointerdown', (e) => {
    x = e.clientX;
    model.setPointerCapture(e.pointerId);
  });
  model.addEventListener('pointermove', (e) => {
    if (x === null) return;
    scene!.rotate((x - e.clientX) * -0.35);
    x = e.clientX;
  });
  for (const type of ['pointerup', 'pointercancel']) model.addEventListener(type, () => (x = null));
  setNow(now);
}

let playing = 0;
const play = $<HTMLButtonElement>('play');
function stop(): void {
  cancelAnimationFrame(playing);
  playing = 0;
  play.setAttribute('aria-pressed', 'false');
  play.setAttribute('aria-label', '하루 돌려 보기');
}
play.addEventListener('click', () => {
  if (playing) return stop();
  play.setAttribute('aria-pressed', 'true');
  play.setAttribute('aria-label', '멈추기');
  const end = Math.min(box.to, Math.max(day.sunset + 20, start + walk.total));
  if (now >= end - 5 || now < start) now = start;
  let last = performance.now();
  const tick = (t: number) => {
    setNow(now + Math.min(60, t - last) * 0.045);
    last = t;
    if (now >= end) stop();
    else playing = requestAnimationFrame(tick);
  };
  playing = requestAnimationFrame(tick);
});

slider.addEventListener('input', () => {
  stop();
  setNow(Number(slider.value));
});
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-nudge]')) {
  b.addEventListener('click', () => {
    stop();
    setStart(start + Number(b.dataset.nudge));
  });
}
$('reset').addEventListener('click', () => {
  stop();
  setStart(best.start);
});
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-try]')) {
  b.addEventListener('click', () => {
    stop();
    setStart(trust(JSON.parse(b.dataset.try!) as Told, walk, day, c.rest).start);
    $('sky').scrollIntoView();
  });
}
$('retry').addEventListener('click', () => {
  $('broken').hidden = true;
  void openModel();
});
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('change', (e) => {
  stop();
  const name = (e.target as HTMLInputElement).name;
  const v = new FormData(form);
  store.set({ pace: String(v.get('pace')), snow: String(v.get('snow')), travel: String(v.get('travel')), ready: String(v.get('ready')) });
  if (name === 'travel' || name === 'ready') setStart(start);
  else recompute();
});
$<HTMLSelectElement>('pick').addEventListener('change', (e) => {
  location.href = `${(e.target as HTMLSelectElement).value}?d=${day.date}`;
});

function link(): string {
  const v = new FormData(form);
  const u = new URL(`/san/${c.slug}/`, location.origin);
  u.search = new URLSearchParams({ d: day.date, s: String(start), p: String(v.get('pace')), n: String(v.get('snow')) }).toString();
  return u.href;
}
const told = $('told');

$('ics').addEventListener('click', () => {
  const wake = start - Number(field('travel').value) - Number(field('ready').value);
  downloadCalendar(day.date, `${c.mountain} ${c.course}`, link(), [
    { at: wake, title: `일어나기, 오늘 ${c.mountain}`, alarm: 0 },
    { at: start, title: `${c.start} 출발`, alarm: 30 },
    { at: turn.time, title: '어디에 있든 돌아서기', alarm: 0 },
    { at: turn.finish, title: `${$('w-end').textContent} 도착, 가족에게 연락하기`, alarm: 0 },
  ]);
  store.set({ last: link(), lastDate: day.date, lastName: `${c.mountain} ${c.course}` });
  told.textContent = '일정 파일을 내려받았어요. 열면 알람 네 개가 달력에 들어가요.';
});

$('promise').addEventListener('click', async () => {
  const call = Math.max(day.sunset, turn.finish + 30);
  const text = `${dateWords(day.date)} ${c.mountain} ${c.course}에 가요. ${clock(start)}에 ${c.start}에서 나서서 ${clock(turn.finish)}쯤 ${$('w-end').textContent}에 내려올 거예요. ${clock(call)}까지 연락이 없으면 전화해 주세요. 전화도 안 되면 119에 이 코스를 알려 주세요.`;
  try {
    if (navigator.share) {
      await navigator.share({ title: '하산 약속', text, url: link() });
      told.textContent = '하산 약속을 보냈어요. 내려오면 꼭 연락하세요.';
    } else {
      await navigator.clipboard.writeText(`${text}\n${link()}`);
      told.textContent = '하산 약속을 복사했어요. 문자나 메신저에 붙여 넣으세요.';
    }
  } catch (e) {
    if ((e as Error).name !== 'AbortError') told.textContent = `이 브라우저에서는 보낼 수 없어요. 직접 옮겨 적으세요: ${text}`;
  }
});

let width = innerWidth;
addEventListener('resize', () => {
  if (innerWidth === width) return;
  width = innerWidth;
  setStart(start);
});

const askedStart = Number(query.get('s'));
recompute(query.has('s') && askedStart >= 180 && askedStart <= 1080 ? Math.round(askedStart) : undefined);
void openModel();
if (!import.meta.env.DEV) void navigator.serviceWorker?.register('/sw.js').catch(() => undefined);
if (saved.last && saved.lastDate && saved.lastDate >= todayKst() && !query.has('d')) {
  const again = $<HTMLAnchorElement>('again');
  again.href = saved.last;
  again.textContent = `${dateWords(saved.lastDate)} ${saved.lastName} 계획 이어 보기`;
  again.hidden = false;
}
if (import.meta.env.DEV || query.has('shot')) Object.assign(window, { haegeoreum: { setNow, rotate: (d: number) => scene?.rotate(d), image: () => scene?.image() } });
