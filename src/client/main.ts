import { blockedBy, buildDay, buildWalk, clock, fireSeason, gateStart, inForce, latestStart, makePlan, ofSeason, opensAt, snowy, span, sunAt, Trail, turnBack, type Turn, type Cutoff, type CourseShape, type Day, type LatestStart, type Notice, type Opening, type Walk } from '../lib/plan.ts';
import { stripBox, stripSvg, whereAt, type StripBox } from '../lib/strip.ts';
import { addDays, todayKst } from '../lib/sun.ts';
import type { TerrainFile } from '../lib/terrain.ts';
import { believing, judge, trust, trustWords, type Told } from '../lib/told.ts';
import { askWords, blockedWords, condWords, cutoffNote, dateWords, partsWords, riskWords, verdictWords, whereWords, type Risk } from '../lib/words.ts';
import { downloadCalendar } from './calendar.ts';
import { duskAt, lateStart, type Spot } from '../lib/dusk.ts';
import { readPace } from '../lib/pace.ts';
import { mountHere } from './here.ts';
import { mountPace, savedPace, unlogged } from './pace.ts';
import { loadHeights, Scene } from './scene.ts';
import { mountStand, type StandState } from './stand.ts';
import { store } from './store.ts';

interface Payload {
  courses: [url: string, mountain: string, course: string][];
  slug: string; mountain: string; course: string; start: string; end: string;
  top: number; low: number | null; said: number; terrain: TerrainFile; shape: CourseShape; cutoffs: Cutoff[]; opens: Opening[]; rest: number; date: string; notices: Notice[];
}
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const c: Payload = JSON.parse($('course').textContent!);
const trail = new Trail(c.terrain);
/** 화면에는 지금 산만 적어 두고 나머지는 여기서 채운다. */
{
  const pick = $<HTMLSelectElement>('pick');
  pick.replaceChildren(...[...new Set(c.courses.map(([, name]) => name))].map((name) => {
    const group = document.createElement('optgroup');
    group.label = name;
    for (const [url, mountain, course] of c.courses) if (mountain === name) group.append(new Option(`${mountain} ${course}`, url, url === `/san/${c.slug}/`, url === `/san/${c.slug}/`));
    return group;
  }));
}
/** 문제가 생겼을 때만 적는 말과 이어서 누를 버튼 */
function warn(id: string, text: string, act?: [label: string, run: () => void, button: string]): void {
  const p = $(id);
  p.hidden = false;
  if (p.dataset.text === text) return;
  p.dataset.text = text;
  p.textContent = `${text} `;
  if (!act) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = act[2];
  b.textContent = act[0];
  b.addEventListener('click', act[1]);
  p.append(b);
}
const brokenModel = () => warn('broken', '입체 지형을 불러오지 못해 그림으로 보여 드려요. 시각 계산은 그대로 맞아요.', ['다시 불러오기', () => {
  $('broken').hidden = true;
  void openModel();
}, '']);
/** 집에서 걸리는 시간과 나갈 때까지의 칸은 알람 자리에 있고 form 속성으로 이어진다. */
const form = $<HTMLFormElement>('set');
const slider = $<HTMLInputElement>('clock');
const model = $('model');

let day: Day;
let walk: Walk;
let best: LatestStart;
let notice: Notice | null = null;
/** 마감에만 맞춰 들어갈 때 나서는 시각 */
let gate: number | null = null;
let risk: Risk | null = null;
/** AI 말대로 나서면 해가 질 때 서 있는 자리와 입체 지형 위의 깃발 */
let dusk: Spot | null = null;
const duskFlag = document.createElement('div');
duskFlag.className = 'flag dusk';
duskFlag.append(document.createElement('span'));
let turn: Turn;
let cutoffs: Cutoff[] = [];
let open = 0;
let start = 0;
let now = 0;
let box: StripBox;
let scene: Scene | null = null;
let sent = '';
/** 통제가 풀린 것을 확인했다고 누른 날 */
let openOn = '';
const told = $('told');
let here = () => {};
let stand: (s: StandState) => void = () => {};

