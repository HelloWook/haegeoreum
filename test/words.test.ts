import { describe, expect, it } from 'vitest';
import { views } from '../src/lib/site.ts';
import { buildDay, buildWalk, makePlan, Trail, turnBack } from '../src/lib/plan.ts';
import { toward, verdictWords } from '../src/lib/words.ts';

const say = (slug: string, start: number) => {
  const v = views.find((x) => x.course.slug === slug)!;
  const day = buildDay('2026-12-25', v.terrain.center);
  const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
  const plan = makePlan(new Trail(v.terrain), walk, day, start);
  return verdictWords(plan, day, null, { turn: turnBack(walk, v.shape, day, start), start: v.course.start });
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
