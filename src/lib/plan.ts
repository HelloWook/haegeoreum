import { dayTimes, kstToUtc, sunPosition, type DayTimes } from './sun.ts';
import { decodeHorizon, ridgeAltitude, type TerrainFile } from './terrain.ts';

export type Light = 'sun' | 'shade' | 'dusk' | 'dark';
export type Pace = 'slow' | 'normal' | 'fast';

export const PACE: Record<Pace, number> = { slow: 1.25, normal: 1, fast: 0.85 };
export const factor = (pace: Pace | number): number => (typeof pace === 'number' ? pace : PACE[pace]);
export const SNOW = 1.2;
/** 산림청 안내 「일몰 2시간 전 하산하기」. 출처는 data/official.json 의 descentRule */
export const MARGIN = 120;

export interface WalkOptions {
  /** 정해 둔 걸음이거나, 다녀온 산행으로 잰 배수 */
  pace: Pace | number;
  snow: boolean;
  /** 꼭대기에서 쉬는 시간(분) */
  rest: number;
}

export interface Step {
  /** terrain.points 의 번호 */
  point: number;
  /** 출발부터 걸린 분 */
  minute: number;
  /** 출발부터 걸은 거리(m) */
  m: number;
}

export interface Walk {
  steps: Step[];
  total: number;
  /** 꼭대기에 닿는 때(출발부터 분) */
  topAt: number;
  distance: number;
}

export interface CourseShape {
  sameWayBack: boolean;
  topPoint: number;
  /** 관리 기관이 안내하는 소요 시간(분). up 은 꼭대기까지, all 은 코스 전체, marks 는 도중의 [지점 번호, 출발부터 걸린 분] */
  official?: { up?: number; all?: number; marks?: [number, number][] };
}

/** 독일 산악 표준 DIN 33466: 평지 4km/h, 오르막 300m/h, 내리막 500m/h 가운데 긴 쪽에 짧은 쪽의 절반을 더한다. */
function legMinutes(m: number, rise: number): number {
  const flat = (m / 4000) * 60;
  const vertical = rise > 0 ? (rise / 300) * 60 : (-rise / 500) * 60;
  return Math.max(flat, vertical) + Math.min(flat, vertical) / 2;
}

export function buildWalk(terrain: TerrainFile, shape: CourseShape, opt: WalkOptions): Walk {
  const n = terrain.points.length;
  const gap = terrain.totalM / (n - 1);
  const order = Array.from({ length: n }, (_, i) => i);
  if (shape.sameWayBack) for (let i = n - 2; i >= 0; i--) order.push(i);

  const legs = order.slice(1).map((p, i) => legMinutes(gap, terrain.points[p]![2] - terrain.points[order[i]!]![2]));
  const sum = (list: number[]) => list.reduce((x, y) => x + y, 0);
  const [rawUp, rawDown] = [sum(legs.slice(0, shape.topPoint)), sum(legs.slice(shape.topPoint))];
  const { all, marks = [] } = shape.official ?? {};
  // 내려오는 시간이 따로 안내되지 않았으면 표준보다 짧게 잡지 않는다. 짧게 잡으면 돌아설 때를 늦게 알린다.
  const longer = (scale: number) => Math.max(1, scale) * rawDown;
  const up = shape.official?.up ?? (all ? all - longer(all / (rawUp + rawDown)) : rawUp);
  const pins = [...marks, [shape.topPoint, up], [legs.length, all ?? up + (shape.official ? longer(up / rawUp) : rawDown)]].sort((a, b) => a[0]! - b[0]!) as [number, number][];
  const paced: number[] = [];
  for (const [to, by] of pins) {
    const part = legs.slice(paced.length, to);
    const scale = (by - sum(paced)) / sum(part);
    paced.push(...part.map((leg) => leg * scale));
  }
  const slower = factor(opt.pace) * (opt.snow ? SNOW : 1);

  const steps: Step[] = [{ point: order[0]!, minute: 0, m: 0 }];
  let minute = 0;
  let topAt = 0;
  paced.forEach((leg, i) => {
    minute += leg * slower;
    const point = order[i + 1]!;
    steps.push({ point, minute, m: (i + 1) * gap });
    if (point === shape.topPoint && !topAt) {
      topAt = minute;
      minute += opt.rest;
      if (opt.rest) steps.push({ point, minute, m: (i + 1) * gap });
    }
  });
  return { steps, total: minute, topAt, distance: (order.length - 1) * gap };
}