const query = new URLSearchParams(location.search);
const saved = store.get();
/** 다녀온 산행으로 잰 걸음을 고를 수 있게 한다. 주소로 받은 걸음도 여기에 들어간다. */
function offerPace(pace: number | null): void {
  $('mine').hidden = !pace;
  $('mine').querySelector('input')!.value = String(pace ?? '');
}
{
  const given = readPace(query.get('p')) ?? readPace(saved.pace);
  offerPace(typeof given === 'number' ? given : savedPace());
}
const tomorrow = addDays(todayKst(), 1);
/** 2월 30일 같은 날은 거른다. */
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
const asked = query.get('d');
field('date').value = asked && isDate(asked) ? asked : tomorrow;
field('date').min = todayKst();
for (const [name, value] of [['pace', query.get('p') ?? saved.pace], ['snow', query.get('n')], ['travel', saved.travel], ['ready', saved.ready]] as const) {
  if (value == null) continue;
  const known = name === 'pace' || name === 'snow'
    ? document.querySelector(`input[name="${name}"][value="${CSS.escape(value)}"]`)
    : document.querySelector(`select[name="${name}"] option[value="${CSS.escape(value)}"]`);
  if (known) (form.elements.namedItem(name) as RadioNodeList | HTMLSelectElement).value = value;
}

/** 길 상태를 직접 고르기 전까지는 날짜와 높이로 정한다. */
let snowPicked = query.has('n');
const put = (name: string, value: string) => ((form.elements.namedItem(name) as RadioNodeList).value = value);
type Tried = Told & { total: number };
/** AI 말대로 가 보기 전의 출발 시각. 되돌리면 이 자리로 온다. */
let before: { start: number; told: Told } | null = null;

/** 처음 셈하는 동안만 값이 있다. 날짜를 고른 적이 없다고 목록에 알린다. */
let opening: true | null = true;

