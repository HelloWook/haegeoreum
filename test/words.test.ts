import { describe, expect, it } from 'vitest';
import { views } from '../src/lib/site.ts';
import { buildDay, buildWalk, blockedBy, makePlan, ofSeason, Trail, turnBack } from '../src/lib/plan.ts';
import { cutoffNote, toward, verdictWords, partsWords, riskWords } from '../src/lib/words.ts';

const say = (slug: string, start: number, gates = false) => {
  const v = views.find((x) => x.course.slug === slug)!;
  const day = buildDay('2026-12-25', v.terrain.center);
  const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
  const plan = makePlan(new Trail(v.terrain), walk, day, start);
  const cutoffs = gates ? ofSeason(v.cutoffs, day.date) : [];
  return verdictWords(plan, day, blockedBy(walk, start, cutoffs), { turn: turnBack(walk, v.shape, day, start, cutoffs), start: v.course.start });
};

describe('다녀오면 어떻게 되는지 말하기', () => {
  it('늦게 나서면 해가 진 뒤라는 것부터 말하고 돌아설 때를 덧붙인다', () => {
    expect(say('hambaeksan-manhangjae', 850)).toMatch(/^꼭대기까지 다녀오면 17:21, 해가 지고 8분 뒤예요\. 14:\d\d에 돌아서면 15:\d\d에 만항재로 돌아와요\.$/);
  });
  it('해는 남아도 두 시간 여유가 없으면 넘긴 만큼을 말한다', () => {
    expect(say('hambaeksan-manhangjae', 780)).toMatch(/^꼭대기까지 다녀오면 16:11, 하산 마감을 58분 넘겨요\./);
  });
  it('제때 나서면 남은 해를 말한다', () => {
    expect(say('hambaeksan-manhangjae', 660)).toMatch(/^다 내려오면 \d\d:\d\d, 쉬는 시간까지 .+이에요\. 해 지기 .+ 전이에요\.$/);
  });
  it('받침에 맞는 조사를 붙인다', () => {
    expect([toward('만항재'), toward('사직공원'), toward('서울')]).toEqual(['만항재로', '사직공원으로', '서울로']);
  });
});

it('도중 마감에도 늦으면 해가 진다는 말 다음에 덧붙인다', () => {
  expect(say('hambaeksan-manhangjae', 850, true)).toMatch(/^꼭대기까지 다녀오면 .+뒤예요\. 함백산 입구 마감\(15:00\)에도 늦어요\. /);
});
it('늦게 끝나는 계획도 해 뜨기 전에 나서면 헤드랜턴을 말한다', () => {
  expect(say('hallasan-seongpanak', 440)).toMatch(/꼭대기까지 다녀오면 .+헤드랜턴을 챙기세요\.$/);
});
it('마감을 모르는 곳을 마감이 없는 곳이라고 하지 않는다', () => {
  expect(cutoffNote([], [], '2026-12-25')).toContain('확인하지 못했어요');
  expect(cutoffNote([], [{ beforeSunrise: 120 }], '2026-12-25')).toBe('해 뜨기 2시간 전부터 해가 질 때까지만 들어갈 수 있어요.');
});

describe('첫 화면의 걸리는 시간', () => {
  it('마른 길, 눈길로 늘어난 만큼, 쉬기를 더하면 전체 시간이 된다', () => {
    expect(partsWords(161, 224, 30, 'normal', true)).toBe('마른 길 2시간 40분 + 눈길 34분 + 쉬기 30분');
    expect(partsWords(160, 390, 30, 'slow', true)).toContain('눈길과 느린 걸음 3시간 20분');
    expect(partsWords(160, 190, 30, 'normal', false)).toBe('걷기 2시간 40분 + 쉬기 30분');
    expect(partsWords(160, 193, 30, 'fast', true)).toBe('걷기 2시간 43분 + 쉬기 30분');
  });
  it('하산 마감을 15분도 넘기지 않으면 위험하다고 하지 않는다', () => {
    const day = buildDay('2026-12-25', { lat: 37, lon: 128 });
    expect(riskWords('AI 말만 믿고', 600, day.sunset - 110, day)).toBeNull();
    expect(riskWords('AI 말만 믿고', 850, day.sunset + 8, day)).toMatchObject({ why: 'AI 말만 믿고 14:10에 나서면', how: '해가 지고 8분 뒤에 내려와요' });
    expect(riskWords('마감에만 맞춰', 850, day.sunset - 60, day)!.how).toBe('하산 마감을 1시간 넘겨 내려와요');
  });
  it('눈길이나 느린 걸음이면 고른 조건으로 말하고, 마른 길이면 몇 시인지 덧붙인다', () => {
    const day = buildDay('2026-12-25', { lat: 37, lon: 128 });
    expect(riskWords('AI 말만 믿고', 700, 1100, day, 1050)).toMatchObject({ at: '18:20', easy: '11:40에 나서면 마른 길을 보통 걸음으로 걸어도 17:30에 내려와요.' });
    expect(riskWords('AI 말만 믿고', 700, 1050, day, 1050)!.easy).toBe('');
  });
});
