import { describe, expect, it } from 'vitest';
import type { Duration } from '../src/lib/genrank/extract.ts';
import { buildDay, buildWalk, MARGIN } from '../src/lib/plan.ts';
import { claimsFor, latest, views } from '../src/lib/site.ts';
import { toldOf, trust, trustWords } from '../src/lib/told.ts';

const said = (quote: string, scope: Duration['scope'], minMinutes: number, maxMinutes = minMinutes): Duration => ({ quote, scope, minMinutes, maxMinutes });
const words = { any: ['성판악'], not: ['관음사'] };

describe('AI가 말한 시간 고르기', () => {
  it('왕복은 전체, 편도는 꼭대기까지로 읽고 폭이 있으면 넉넉한 쪽을 쓴다', () => {
    expect(toldOf(said('성판악 왕복 8~9시간', '왕복', 480, 540), words, true)).toEqual({ kind: 'all', minutes: 540 });
    expect(toldOf(said('성판악에서 편도 5시간', '편도', 300), words, true)).toEqual({ kind: 'up', minutes: 300 });
  });
  it('다른 길 이야기와 왕복인지 모르는 시간은 버린다', () => {
    expect(toldOf(said('관음사로 올라 성판악으로 9시간', '왕복', 540), words, true)).toBeNull();
    expect(toldOf(said('영실 왕복 4시간', '왕복', 240), words, true)).toBeNull();
    expect(toldOf(said('성판악 5시간', '불명', 300), words, true)).toBeNull();
  });
});

const jirisan = views.find((v) => v.course.slug === 'jirisan-jungsanri')!;
const walk = buildWalk(jirisan.terrain, jirisan.shape, { pace: 'normal', snow: false, rest: jirisan.rest });
const day = buildDay('2026-12-25', jirisan.terrain.center);

describe('그 말대로 나서면', () => {
  it('실제 걷는 시간과 같게 말했으면 하산 마감을 넘기지 않는다', () => {
    const t = trust({ kind: 'all', minutes: walk.total - jirisan.rest }, walk, day, jirisan.rest);
    expect(t.finish).toBeLessThanOrEqual(day.sunset - MARGIN);
    expect(t.over).toBeGreaterThan(-6);
  });
  it('4시간 짧게 말했으면 4시간 늦게 내려오고, 해가 진 뒤라고 적는다', () => {
    const t = trust({ kind: 'all', minutes: walk.total - jirisan.rest - 240 }, walk, day, jirisan.rest);
    expect(t.over).toBeGreaterThan(234);
    expect(t.over).toBeLessThanOrEqual(240);
    expect(trustWords(t, day)).toContain('해가 지고');
  });
});

it('화면에 쓰는 AI의 말은 답변 원문에 그대로 있다', () => {
  for (const v of views) for (const c of claimsFor(v)) {
    expect(latest.some((l) => l.answer === c.answer && l.answer.responseText.includes(c.quote)), v.course.slug).toBe(true);
  }
});