function recompute(keep?: number): void {
  const date = field('date').value || tomorrow;
  if (!snowPicked) put('snow', snowy(date, c.top, c.notices) ? '1' : '0');
  const values = new FormData(form);
  const pace = readPace(String(values.get('pace'))) ?? 'normal';
  const snow = values.get('snow') === '1';
  day = buildDay(date, c.terrain.center);
  walk = buildWalk(c.terrain, c.shape, { pace, snow, rest: c.rest });
  cutoffs = ofSeason(c.cutoffs, date);
  open = opensAt(c.opens, date, day.sunrise);
  best = latestStart(walk, day, c.cutoffs, c.opens);
  notice = inForce(c.notices, date);
  $('notice').hidden = !notice;
  if (notice) {
    $('noticekind').textContent = notice.shut ? '통제' : '주의';
    $('noticetext').textContent = `${notice.note}.`;
    $('noticelink').textContent = notice.shut ? '열렸는지 확인하기' : '공지 확인하기';
  }
  const [elsewhere, short] = [$<HTMLAnchorElement>('elsewhere'), $('elsewhere').dataset.short];
  elsewhere.hidden = !notice?.shut && best.possible;
  $('toalarm').classList.toggle('main', elsewhere.hidden);
  const [to, name] = short && !notice?.shut ? (JSON.parse(short) as [string, string]) : ['/san/', '다른 산 고르기'];
  elsewhere.href = `${to}?${carried()}`;
  elsewhere.textContent = name;
  const bare = dry();
  $('parts').textContent = partsWords(bare.total - c.rest, walk.total, c.rest, pace, snow);
  const by = $('risk').dataset.by && (JSON.parse($('risk').dataset.by!) as Tried);
  gate = by || c.said || notice?.shut ? null : gateStart(walk, day, c.cutoffs, c.opens);
  const t = by && trust(by, bare, day, c.rest);
  risk = t ? riskWords(believing(by as Tried), t.start, t.start + walk.total, day, t.finish)  : gate === null ? null : riskWords('마감에만 맞춰', gate, gate + walk.total, day);
  for (const k of ['why', 'at', 'how', 'easy'] as const) $(`risk${k}`).textContent = risk?.[k] ?? '';
  const ifso = document.getElementById('ifso');
  if (ifso) ifso.hidden = !risk;
  dusk = t && risk ? duskAt(c.terrain, walk, t.start, day.sunset) : null;
  duskFlag.hidden = !dusk;
  duskFlag.firstElementChild!.textContent = `${clock(day.sunset)} AI 말대로면 여기`;
  stand({ day, walk, late: lateStart(c.terrain, walk, day, t ? t.start : null, gateStart(walk, day, c.cutoffs, c.opens)), best, snow, shut: !!notice?.shut });
  setStart(keep ?? best.start);
  $('condline').textContent = condWords(date, pace, snow);
  const fire = document.getElementById('fire');
  if (fire) fire.hidden = !fireSeason(date);
  document.dispatchEvent(new CustomEvent('haegeoreum:day', { detail: { date: day.date, pace, snow: snowPicked ? snow : null, picked: opening === null || !!asked } }));
  // AI의 말은 AI에게 유리하게 마른 길, 보통 걸음으로 따진다.
  for (const el of document.querySelectorAll<HTMLElement>('[data-told]')) {
    const told = JSON.parse(el.dataset.told!) as Tried;
    const t = trust(told, dry(), day, c.rest, c.cutoffs);
    el.textContent = trustWords(told, t, day, judge(t, told.total, c.low));
  }
}
/** 다른 산길로 옮겨 가도 고른 날과 조건을 그대로 가져간다. */
function carried(): URLSearchParams {
  const v = new FormData(form);
  const u = new URLSearchParams({ d: day.date });
  if (snowPicked) u.set('n', String(v.get('snow')));
  if (query.has('p')) u.set('p', String(v.get('pace')));
  return u;
}
const dry = () => buildWalk(c.terrain, c.shape, { pace: 'normal', snow: false, rest: c.rest });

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
  start = Math.max(open, Math.min(1080, value));
  const plan = makePlan(trail, walk, day, start);
  layout(plan.finish);
  const [ask, tail] = askWords(c.start, start, best, notice?.shut);
  $('ask').textContent = ask;
  $('tail').textContent = tail;
  $('asktime').textContent = `${clock(start)}에 ${tail}`;
  $('reset').hidden = !before && start === best.start;
  $('reset').textContent = before ? `처음 시각(${clock(before.start)})으로 되돌리기` : `가장 늦은 시각(${clock(best.start)})으로 되돌리기`;
  $('start').textContent = clock(start);
  $('start').parentElement!.classList.toggle('no', !!notice?.shut || (!best.possible && start === best.start));
  $('risk').hidden = !risk || !!before || start === gate;
  const blocked = blockedBy(walk, start, cutoffs);
  const shut = blocked?.point === 0 && !blocked.down;
  const today = todayKst();
  const gone = day.date < today || (day.date === today && minutesNow() > start);
  $('past').hidden = !gone;
  $('toalarm').hidden = gone || !!notice?.shut;
  $('ics').hidden = $('promise').hidden = gone;
  $('past').textContent = day.date < today ? '지난 날짜예요. 가는 날을 바꾸세요.' : '오늘 이 시각은 이미 지났어요. 가는 날을 내일로 바꾸거나 더 짧은 산을 고르세요.';
  const travelToday = day.date === today && !gone ? Number(field('travel').value) : 0;
  const arrive = minutesNow() + travelToday;
  if (travelToday && arrive > start) {
    $('past').hidden = false;
    $('past').textContent = `지금 집을 나서면 ${clock(arrive)}에 닿아서 출발 시각을 ${span(arrive - start)} 넘겨요. 이미 산 입구에 있다면 그대로 나서면 돼요.`;
  }
  $('strip').innerHTML = stripSvg(trail, walk, day, start, box);
  const travel = field('travel').value && Number(field('travel').value);
  const ready = Number(field('ready').value);
  const wake = travel ? start - travel - ready : null;
  $('planhead').textContent = `${dateWords(day.date)}, ${c.mountain}`;
  $('wake').hidden = wake === null;
  $('asktravel').hidden = wake !== null;
  $('readyfield').hidden = wake === null;
  if (wake !== null) $('t-wake').textContent = clock(wake);
  if (wake !== null) $('n-wake').textContent = `${wake < 0 ? '전날 밤이에요. ' : ''}${clock(wake + ready)}에 집을 나서면 돼요.`;
  $('t-go').textContent = clock(start);
  $('n-go').textContent = cutoffNote(c.cutoffs, c.opens, day.date);
  turn = turnBack(walk, c.shape, day, start, cutoffs);
  $('verdict').textContent = verdictWords(plan, day, blocked, { turn, start: c.start });
  const go = !shut && turn.kind !== 'never';
  const closed = go && !!notice?.shut && openOn !== day.date;
  $('plan').hidden = !go;
  $('acts').hidden = !go || closed;
  $('closed').hidden = !closed;
  if (closed) warn('closed', '통제 중이라 알람과 하산 약속을 만들지 않아요. 공지를 보고 이 길이 열린 것을 확인했으면 이어서 맞출 수 있어요.', ['열린 것을 확인했어요', () => {
    openOn = day.date;
    setStart(start);
    $('ics').focus();
  }, 'btn']);
  $('nogo').hidden = go;
  $('nogo').textContent = shut
    ? `${clock(start)}에는 들어갈 수 없어요. ${best.possible ? `${clock(best.start)}까지 나서거나 다른 날을 고르세요.` : '이날은 일찍 나서도 꼭대기까지는 어려우니 더 짧은 산을 고르세요.'}`
    : `${clock(start)}에는 이 코스를 시작하지 마세요. ${blocked ? blockedWords(blocked) : '해 지기 두 시간 전까지 돌아올 수 없어요.'}`;
  $('t-turn').textContent = clock(turn.time);
  $('n-turn').textContent = turn.kind === 'mid'
    ? '꼭대기까지는 못 가요. 어디에 있든 이 시각이면 온 길로 돌아서세요.'
    : '꼭대기가 눈앞이어도 이 시각이면 내려오기 시작하세요.';
  $('w-end').textContent = turn.kind === 'mid' ? c.start : c.end;
  $('t-end').textContent = clock(turn.finish);
  $('n-end').textContent = `해 지기 ${span(day.sunset - turn.finish)} 전이에요.`;
  if (sent && sent !== timesKey()) told.textContent = '시각이 바뀌었어요. 달력과 가족에게 다시 보내세요.';
  const live = minutesNow();
  if (day.date === todayKst() && live >= start && live <= plan.finish) setNow(live);
  else setNow(Math.min(box.to, plan.shadeFrom && plan.shadeFrom < plan.finish ? plan.shadeFrom : plan.finish));
  here();
  if (!opening) keepUrl();
}