export interface Day extends DayTimes {
  date: string;
  /** 5분마다의 태양 [방위, 고도] */
  sun: Float32Array;
}

const TICK = 5;

export function buildDay(date: string, center: { lat: number; lon: number }): Day {
  const sun = new Float32Array((1440 / TICK + 1) * 2);
  for (let i = 0; i * TICK <= 1440; i++) {
    const s = sunPosition(kstToUtc(date, i * TICK), center.lat, center.lon);
    sun[i * 2] = s.azimuth;
    sun[i * 2 + 1] = s.altitude;
  }
  return { date, sun, ...dayTimes(date, center.lat, center.lon) };
}

export function sunAt(day: Day, minute: number): { azimuth: number; altitude: number } {
  const f = Math.max(0, Math.min(1439.99, minute)) / TICK;
  const i = Math.floor(f);
  const t = f - i;
  const a = day.sun[i * 2]!;
  const b = day.sun[i * 2 + 2]!;
  return {
    azimuth: a + ((((b - a + 540) % 360) + 360) % 360 - 180) * t,
    altitude: day.sun[i * 2 + 1]! + (day.sun[i * 2 + 3]! - day.sun[i * 2 + 1]!) * t,
  };
}

export class Trail {
  readonly terrain: TerrainFile;
  private horizon: Uint8Array;
  constructor(terrain: TerrainFile) {
    this.terrain = terrain;
    this.horizon = decodeHorizon(terrain.horizon);
  }

  lightAt(day: Day, point: number, minute: number): Light {
    if (minute > day.dusk || minute < day.dawn) return 'dark';
    if (minute > day.sunset || minute < day.sunrise) return 'dusk';
    const s = sunAt(day, minute);
    return s.altitude > ridgeAltitude(this.horizon, point, s.azimuth) ? 'sun' : 'shade';
  }

  /** 그 지점에 마지막으로 볕이 드는 때. 하루 내내 볕이 들지 않으면 null */
  lastSun(day: Day, point: number): number | null {
    for (let t = Math.floor(day.sunset); t > day.sunrise; t -= 2) {
      if (this.lightAt(day, point, t) === 'sun') return Math.min(day.sunset, t + 1);
    }
    return null;
  }
}

/** 관리 기관 공지. 며칠이면 바뀌는 것은 until 까지만, 해마다 되풀이되는 것은 yearly 의 [월-일, 월-일] 사이에만 보인다. */
export type Notice = { note: string; /** 들어갈 수 없다 */ shut: boolean; snow: boolean } & ({ until: string } | { yearly: [string, string][] });
const covers = (n: Notice, date: string): boolean =>
  'until' in n ? date <= n.until : n.yearly.some(([from, to]) => date.slice(5) >= from && date.slice(5) <= to);
/** 그날의 공지 하나. 들어갈 수 없다는 공지가 먼저다. */
export function inForce(notices: Notice[], date: string): Notice | null {
  const now = notices.filter((n) => covers(n, date));
  return now.find((n) => n.shut) ?? now[0] ?? null;
}

/** 겨울(12~2월)에 1,000m를 넘거나 눈 공지가 있는 산은 눈길로 보고 셈을 시작한다. 고르는 사람이 바꿀 수 있다. */
export const snowy = (date: string, summit: number, notices: Notice[]) => ([12, 1, 2].includes(Number(date.slice(5, 7))) && summit >= 1000) || notices.some((n) => n.snow && covers(n, date));

export interface Plan {
  start: number;
  finish: number;
  top: number;
  /** 빛 상태마다 걷는 분 */
  minutes: Record<Light, number>;
  /** 내려오는 길에 처음 그늘에 드는 때 */
  shadeFrom: number | null;
  /** 어둠 속에서 걷는 거리(m) */
  darkMeters: number;
  /** 해가 진 뒤 어둠 속에서 걷는 분 */
  darkMinutes: number;
  verdict: 'ok' | 'tight' | 'late';
}

