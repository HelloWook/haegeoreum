import type { LatLon } from './geo.ts';
import { clock, positionAt, type Day, type Walk } from './plan.ts';
import type { TerrainFile } from './terrain.ts';
import { meters } from './words.ts';

/** 산길 위의 한 자리 */
export interface Spot {
  point: number;
  next: number;
  /** point 와 next 사이의 어디쯤인지(0~1) */
  t: number;
  at: LatLon;
  ele: number;
  /** 산길 끝까지 남은 거리(m) */
  left: number;
  /** 아직 꼭대기에 닿지 못했다 */
  up: boolean;
  /** 다 내려왔거나 거의 다 왔다 */
  down: boolean;
}

/** 나서고 passed 분이 지났을 때 서 있는 자리 */
export function spotAt(terrain: TerrainFile, walk: Walk, passed: number): Spot {
  const { step, t } = positionAt(walk, passed);
  const [a, b] = [walk.steps[step]!, walk.steps[step + 1]!];
  const [p, q] = [terrain.points[a.point]!, terrain.points[b.point]!];
  const mix = (k: 0 | 1 | 2) => p[k] * (1 - t) + q[k] * t;
  const left = walk.distance - (a.m + (b.m - a.m) * t);
  return { point: a.point, next: b.point, t, at: { lat: mix(0), lon: mix(1) }, ele: mix(2), left, up: passed < walk.topAt, down: passed >= walk.total || left < 200 };
}

/** 그 시각에 나섰을 때 해가 지는 순간 서 있는 자리. 다 내려왔거나 거의 다 왔으면 null */
export function duskAt(terrain: TerrainFile, walk: Walk, start: number, sunset: number): Spot | null {
  if (sunset <= start) return null;
  const spot = spotAt(terrain, walk, sunset - start);
  return spot.down ? null : spot;
}

/** 해 질 때 산속에 남게 되는 출발. ai 는 AI가 말한 시간만 믿었을 때, gate 는 입산 마감에만 맞췄을 때, late 는 어느 쪽도 아닐 때 본보기로 늦춘 시각, own 은 직접 고른 시각 */
export interface Late { start: number; by: 'ai' | 'gate' | 'late' | 'own' }

export function lateStart(terrain: TerrainFile, walk: Walk, day: Day, ai: number | null, gate: number | null): Late {
  if (ai !== null && duskAt(terrain, walk, ai, day.sunset)) return { start: ai, by: 'ai' };
  if (gate !== null && duskAt(terrain, walk, gate, day.sunset)) return { start: gate, by: 'gate' };
  return { start: Math.floor((day.sunset - walk.total * 0.8) / 10) * 10, by: 'late' };
}

const WHY = { ai: 'AI 말만 믿고 ', gate: '입산 마감에만 맞춰 ', late: '느긋하게 ', own: '' };

export interface StandWords { head: string; tail: string; big: string; small: string }
export function standWords(late: Late, spot: Spot, sunset: number, end: string): StandWords {
  const head = `${WHY[late.by]}${clock(late.start)}에 나서면`;
  const ele = `높이 ${Math.round(spot.ele / 10) * 10}m`;
  if (spot.down) return { head, tail: '해 질 때는 다 내려와 있어요', big: '0m', small: `${clock(sunset)}, 해가 질 때 ${end}에 있어요.` };
  return {
    head,
    tail: '해 질 때 여기 서 있어요',
    big: meters(spot.left),
    small: `${clock(sunset)}에 해가 졌는데 아직 남은 산길이에요. ${ele}${spot.up ? ', 꼭대기에도 못 갔어요.' : '예요.'}`,
  };
}
