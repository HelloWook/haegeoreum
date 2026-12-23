import { describe, expect, it } from 'vitest';
import { buildDay, buildWalk, clock, latestStart, makePlan, MARGIN, span, Trail } from '../src/lib/plan.ts';
import { dayTimes, kstToUtc, sunPosition } from '../src/lib/sun.ts';
import { AZ_COUNT, type TerrainFile } from '../src/lib/terrain.ts';

const near = (a: number, hhmm: string, tol = 1.5) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  expect(Math.abs(a - (h * 60 + m)), `${clock(a)} ≠ ${hhmm}`).toBeLessThanOrEqual(tol);
};

describe('해 뜨고 지는 때', () => {
  it('서울의 동지·하지 시각이 알려진 값과 맞는다', () => {
    const winter = dayTimes('2026-12-22', 37.5665, 126.978);
    near(winter.sunrise, '07:43');
    near(winter.sunset, '17:17');
    const summer = dayTimes('2026-06-21', 37.5665, 126.978);
    near(summer.sunrise, '05:11');
    near(summer.sunset, '19:57');
  });
  it('남중 고도는 90 - 위도 + 적위', () => {
    const noon = Math.max(...Array.from({ length: 120 }, (_, i) => sunPosition(kstToUtc('2026-12-22', 690 + i), 37.5665, 126.978).altitude));
    expect(noon).toBeCloseTo(90 - 37.5665 - 23.43, 0);
  });
});

function fake(ridge: number, n = 21): TerrainFile {
  const points = Array.from({ length: n }, (_, i) => [37, 128, 500 + i * 30] as [number, number, number]);
  return {
    slug: 'x', center: { lat: 37, lon: 128 }, size: 5000, min: 0, max: 1000, totalM: (n - 1) * 100, points,
    stops: [], horizon: Buffer.from(new Uint8Array(n * AZ_COUNT).fill(ridge * 4)).toString('base64'),
  };
}
const shape = { sameWayBack: true, topPoint: 20 };
const opt = { pace: 'normal' as const, snow: false, rest: 0 };

describe('걷는 시간', () => {
  it('왕복 2km씩 600m를 오르내리면 DIN 33466 값이 나온다', () => {
    expect(buildWalk(fake(0), shape, opt).total).toBeCloseTo(120 + 15 + 72 + 15, 0);
  });
  it('꼭대기까지의 안내 시간만 있으면 그 비율로 늘리되, 내려오는 시간은 표준보다 줄이지 않는다', () => {
    const quick = buildWalk(fake(0), { ...shape, official: { up: 100 } }, opt);
    expect(quick.topAt).toBeCloseTo(100, 5);
    expect(quick.total).toBeCloseTo(100 + 87, 0);
    const w = buildWalk(fake(0), { ...shape, official: { up: 270 } }, opt);
    expect(w.topAt).toBeCloseTo(270, 5);
    expect(w.total).toBeCloseTo(270 + 174, 0);
  });
  it('공식 안내 시간이 있으면 그 시간에 맞춘다', () => {
    const both = buildWalk(fake(0), { ...shape, official: { up: 180, all: 360 } }, opt);
    expect([both.topAt, both.total].map(Math.round)).toEqual([180, 360]);
    expect(buildWalk(fake(0), { ...shape, official: { all: 300 } }, { ...opt, rest: 30 }).total).toBeCloseTo(330, 5);
  });
});

describe('산 그늘', () => {
  const day = buildDay('2026-12-25', { lat: 37, lon: 128 });
  it('능선이 높을수록 볕이 먼저 떠난다', () => {
    const open = new Trail(fake(0)).lastSun(day, 0)!;
    const valley = new Trail(fake(20)).lastSun(day, 0)!;
    expect(day.sunset - open).toBeLessThan(5);
    expect(day.sunset - valley).toBeGreaterThan(110);
  });
  it('능선이 남중 고도보다 높으면 하루 내내 그늘이다', () => {
    expect(new Trail(fake(40)).lastSun(day, 0)).toBeNull();
  });
});

describe('가장 늦은 출발', () => {
  const day = buildDay('2026-12-25', { lat: 37, lon: 128 });
  const trail = new Trail(fake(0));
  const walk = buildWalk(trail.terrain, shape, opt);
  it('그때 나서면 여유가 있고 10분 늦으면 빠듯해진다', () => {
    const { start } = latestStart(walk, day);
    expect(makePlan(trail, walk, day, start).verdict).toBe('ok');
    expect(makePlan(trail, walk, day, start + 10).verdict).toBe('tight');
    expect(makePlan(trail, walk, day, start + MARGIN + 10).verdict).toBe('late');
  });
  it('입산 마감이 더 이르면 마감을 따른다', () => {
    const gate = { time: 600, at: '입구', point: 0 };
    expect(latestStart(walk, day, [gate])).toEqual({ start: 600, cutoff: gate, possible: true });
  });
  it('도중의 통과 마감은 거기까지 걷는 시간을 뺀다', () => {
    const hut = { time: 720, at: '대피소', point: 10 };
    const { start } = latestStart(walk, day, [hut]);
    expect(start + walk.steps[10]!.minute).toBeLessThanOrEqual(720);
    expect(start + walk.steps[10]!.minute).toBeGreaterThan(714);
  });
  it('빛 상태별 시간을 더하면 전체 시간이다', () => {
    const p = makePlan(trail, walk, day, 900);
    expect(Object.values(p.minutes).reduce((a, b) => a + b)).toBeCloseTo(walk.total, 5);
    expect(p.minutes.dark).toBeGreaterThan(0);
    expect(p.darkMeters).toBeGreaterThan(0);
  });
});

it('시간을 우리말로 적는다', () => {
  expect([span(45), span(120), span(135), clock(585)]).toEqual(['45분', '2시간', '2시간 15분', '09:45']);
});
