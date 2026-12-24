import { describe, expect, test } from 'vitest';
import { hereAt, hereWords, nearestPoint } from '../src/lib/here.ts';
import { buildDay, buildWalk, clock, latestStart, MARGIN, ofSeason, reach, turnBack } from '../src/lib/plan.ts';
import { views } from '../src/lib/site.ts';

const DATE = '2026-12-25';
const setup = (slug: string) => {
  const v = views.find((x) => x.course.slug === slug)!;
  const day = buildDay(DATE, v.terrain.center);
  const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: true, rest: v.rest });
  return { v, day, walk, cutoffs: ofSeason(v.cutoffs, DATE), best: latestStart(walk, day, v.cutoffs, v.opens) };
};

describe('산에서 돌아설 때', () => {
  test.each(views.map((v) => v.course.slug))('%s: 어디서 켜든 알려 준 때에 돌아서면 하산 마감을 지켜요', (slug) => {
    const { v, day, walk, cutoffs } = setup(slug);
    for (let point = 0; point <= v.shape.topPoint; point += 3) {
      for (let minute = 360; minute <= 1000; minute += 40) {
        const h = hereAt(walk, v.shape, day, point, minute, false, cutoffs);
        expect(h.time).toBeGreaterThanOrEqual(minute);
        if (h.kind !== 'now') expect(h.finish).toBeLessThanOrEqual(day.sunset - MARGIN + 0.01);
        expect(h.now).toBeGreaterThanOrEqual(minute);
      }
    }
  });

  test('계획대로 닿았으면 전날 밤에 정한 때보다 이르게 돌아서라고 하지 않아요', () => {
    const { v, day, walk, cutoffs, best } = setup('jirisan-jungsanri');
    const planned = turnBack(walk, v.shape, day, best.start, cutoffs);
    const h = hereAt(walk, v.shape, day, 33, best.start + reach(walk, 33), false, cutoffs);
    expect(h.kind).toBe('top');
    expect(h.time).toBeGreaterThanOrEqual(planned.time);
  });

  test('늦게 닿을수록 꼭대기, 도중, 지금 차례로 바뀌어요', () => {
    const { v, day, walk, cutoffs, best } = setup('jirisan-jungsanri');
    const kinds = Array.from({ length: 60 }, (_, i) => hereAt(walk, v.shape, day, 33, best.start + reach(walk, 33) + i * 10, false, cutoffs).kind);
    expect([...new Set(kinds)]).toEqual(['top', 'mid', 'now']);
  });

  test('내려갈 때는 닿는 시각을 말해요', () => {
    const { v, day, walk } = setup('jirisan-jungsanri');
    const h = hereAt(walk, v.shape, day, 33, 840, true);
    expect(h.finish).toBeCloseTo(840 + walk.total - reach(walk, 33, true));
    expect(hereWords(h, day, '중산리', '중산리')).toMatchObject({ head: '이대로 내려가면', big: clock(h.finish) });
  });

  test('지금 돌아서야 할 때는 시각 대신 지금이라고 해요', () => {
    const { v, day, walk, cutoffs } = setup('jirisan-jungsanri');
    const w = hereWords(hereAt(walk, v.shape, day, 40, 930, false, cutoffs), day, '중산리', '중산리');
    expect(w.big).toBe('지금');
    expect(w.more).toMatch(/해가 지고 .+ 뒤예요\. 헤드랜턴/);
  });
});

describe('산길에서 가장 가까운 지점', () => {
  test('그 지점에 서 있으면 0m, 서울에서는 멀다고 해요', () => {
    const { v } = setup('jirisan-jungsanri');
    const [lat, lon] = v.terrain.points[20]!;
    expect(nearestPoint(v.terrain.points, v.shape, lat, lon, false)).toMatchObject({ point: 20 });
    expect(nearestPoint(v.terrain.points, v.shape, 37.5665, 126.978, false).away).toBeGreaterThan(200_000);
  });
  test('다른 길로 내려오는 코스는 지금 걷는 쪽에서만 찾아요', () => {
    const { v } = setup('juwangsan-jubong');
    const [lat, lon] = v.terrain.points[2]!;
    expect(nearestPoint(v.terrain.points, v.shape, lat, lon, false).point).toBeLessThanOrEqual(v.shape.topPoint);
    expect(nearestPoint(v.terrain.points, v.shape, lat, lon, true).point).toBeGreaterThanOrEqual(v.shape.topPoint);
  });
});