export function makePlan(trail: Trail, walk: Walk, day: Day, start: number): Plan {
  const minutes: Record<Light, number> = { sun: 0, shade: 0, dusk: 0, dark: 0 };
  let darkMeters = 0;
  let darkMinutes = 0;
  let shadeFrom: number | null = null;
  for (let i = 1; i < walk.steps.length; i++) {
    const a = walk.steps[i - 1]!;
    const b = walk.steps[i]!;
    const span = b.minute - a.minute;
    const parts = Math.max(1, Math.ceil(span / 5));
    for (let k = 0; k < parts; k++) {
      const at = start + a.minute + (span * (k + 0.5)) / parts;
      const light = trail.lightAt(day, k * 2 < parts ? a.point : b.point, at);
      minutes[light] += span / parts;
      if (light === 'dark' && at > day.sunset) {
        darkMeters += (b.m - a.m) / parts;
        darkMinutes += span / parts;
      }
      if (at > start + walk.topAt) {
        if (light === 'sun') shadeFrom = null;
        else shadeFrom ??= at;
      }
    }
  }
  const finish = start + walk.total;
  return {
    start,
    finish,
    top: start + walk.topAt,
    minutes,
    shadeFrom,
    darkMeters,
    darkMinutes,
    verdict: finish <= day.sunset - MARGIN ? 'ok' : finish <= day.sunset ? 'tight' : 'late',
  };
}

/** 해마다 되풀이되는 철. [11, 3]은 11월부터 이듬해 3월까지 */
export type Months = [number, number];
const inMonths = ([from, to]: Months, date: string): boolean => {
  const m = Number(date.slice(5, 7));
  return from <= to ? m >= from && m <= to : m >= from || m <= to;
};

export interface Cutoff {
  /** 0시부터 센 분 */
  time: number;
  at: string;
  /** 이 시각이 적용되는 철. 없으면 한 해 내내 */
  months?: Months;
  /** 마감이 걸린 terrain.points 번호. 들머리는 0 */
  point: number;
  /** 내려오는 길에 지나는 곳이면 true */
  down?: boolean;
  /** 막지는 않지만 이때까지 나서라고 관리 기관이 권한 시각 */
  advised?: boolean;
}

export interface LatestStart {
  start: number;
  /** 입산·통과 마감이 해보다 먼저 막으면 그 마감 */
  cutoff: Cutoff | null;
  /** 문을 열자마자 나서도 늦는 날이면 false. 이때 start 는 문 여는 시각이다. */
  possible: boolean;
}

/** 국립공원 일부 탐방로가 막히는 봄·가을 산불조심기간. 날짜와 구간은 해마다 공원마다 달라 넉넉히 잡는다. */
export const fireSeason = (date: string): boolean => {
  const day = date.slice(5);
  return (day >= '02-01' && day <= '05-15') || (day >= '11-01' && day <= '12-15');
};

export const ofSeason = (cutoffs: Cutoff[], date: string): Cutoff[] => cutoffs.filter((c) => !c.months || inMonths(c.months, date));

/** 문 여는 때. 철마다 정한 시각이거나 해 뜨기 몇 분 전 */
export type Opening = { months: Months; time: number } | { beforeSunrise: number };

/** 문 여는 시각이 안내되지 않은 곳에서 가장 이르게 잡는 출발 */
const EARLIEST = 180;
export function opensAt(openings: Opening[], date: string, sunrise: number): number {
  const o = openings.find((x) => 'beforeSunrise' in x || inMonths(x.months, date));
  if (!o) return EARLIEST;
  return 'beforeSunrise' in o ? Math.ceil((sunrise - o.beforeSunrise) / 5) * 5 : o.time;
}

/** 그 지점에 닿는 때(출발부터 분) */
export function reach(walk: Walk, point: number, down = false): number {
  const steps = down ? walk.steps.findLast((s) => s.point === point) : walk.steps.find((s) => s.point === point);
  return steps?.minute ?? 0;
}

/** 해 지기 두 시간 전까지 내려오면서 모든 마감도 지키는 가장 늦은 출발. 5분 단위로 이르게 자른다. */
export function latestStart(walk: Walk, day: Day, cutoffs: Cutoff[] = [], openings: Opening[] = []): LatestStart {
  const open = opensAt(openings, day.date, day.sunrise);
  let start = day.sunset - MARGIN - walk.total;
  let cutoff: Cutoff | null = null;
  for (const c of ofSeason(cutoffs, day.date)) {
    const by = c.time - reach(walk, c.point, c.down);
    if (by < start) [start, cutoff] = [by, c];
  }
  start = Math.floor(start / 5) * 5;
  return start < open ? { start: open, cutoff: null, possible: false } : { start, cutoff, possible: true };
}

