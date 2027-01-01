import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { duskAt, lateStart, spotAt, standWords } from '../src/lib/dusk.ts';
import { jijeom } from '../src/lib/jijeom.ts';
import { buildDay, buildWalk } from '../src/lib/plan.ts';
import type { TerrainFile } from '../src/lib/terrain.ts';

const terrain: TerrainFile = JSON.parse(readFileSync('data/terrain/jirisan-jungsanri.json', 'utf8'));
const walk = buildWalk(terrain, { sameWayBack: true, topPoint: terrain.points.length - 1, official: { up: 240, all: 480 } }, { pace: 'normal', snow: false, rest: 0 });
const day = buildDay('2027-01-03', terrain.center);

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
  it('해가 지기 전에 내려오면 산속에 남은 자리가 없다', () => {
    const start = 1043 - walk.total;
    expect(duskAt(terrain, walk, start, 1043)).toBeNull();
    expect(standWords({ start, by: 'own' }, spotAt(terrain, walk, walk.total), 1043, '중산리')).toMatchObject({ tail: '해 질 때는 다 내려와 있어요', big: '0m' });
  });
  it('왜 그때 나섰는지와 아직 오르는 중인지를 말해 준다', () => {
    const up = standWords({ start: 900, by: 'ai' }, spotAt(terrain, walk, 143), 1043, '중산리');
    expect(up.head).toBe('AI 말만 믿고 15:00에 나서면');
    expect(up.small).toMatch(/높이 \d+m, 꼭대기에도 못 갔어요\.$/);
    expect(standWords({ start: 700, by: 'own' }, spotAt(terrain, walk, 343), 1043, '중산리').small).not.toMatch(/꼭대기/);
  });
});

describe('해 질 때 산속에 남는 출발', () => {
  it('AI의 말이 위험하면 그 말을, 아니면 입산 마감을, 둘 다 아니면 본보기 시각을 쓴다', () => {
    const safe = day.sunset - walk.total - 120;
    const risky = day.sunset - 300;
    expect(lateStart(terrain, walk, day, risky, risky + 30)).toEqual({ start: risky, by: 'ai' });
    expect(lateStart(terrain, walk, day, safe, risky)).toEqual({ start: risky, by: 'gate' });
    const late = lateStart(terrain, walk, day, safe, null);
    expect(late.by).toBe('late');
    expect(duskAt(terrain, walk, late.start, day.sunset)).not.toBeNull();
  });
});

describe('국가지점번호', () => {
  it('서울은 다사, 독도는 사사 칸에 있다', () => {
    expect(jijeom({ lat: 37.5663, lon: 126.9779 })).toMatch(/^다사 \d{4} \d{4}$/);
    expect(jijeom({ lat: 37.2414, lon: 131.8655 })).toMatch(/^사사 \d{4} \d{4}$/);
  });
  it('10m 남짓 북쪽으로 가면 뒤쪽 숫자가 하나 는다', () => {
    const [a, b] = [35.32, 35.32 + 10 / 111_000].map((lat) => Number(jijeom({ lat, lon: 127.5 }).slice(-4)));
    expect(b! - a!).toBe(1);
  });
});