/** 고른 조건을 주소에 남겨, 다시 열거나 뒤로 돌아와도 같은 시각이 나오게 한다. */
function keepUrl(): void {
  if (query.has('shot')) return;
  const v = new FormData(form);
  const u = new URLSearchParams();
  const q = new URLSearchParams(location.search).get('q');
  if (q) u.set('q', q);
  if (asked || before || day.date !== tomorrow || start !== best.start) u.set('d', day.date);
  if (query.has('p')) u.set('p', String(v.get('pace')));
  if (snowPicked) u.set('n', String(v.get('snow')));
  const kept = before ? before.start : start;
  if (before) u.set('ai', `${before.told.kind}-${before.told.minutes}${before.told.rested ? '-rested' : ''}`);
  if (kept !== best.start) u.set('s', String(kept));
  const search = u.size ? `?${u}` : '';
  if (search !== location.search) history.replaceState(null, '', location.pathname + search + location.hash);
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

/** WCAG 상대 휘도. 0.17 근처에서 검은 글자와 흰 글자의 대비가 같아진다. */
function luminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function setNow(value: number, speak = true): void {
  now = Math.max(box.from, Math.min(box.to, value));
  slider.value = String(Math.round(now));
  const sun = sunAt(day, now);
  const rgb = skyColor(sun.altitude);
  const light = luminance(rgb) > 0.17;
  const sky = $('sky').style;
  sky.setProperty('--sky', `rgb(${rgb.join(' ')})`);
  sky.setProperty('--on-sky', light ? '#16241f' : '#f5f7f3');
  const needle = $('needle');
  needle.hidden = false;
  needle.style.transform = `translateX(${(((now - box.from) / (box.to - box.from)) * box.width).toFixed(1)}px)`;
  const where = whereAt(trail, walk, day, start, now);
  const words = whereWords(where, now, c.terrain.stops, turn.kind !== 'top' && now > turn.time);
  slider.setAttribute('aria-valuetext', words);
  if (speak) $('now').textContent = words;
  scene?.set({ azimuth: sun.azimuth, altitude: sun.altitude, night: Math.max(0, Math.min(1, (1 - sun.altitude) / 7)) });
  placeWalker = () => {
    const p = scene!.project(where.point, where.next, where.t);
    walker.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    walker.dataset.light = where.light;
  };
}

/** 눈높이 화면과 입체 지형이 같은 고도를 쓴다. 받지 못했으면 다음에 부를 때 다시 받는다. */
let loading: Promise<Float32Array> | null = null;
const heights = () => (loading ??= loadHeights(`/terrain/${c.slug}.png`).catch((e: unknown) => {
  loading = null;
  throw e;
}));

const walker = document.createElement('div');
walker.className = 'walker';
let placeWalker = () => {};

async function openModel(): Promise<void> {
  const slow = setTimeout(() => warn('broken', '입체 지형을 불러오는 중이에요. 시각은 이미 맞아요.'), 1000);
  const ok = await buildModel();
  clearTimeout(slow);
  if (ok) $('broken').hidden = true;
  else brokenModel();
}
async function buildModel(): Promise<boolean> {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  model.append(canvas);
  try {
    scene = new Scene(canvas, c.terrain, await heights(), c.shape.topPoint);
  } catch {
    canvas.remove();
    model.dataset.fallback = '';
    return false;
  }
  const flags = [c.terrain.stops[0]!, c.terrain.stops.find((s) => s.at === c.shape.topPoint)!].map((s) => {
    const el = document.createElement('div');
    el.className = s.at === 0 ? 'flag below' : 'flag';
    el.innerHTML = '<span></span>';
    el.firstElementChild!.textContent = s.name;
    model.append(el);
    return { el, at: s.at };
  });
  model.append(duskFlag, walker);
  canvas.addEventListener('webglcontextlost', () => {
    scene = null;
    canvas.remove();
    walker.remove();
    duskFlag.remove();
    for (const f of flags) f.el.remove();
    model.classList.remove('live');
    delete model.dataset.ready;
    model.dataset.fallback = '';
    brokenModel();
  });
  scene.onDraw = () => {
    if (!scene) return;
    for (const f of flags) {
      const p = scene!.project(f.at);
      f.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    }
    if (dusk) {
      const p = scene!.project(dusk.point, dusk.next, dusk.t);
      duskFlag.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      duskFlag.classList.toggle('left', p.x > model.clientWidth * 0.56);
    }
    placeWalker();
    model.classList.add('live');
    model.dataset.ready = '';
  };
  delete model.dataset.fallback;
  setNow(now);
  return true;
}

let x: number | null = null;
model.addEventListener('pointerdown', (e) => {
  if (!scene) return;
  x = e.clientX;
  model.setPointerCapture(e.pointerId);
});
model.addEventListener('pointermove', (e) => {
  if (x === null) return;
  scene?.rotate((x - e.clientX) * -0.35);
  x = e.clientX;
});
for (const type of ['pointerup', 'pointercancel']) model.addEventListener(type, () => (x = null));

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
  if (now >= start + walk.total - 5 || now < start) now = start;
  let last = performance.now();
  const tick = (t: number) => {
    setNow(now + Math.min(60, t - last) * 0.045);
    last = t;
    if (now >= end) stop();
    else playing = requestAnimationFrame(tick);
  };
  playing = requestAnimationFrame(tick);
});