export interface Turn {
  /** top: 꼭대기까지 다녀올 수 있다. mid: 도중에 돌아서야 한다. never: 나서면 안 된다. */
  kind: 'top' | 'mid' | 'never';
  time: number;
  point: number;
  /** 돌아서서 내려온 때 */
  finish: number;
}

/** 이때 나서면 걸리는 첫 마감 */
export function blockedBy(walk: Walk, start: number, cutoffs: Cutoff[]): Cutoff | null {
  return cutoffs.find((c) => !c.advised && start + reach(walk, c.point, c.down) > c.time) ?? null;
}

/** 모든 마감을 지켜 다녀올 수 있는 가장 늦은 입산. 해는 따지지 않는다. */
export function lastEntry(walk: Walk, cutoffs: Cutoff[]): number {
  return Math.min(...cutoffs.filter((c) => !c.advised).map((c) => c.time - reach(walk, c.point, c.down)));
}

/** 마감에만 맞춰 들어갈 때 나서는 시각. 마감이 없거나 문 열기 전이면 null */
export function gateStart(walk: Walk, day: Day, cutoffs: Cutoff[], openings: Opening[]): number | null {
  const firm = ofSeason(cutoffs, day.date).filter((c) => !c.advised);
  const start = Math.floor(lastEntry(walk, firm) / 5) * 5;
  return firm.length && start >= opensAt(openings, day.date, day.sunrise) ? start : null;
}

/** 하산 마감을 지키려면 늦어도 언제 어디서 돌아서야 하는지 */
export function turnBack(walk: Walk, shape: CourseShape, day: Day, start: number, cutoffs: Cutoff[] = []): Turn {
  const due = day.sunset - MARGIN;
  const leaveTop = reach(walk, shape.topPoint, true);
  if (start + walk.total <= due && !blockedBy(walk, start, cutoffs)) return { kind: 'top', time: start + leaveTop, point: shape.topPoint, finish: start + walk.total };
  // 꼭대기에서 덜 쉬면 지킬 수 있는 때까지는 꼭대기에 다녀온다.
  const descent = walk.total - leaveTop;
  const firm = cutoffs.filter((c) => !c.advised);
  const leave = Math.min(start + leaveTop, due - descent, ...firm.filter((c) => c.down).map((c) => c.time - reach(walk, c.point, true) + leaveTop));
  if (leave >= start + reach(walk, shape.topPoint) && !firm.some((c) => !c.down && start + reach(walk, c.point) > c.time)) {
    return { kind: 'top', time: leave, point: shape.topPoint, finish: leave + descent };
  }
  let turn: Turn = { kind: 'never', time: start, point: 0, finish: start };
  for (const s of walk.steps) {
    if (s.point === shape.topPoint) break;
    // 다른 길로 내려오는 코스는 올라온 길을 되짚는다. 내리막이라 올라온 시간보다 길지 않다.
    const back = shape.sameWayBack ? walk.total - reach(walk, s.point, true) : s.minute;
    const late = cutoffs.some((c) => {
      if (c.advised || c.point > s.point) return false;
      if (!c.down) return start + reach(walk, c.point) > c.time;
      return shape.sameWayBack && start + s.minute + reach(walk, c.point, true) - reach(walk, s.point, true) > c.time;
    });
    if (start + s.minute + back > due || late) break;
    if (s.minute >= 30) turn = { kind: 'mid', time: start + s.minute, point: s.point, finish: start + s.minute + back };
  }
  return turn;
}

export function positionAt(walk: Walk, minute: number): { step: number; t: number } {
  if (minute <= 0) return { step: 0, t: 0 };
  for (let i = 1; i < walk.steps.length; i++) {
    const b = walk.steps[i]!;
    if (b.minute >= minute) {
      const a = walk.steps[i - 1]!;
      return { step: i - 1, t: b.minute === a.minute ? 1 : (minute - a.minute) / (b.minute - a.minute) };
    }
  }
  return { step: walk.steps.length - 2, t: 1 };
}

export function clock(minute: number): string {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** 그늘은 서 있는 자리에 따라 달라져 10분 단위로 이르게 적는다. */
export const around = (minute: number): string => clock(Math.floor(minute / 10) * 10);

export function span(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  if (!h) return `${m}분`;
  return m % 60 ? `${h}시간 ${m % 60}분` : `${h}시간`;
}
