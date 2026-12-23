import { describe, expect, it } from 'vitest';
import { readable, type Duration } from '../src/lib/genrank/extract.ts';
import { buildDay, buildWalk, MARGIN } from '../src/lib/plan.ts';
import { claimsFor, every, halves, mixedAnswer, views } from '../src/lib/site.ts';
import { judge, saidTag, toldOf, toldTotal, trust, trustWords } from '../src/lib/told.ts';

const said = (quote: string, scope: Duration['scope'], minMinutes: number, maxMinutes = minMinutes): Duration => ({ quote, scope, minMinutes, maxMinutes, context: quote });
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

describe('시간 문장에 길 이름이 없을 때', () => {
  const near = (context: string, quote: string, scope: Duration['scope'], m: number): Duration => ({ quote, scope, minMinutes: m, maxMinutes: m, context });
  const undu = { any: ['운두령'], not: ['노동계곡'] };
  it('바로 곁 문장에서 길을 찾고 그 문장도 함께 돌려준다', () => {
    const d = near('추천코스: 운두령, 전망대, 정상.\n왕복 4시간 이내', '왕복 4시간 이내', '왕복', 240);
    expect(toldOf(d, undu, true)).toEqual({ kind: 'all', minutes: 240, lead: '추천코스: 운두령, 전망대, 정상.' });
  });
  it('멀리 떨어졌거나 다른 길이 섞이면 버린다', () => {
    expect(toldOf(near('운두령에서 시작해요.\n가\n나\n다\n왕복 4시간', '왕복 4시간', '왕복', 240), undu, true)).toBeNull();
    expect(toldOf(near('운두령에서 노동계곡으로 내려가요.\n왕복 4시간', '왕복 4시간', '왕복', 240), undu, true)).toBeNull();
  });
  it('날머리를 말하지 않아도 거리가 맞으면 같은 종주 길로 본다', () => {
    const yuilsa = { any: ['유일사'], all: ['당골'], km: 7.5 };
    expect(toldOf(said('유일사 코스이며, 7.5km에 4시간', '불명', 240), yuilsa, false)).toEqual({ kind: 'all', minutes: 240 });
    expect(toldOf(said('유일사 코스는 왕복 8.2km에 4시간', '왕복', 240), yuilsa, false)).toBeNull();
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
    expect(trustWords({ kind: 'all', minutes: 240 }, t, day, judge(t, 240, null))).toContain('해가 지고');
  });
});

it('화면에 쓰는 AI의 말은 답변 원문에 그대로 있다', () => {
  for (const v of views) for (const c of claimsFor(v)) {
    expect(every.some((l) => l.answer === c.answer && [c.quote, c.lead ?? ''].every((q) => readable(l.answer.responseText).includes(q))), v.course.slug).toBe(true);
  }
});

it('관리 기관이 안내한 폭 안에 드는 말은 틀렸다고 하지 않는다', () => {
  const t = { start: 640, finish: 940, over: 27, gate: null };
  expect(judge(t, 240, 240)).toBe('fine');
  expect(judge(t, 200, 240)).toBe('short');
  expect(judge(t, 240, null)).toBe('short');
});
it('쉬는 시간까지 넣어 말한 답에는 쉬는 시간을 더하지 않는다', () => {
  const d = said('성판악은 휴식까지 포함해 왕복 9시간', '왕복', 540);
  expect(toldTotal(toldOf(d, words, true)!, walk, 30)).toBe(510);
});
it('다른 코스 이야기는 그 코스 화면에 나오지 않는다', () => {
  for (const v of views) for (const c of claimsFor(v)) {
    const text = `${c.lead ?? ''} ${c.quote}`;
    expect(v.course.words.any.some((w) => text.includes(w)), `${v.course.slug}: ${text}`).toBe(true);
    expect(v.course.words.not?.some((w) => text.includes(w)) ?? false, `${v.course.slug}: ${text}`).toBe(false);
  }
});

it('순환 길의 시간은 온 길로 내려오는 코스와 견주지 않는다', () => {
  expect(toldOf(said('성판악 순환 코스 5시간', '왕복', 300), words, true)).toBeNull();
});
it('그 말대로 나서면 걸리는 마감도 알려 준다', () => {
  const v = views.find((x) => x.course.slug === 'hambaeksan-manhangjae')!;
  const w = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
  const d = buildDay('2026-12-25', v.terrain.center);
  const t = trust({ kind: 'all', minutes: 30 }, w, d, v.rest, v.cutoffs);
  expect(trustWords({ kind: 'all', minutes: 30 }, t, d, 'short')).toContain('함백산 입구 마감(15:00)에도 늦어요.');
});

describe('올라가는 시간만 적은 답', () => {
  it('공식 오르막 시간과 맞고 왕복의 60%에 못 미치는 말만 고른다', () => {
    expect(halves.length).toBeGreaterThan(0);
    for (const h of halves) {
      expect(h.v.official.officialMinutes, h.v.course.slug).toBeTruthy();
      expect(Math.abs(h.c.minutes - h.up) / h.up, h.v.course.slug).toBeLessThanOrEqual(0.3);
      expect(h.c.minutes / h.real, h.v.course.slug).toBeLessThan(0.65);
    }
  });
  it('편도라고 밝힌 문장은 고르지 않는다', () => {
    for (const h of halves) expect(`${h.c.lead ?? ''} ${h.c.quote}`, h.v.course.slug).not.toMatch(/편도|올라가|오르는|상행/);
  });
  it('한 답 안에서 왕복이라고 밝힌 산과 밝히지 않은 산을 함께 찾는다', () => {
    expect(mixedAnswer!.round!.quote).toContain('왕복');
    expect(mixedAnswer!.half.every((h) => h.c.answer === mixedAnswer!.answer)).toBe(true);
  });
});

it('AI의 시간 아래에는 고른 조건에서 모자란 걷는 시간을 적는다', () => {
  const said = (total: number, vague?: true) => ({ kind: 'all' as const, minutes: total, total, ...(vague && { vague }) });
  expect(saidTag(said(240), 'short', 370)).toBe('걷는 시간만 2시간 10분 모자라요');
  expect(saidTag(said(540), 'long', 480)).toBe('넉넉하게 말했어요');
  expect(saidTag(said(540), 'long', 580)).toBe('이 조건에서는 걷는 시간만 40분 모자라요');
  expect(saidTag(said(300, true), 'short', 480)).toContain('편도라고 밝히지 않았어요');
});