const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** 나서서 내려올 때까지를 몇 초에 훑고 끝에서 멈춘다. */
function sweep(from: number, to: number): void {
  if (calm.matches) return setNow(Math.min(box.to, to));
  stop();
  const t0 = performance.now();
  const tick = (t: number) => {
    const k = Math.min(1, (t - t0) / 3400);
    setNow(from + (to - from) * (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2), k === 1);
    playing = k < 1 ? requestAnimationFrame(tick) : 0;
  };
  playing = requestAnimationFrame(tick);
}

slider.addEventListener('input', () => {
  stop();
  setNow(Number(slider.value));
});
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-nudge]')) {
  b.addEventListener('click', () => {
    stop();
    before = null;
    setStart(start + Number(b.dataset.nudge));
  });
}
$('reset').addEventListener('click', () => {
  stop();
  if (!before) return setStart(best.start);
  const back = before.start;
  before = null;
  setStart(back);
});
/** 그 말을 믿고 나선 시각에, 고른 날과 걸음 그대로 가 본다. */
function tryTold(told: Told): void {
  stop();
  before = { start: before?.start ?? start, told: { kind: told.kind, minutes: told.minutes, ...(told.rested && { rested: true }) } };
  setStart(trust(told, dry(), day, c.rest).start);
  $('sky').scrollIntoView();
  sweep(start, start + walk.total);
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-try]')) b.addEventListener('click', () => tryTold(JSON.parse(b.dataset.try!) as Told));
document.getElementById('late')?.addEventListener('click', () => {
  if (gate === null) return;
  setStart(gate);
  $('sky').scrollIntoView();
  sweep(start, start + walk.total);
});
form.addEventListener('submit', (e) => e.preventDefault());
document.addEventListener('change', (e) => {
  if ((e.target as HTMLInputElement).form !== form) return;
  stop();
  const name = (e.target as HTMLInputElement).name;
  const v = new FormData(form);
  if (name === 'snow') snowPicked = true;
  store.set({ travel: String(v.get('travel')), ready: String(v.get('ready')), ...(name === 'pace' && { pace: String(v.get('pace')) }) });
  if (name !== 'travel' && name !== 'ready') before = null;
  if (name === 'travel' || name === 'ready') setStart(start);
  else recompute();
});
$<HTMLSelectElement>('pick').addEventListener('change', (e) => {
  location.href = `${(e.target as HTMLSelectElement).value}?${carried()}`;
});
// 뒤로 돌아오면 브라우저가 고르기 칸에 떠난 산을 남겨 둔다.
addEventListener('pageshow', () => {
  for (const o of $<HTMLSelectElement>('pick').options) o.selected = o.defaultSelected;
});

