import { clock, positionAt, type Walk } from './plan.ts';
import type { TerrainFile } from './terrain.ts';
import { meters } from './words.ts';

/** AI가 말한 시간대로 나섰을 때, 해가 지는 순간 서 있는 산길 위의 자리 */
export interface Dusk {
  point: number;
  next: number;
  /** point 와 next 사이의 어디쯤인지(0~1) */
  t: number;
  ele: number;
  /** 산길 끝까지 남은 거리(m) */
  left: number;
  /** 아직 꼭대기에 닿지 못했다 */
  up: boolean;
}

/** 해가 지기 전에 다 내려오거나 거의 다 왔으면 null */
export function duskAt(terrain: TerrainFile, walk: Walk, start: number, sunset: number): Dusk | null {
  const passed = sunset - start;
  if (passed <= 0 || passed >= walk.total) return null;
  const { step, t } = positionAt(walk, passed);
  const [a, b] = [walk.steps[step]!, walk.steps[step + 1]!];
  const left = walk.distance - (a.m + (b.m - a.m) * t);
  if (left < 200) return null;
  const height = (point: number) => terrain.points[point]![2];
  return { point: a.point, next: b.point, t, ele: height(a.point) * (1 - t) + height(b.point) * t, left, up: passed < walk.topAt };
}

export function duskWords(d: Dusk | null, sunset: number, end: string): string {
  if (!d) return '';
  const ele = `높이 ${Math.round(d.ele / 10) * 10}m`;
  return `해가 지는 ${clock(sunset)}에 ${d.up ? `아직 꼭대기에도 못 간 ${ele}` : `아직 ${ele}`} 산속이고, ${end}까지 ${meters(d.left)} 남아요.`;
}
