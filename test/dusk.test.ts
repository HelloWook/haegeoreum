import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { duskAt, duskWords } from '../src/lib/dusk.ts';
import { buildWalk } from '../src/lib/plan.ts';
import type { TerrainFile } from '../src/lib/terrain.ts';

const terrain: TerrainFile = JSON.parse(readFileSync('data/terrain/jirisan-jungsanri.json', 'utf8'));
const walk = buildWalk(terrain, { sameWayBack: true, topPoint: terrain.points.length - 1, official: { up: 240, all: 480 } }, { pace: 'normal', snow: false, rest: 0 });

describe('해가 질 때 서 있는 자리', () => {
  it('꼭대기에 닿는 순간 해가 지면 내려갈 길이 절반 남는다', () => {
    const d = duskAt(terrain, walk, 600, 600 + walk.topAt)!;
    expect(d.left).toBeCloseTo(walk.distance / 2, 0);
    expect(d.ele).toBeCloseTo(terrain.points.at(-1)![2], 0);
  });
  it('늦게 나설수록 남은 길이 길다', () => {
    const left = [780, 840, 900].map((start) => duskAt(terrain, walk, start, 1043)!.left);
    expect(left).toEqual(left.toSorted((a, b) => a - b));
  });
  it('해가 지기 전에 내려오면 없다', () => {
    expect(duskAt(terrain, walk, 1043 - walk.total, 1043)).toBeNull();
    expect(duskWords(null, 1043, '중산리')).toBe('');
  });
  it('오르는 중인지 내려가는 중인지 말해 준다', () => {
    expect(duskWords(duskAt(terrain, walk, 900, 1043), 1043, '중산리')).toMatch(/^해가 지는 17:23에 아직 꼭대기에도 못 간 높이 \d+m 산속이고, 중산리까지 [\d.]+km 남아요\.$/);
    expect(duskWords(duskAt(terrain, walk, 700, 1043), 1043, '중산리')).toMatch(/^해가 지는 17:23에 아직 높이/);
  });
});