function link(): string {
  const v = new FormData(form);
  const u = new URL(`/san/${c.slug}/`, location.origin);
  u.search = new URLSearchParams({ d: day.date, s: String(start), p: String(v.get('pace')), n: String(v.get('snow')) }).toString();
  return u.href;
}

/** 다음에 열 때 이어 보고, 다녀와서 내려온 시각을 묻도록 남겨 둔다. */
const keepPlan = () => store.set({ last: link(), lastDate: day.date, lastName: `${c.mountain} ${c.course}` });
/** 달력이나 가족에게 보낸 시각. 그 뒤에 조건을 바꾸면 다시 보내라고 알린다. */
const timesKey = () => [day.date, start, Math.round(turn.time), Math.round(turn.finish)].join();
$('ics').addEventListener('click', () => {
  const travel = Number(field('travel').value);
  const wake = start - travel - Number(field('ready').value);
  const wakes = travel > 0 && !(day.date === todayKst() && minutesNow() > wake);
  downloadCalendar(c.slug, day.date, `${c.mountain} ${c.course}`, link(), [
    ...(wakes ? [{ at: wake, title: `일어나기, ${wake < 0 ? '내일' : '오늘'} ${c.mountain}`, alarm: 0 }] : []),
    { at: start, title: `${c.start} 출발`, alarm: 30 },
    { at: turn.time, title: '어디에 있든 돌아서기', alarm: 0 },
    { at: turn.finish, title: `${$('w-end').textContent} 도착, 가족에게 연락하기`, alarm: 0 },
  ]);
  keepPlan();
  sent = timesKey();
  told.textContent = travel
    ? `일정 파일을 내려받았어요. 열면 알람 ${wakes ? '네' : '세'} 개가 달력에 들어가요.`
    : '출발, 돌아서기, 도착 알람 세 개를 내려받았어요. 집에서 산 입구까지 걸리는 시간을 고르고 다시 받으면 일어날 알람도 들어가요.';
});

