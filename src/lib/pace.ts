import { PACE, type Pace } from './plan.ts';

/** 다녀온 산행 하나. 이 기기에만 남는다. */
export interface Hike {
  slug: string;
  name: string;
  date: string;
  start: number;
  end: number;
  /** 보통 걸음으로 계산한 시간의 몇 배로 걸었는지 */
  ratio: number;
}

/** 빠르게 잡으면 늦게 나서게 되므로 「빠르게」보다 빠르게는 잡지 않는다. */
const [FASTEST, SLOWEST] = [PACE.fast, 2];
const KEEP = 5;

/** 주소나 저장해 둔 값에서 읽은 걸음. slow, normal, fast 이거나 보통 걸음의 몇 배인지 적은 수 */
export function readPace(value: string | null | undefined): Pace | number | null {
  if (!value) return null;
  if (value in PACE) return value as Pace;
  const n = Number(value);
  return n >= FASTEST && n <= SLOWEST ? n : null;
}

export type Measured = { ratio: number } | { odd: 'order' | 'short' | 'long' };

/** 나선 때부터 내려온 때까지에서 쉬는 시간을 빼고, 보통 걸음으로 계산한 시간과 견준다. */
export function measure(walked: number, rest: number, start: number, end: number): Measured {
  if (end <= start) return { odd: 'order' };
  const ratio = Math.round(((end - start - rest) / walked) * 100) / 100;
  if (ratio < 0.6) return { odd: 'short' };
  if (ratio > SLOWEST) return { odd: 'long' };
  return { ratio };
}

/** 최근 다섯 번의 평균. 다녀온 산행이 없으면 null */
export function myPace(hikes: Hike[]): number | null {
  const last = hikes.toSorted((a, b) => b.date.localeCompare(a.date)).slice(0, KEEP);
  if (!last.length) return null;
  const mean = last.reduce((sum, h) => sum + h.ratio, 0) / last.length;
  return Math.round(Math.min(SLOWEST, Math.max(FASTEST, mean)) * 100) / 100;
}

/** 같은 산길을 같은 날 다시 적으면 고친 것으로 본다. */
export const withHike = (hikes: Hike[], hike: Hike): Hike[] =>
  [...hikes.filter((h) => h.slug !== hike.slug || h.date !== hike.date), hike].sort((a, b) => b.date.localeCompare(a.date));

const isHike = (h: Hike): boolean => typeof h?.slug === 'string' && typeof h.name === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.date) && [h.start, h.end, h.ratio].every(Number.isFinite);
export function readHikes(text: string | undefined): Hike[] {
  try {
    const list: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(list) ? list.filter(isHike) : [];
  } catch {
    return [];
  }
}
