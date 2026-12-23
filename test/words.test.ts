import { describe, expect, it } from 'vitest';
import { views } from '../src/lib/site.ts';
import { buildDay, buildWalk, blockedBy, makePlan, ofSeason, Trail, turnBack } from '../src/lib/plan.ts';
import { cutoffNote, toward, verdictWords } from '../src/lib/words.ts';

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
    expect(say('hambaeksan-manhangjae', 660)).toMatch(/에 다 내려와요\. 해 지기 .+ 전이에요\.$/);
  });
  it('받침에 맞는 조사를 붙인다', () => {
    expect([toward('만항재'), toward('사직공원'), toward('서울')]).toEqual(['만항재로', '사직공원으로', '서울로']);
  });
});

it('도중 마감에도 늦으면 해가 진다는 말 다음에 덧붙인다', () => {
  expect(say('hambaeksan-manhangjae', 850, true)).toMatch(/^꼭대기까지 다녀오면 .+뒤예요\. 함백산 입구\(함백산방향\) 마감\(15:00\)에도 늦어요\. /);
});
it('늦게 끝나는 계획도 해 뜨기 전에 나서면 헤드랜턴을 말한다', () => {
  expect(say('hallasan-seongpanak', 440)).toMatch(/꼭대기까지 다녀오면 .+헤드랜턴이 있어야 해요\.$/);
});
it('마감을 모르는 곳을 마감이 없는 곳이라고 하지 않는다', () => {
  expect(cutoffNote([], [], '2026-12-25')).toContain('확인하지 못했어요');
  expect(cutoffNote([], [{ beforeSunrise: 120 }], '2026-12-25')).toBe('해 뜨기 2시간 전부터 해가 질 때까지만 들어갈 수 있어요.');
});