$('promise').addEventListener('click', async () => {
  const call = Math.max(day.sunset, turn.finish + 30);
  const text = `${dateWords(day.date)} ${c.mountain} ${c.course}에 가요. ${clock(start)}에 ${c.start}에서 나서서 ${turn.kind === 'mid' ? `꼭대기에 못 가도 ${clock(turn.time)}에는 돌아서고, ` : ''}${clock(turn.finish)}쯤 ${$('w-end').textContent}에 내려올 거예요. ${clock(call)}까지 연락이 없으면 전화해 주세요. 전화도 안 되면 119에 이 코스를 알려 주세요.`;
  try {
    if (navigator.share) {
      await navigator.share({ title: '하산 약속', text, url: link() });
      keepPlan();
      sent = timesKey();
      told.textContent = '하산 약속을 보냈어요. 내려오면 꼭 연락하세요.';
    } else {
      await navigator.clipboard.writeText(`${text}\n${link()}`);
      keepPlan();
      sent = timesKey();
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

stand = mountStand(c, trail, heights(), luminance);
here = mountHere(c,() => ({ day, walk, cutoffs, start, live: day.date === todayKst() ? minutesNow() : null }));
const askedStart = Number(query.get('s'));
recompute(query.has('s') && askedStart >= 180 && askedStart <= 1080 ? Math.round(askedStart) : undefined);
opening = null;
mountPace(c, () => day, (pace) => {
  offerPace(pace);
  put('pace', String(pace ?? 'normal'));
  store.set({ pace: String(pace ?? 'normal') });
  before = null;
  recompute();
});
/** 다른 화면에서 「그대로 가 보기」를 누르고 온 주소. up-180 이나 all-240-rested */
const ai = /^(up|all)-(\d{2,4})(-rested)?$/.exec(query.get('ai') ?? '');
if (ai) tryTold({ kind: ai[1] as Told['kind'], minutes: Number(ai[2]), ...(ai[3] && { rested: true as const }) });
const opened = openModel();
void opened.then(() => {
  if (!scene || calm.matches || query.has('shot') || query.has('s') || ai) return;
  // 지형 모형이 처음 보일 때 한 번, 나설 때부터 내려올 때까지 보여 준다.
  const seen = new IntersectionObserver(([e]) => {
    if (!e!.isIntersecting) return;
    seen.disconnect();
    if (!playing) sweep(start, start + walk.total);
  }, { threshold: 0.6 });
  seen.observe(model);
});
if (!import.meta.env.DEV) void keepOffline();

/** 처음 연 화면도 산에서 다시 열리게, 이미 받은 파일을 곧바로 담아 둔다. 저장소 이름은 public/sw.js 와 같다. */
async function keepOffline(): Promise<void> {
  try {
    await navigator.serviceWorker?.register('/sw.js');
    await opened;
    const cache = await caches.open('haegeoreum-3');
    const loaded = performance.getEntriesByType('resource').map((e) => new URL(e.name)).filter((u) => u.origin === location.origin);
    await Promise.all([...new Set([location.origin + location.pathname, `${location.origin}/offline/`, ...loaded.map((u) => u.origin + u.pathname)])].map((u) => cache.add(u)));
  } catch {}
}
if (saved.last && saved.lastDate && saved.lastDate >= todayKst() && !query.has('d')) {
  const again = $<HTMLAnchorElement>('again');
  const onDay = saved.lastDate === todayKst();
  again.href = saved.last + (onDay ? '#sigye' : '');
  again.textContent = onDay ? `오늘 ${saved.lastName}, 산에서 볼 시계 켜기` : `${dateWords(saved.lastDate)} ${saved.lastName} 계획 이어 보기`;
  again.hidden = false;
} else if (!query.has('d')) {
  const past = unlogged();
  if (past) {
    const again = $<HTMLAnchorElement>('again');
    again.href = `/san/${past.slug}/#naegeoreum`;
    again.textContent = `${dateWords(past.date)} ${past.name}, 몇 시에 내려왔나요?`;
    again.hidden = false;
  }
}
if (import.meta.env.DEV || query.has('shot')) Object.assign(window, { haegeoreum: { setNow, rotate: (d: number) => scene?.rotate(d), image: () => scene?.image() } });
