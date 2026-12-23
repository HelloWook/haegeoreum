import { describe, expect, it } from 'vitest';
import { calendar } from '../src/client/calendar.ts';
import { byHeard, departures, forQuestion } from '../src/lib/board.ts';
import { rowsHtml } from '../src/lib/boardhtml.ts';
import { blockedBy, buildDay, buildWalk, fireSeason, inForce, lastEntry, latestStart, makePlan, MARGIN, ofSeason, opensAt, reach, Trail, turnBack } from '../src/lib/plan.ts';
import { board, changeOf, every, fresh, latest, official, questions, quotesFor, views } from '../src/lib/site.ts';
import { askWords, blockedWords, josa, meters, plain, saidSo } from '../src/lib/words.ts';

const DATES = ['2026-12-25', '2027-02-14', '2027-06-21'];

describe('모든 코스', () => {
  it.each(views.map((v) => [v.course.slug, v] as const))('%s: 늦어도 시각에 나서면 두 시간 전에 내려오고 마감도 지킨다', (_, v) => {
    const trail = new Trail(v.terrain);
    for (const date of DATES) {
      const day = buildDay(date, v.terrain.center);
      const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
      const { start } = latestStart(walk, day, v.cutoffs, v.opens);
      expect(makePlan(trail, walk, day, start).finish).toBeLessThanOrEqual(day.sunset - MARGIN);
      for (const c of ofSeason(v.cutoffs, date)) expect(start + reach(walk, c.point, c.down)).toBeLessThanOrEqual(c.time + 0.001);
    }
  });

  it.each(views.map((v) => [v.course.slug, v] as const))('%s: 길 길이가 관리 기관 안내와 25%% 안으로 맞는다', (_, v) => {
    const km = v.official.officialKm;
    if (!km) return;
    const mine = (v.terrain.totalM / 1000) * (km.scope === '왕복' ? 2 : 1);
    expect(Math.abs(mine - km.value) / km.value).toBeLessThan(0.26);
  });

  it('목록과 코스 화면의 출발 시각이 같다', () => {
    for (const date of DATES) {
      const list = departures(board, date, 'normal', false);
      for (const v of views) {
        const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
        const day = buildDay(date, v.terrain.center);
        const shown = list.find((d) => d.row.slug === v.course.slug)!;
        expect(Math.abs(shown.latest - latestStart(walk, day, v.cutoffs, v.opens).start), v.course.slug).toBeLessThanOrEqual(5);
        const shade = new Trail(v.terrain).lastSun(day, 0);
        if (shade !== null) expect(Math.abs(shown.sunOff! - shade), v.course.slug).toBeLessThanOrEqual(4);
      }
    }
  });
});

describe('하루에 다녀올 수 없는 날', () => {
  const v = views.find((x) => x.course.slug === 'hallasan-seongpanak')!;
  const day = buildDay('2026-12-26', v.terrain.center);
  const slow = buildWalk(v.terrain, v.shape, { pace: 'slow', snow: true, rest: v.rest });

  it('문 여는 시각보다 이른 출발을 권하지 않고 늦는다고 적는다', () => {
    const best = latestStart(slow, day, v.cutoffs, v.opens);
    expect(best).toMatchObject({ possible: false, start: 6 * 60 });
    expect(askWords('성판악', best.start, best)[1]).toBe('성판악에서 출발해도 늦어요');
    const row = departures(board, '2026-12-26', 'slow', true).find((d) => d.row.slug === v.course.slug)!;
    expect(row.possible).toBe(false);
    expect(rowsHtml([row], '2026-12-26', null)).toContain('해가 짧아요');
  });
  it('어느 코스도 문 여는 시각 전에 나서라고 하지 않는다', () => {
    for (const x of views) for (const pace of ['slow', 'normal', 'fast'] as const) for (const snow of [false, true]) {
      const d = buildDay('2027-01-02', x.terrain.center);
      const walk = buildWalk(x.terrain, x.shape, { pace, snow, rest: x.rest });
      expect(latestStart(walk, d, x.cutoffs, x.opens).start, x.course.slug).toBeGreaterThanOrEqual(opensAt(x.opens, d.date, d.sunrise));
    }
  });
  it('조금 늦으면 꼭대기에서 덜 쉬고, 돌아설 시각은 늦게 나설수록 당겨지지 않는다', () => {
    const j = views.find((x) => x.course.slug === 'jirisan-jungsanri')!;
    const d = buildDay('2026-12-25', j.terrain.center);
    const walk = buildWalk(j.terrain, j.shape, { pace: 'normal', snow: true, rest: j.rest });
    const best = latestStart(walk, d, j.cutoffs, j.opens).start;
    const late = turnBack(walk, j.shape, d, best + 10, ofSeason(j.cutoffs, d.date));
    expect(late.kind).toBe('top');
    expect(late.time).toBeGreaterThanOrEqual(turnBack(walk, j.shape, d, best, ofSeason(j.cutoffs, d.date)).time);
    expect(late.finish).toBeLessThanOrEqual(d.sunset - MARGIN);
  });
  it('들머리 마감이 지나면 들어갈 수 없다고 적고, 도중 마감에 걸리면 그 앞에서 돌아선다', () => {
    const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
    expect(blockedWords(blockedBy(walk, 12 * 60 + 30, v.cutoffs)!)).toContain('들어갈 수 없어요');
    const turn = turnBack(walk, v.shape, day, 11 * 60, v.cutoffs);
    const gate = v.cutoffs.find((c) => c.at.includes('진달래밭'))!;
    expect(turn.kind).toBe('mid');
    expect(turn.point).toBeLessThan(gate.point);
  });
});

it('아침 어둠을 하산길 어둠으로 세지 않는다', () => {
  const v = views.find((x) => x.course.slug === 'seoraksan-osaek')!;
  const day = buildDay('2026-12-25', v.terrain.center);
  const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
  const plan = makePlan(new Trail(v.terrain), walk, day, 300);
  expect(plan.minutes.dark).toBeGreaterThan(30);
  expect(plan.darkMinutes).toBe(0);
});

it('답변의 마크다운 기호를 걷어 낸다', () => {
  expect(plain('- **태백산** `유일사` [안내](https://a.b) *4시간*')).toBe('태백산 유일사 안내 4시간');
});

describe('돌아설 시각', () => {
  it.each(views.map((v) => [v.course.slug, v] as const))('%s: 언제 나서도 나선 뒤에 돌아서고 하산 마감 전에 내려온다', (_, v) => {
    const day = buildDay('2026-12-25', v.terrain.center);
    const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
    for (let start = 300; start <= 1080; start += 10) {
      const turn = turnBack(walk, v.shape, day, start);
      if (turn.kind === 'never') continue;
      expect(turn.time).toBeGreaterThan(start);
      expect(turn.finish).toBeGreaterThan(turn.time);
      expect(turn.finish).toBeLessThanOrEqual(day.sunset - MARGIN);
    }
    expect(turnBack(walk, v.shape, day, day.sunset - MARGIN).kind).toBe('never');
    expect(turnBack(walk, v.shape, day, latestStart(walk, day).start).kind).toBe('top');
  });
});

it('지난주와 견줄 때 두 주에 모두 있는 질문만 센다', () => {
  const slug = latest[0]!.found.mountains[0]!.slug;
  const same = latest.filter((l) => l.answer.questionSlug === latest[0]!.answer.questionSlug);
  expect(changeOf(slug, latest, [])).toBeNull();
  expect(changeOf(slug, latest, same)).toBe(0);
  expect(changeOf(slug, latest, same.map((l) => ({ ...l, found: { ...l.found, mountains: [] } })))).toBe('new');
});

it('늦은 시각이 지난 산은 늦었다고 적는다', () => {
  const html = rowsHtml(departures(board.map((r) => ({ ...r, notices: [] })), '2026-12-25', 'normal', false), '2026-12-25', 13 * 60 + 30);
  expect(html.match(/오늘은 늦었어요/g)?.length).toBe(23);
});

it('공식 자료마다 출처가 있다', () => {
  for (const c of Object.values(official.courses))
    for (const f of [c.officialKm, c.officialMinutes, c.entryCutoff, ...c.midCutoffs]) if (f) expect(f.sourceUrl).toMatch(/^https?:/);
});

it('달력 파일은 한국 시각을 UTC로 적고 한 줄이 75바이트를 넘지 않는다', () => {
  const ics = calendar('taebaeksan-yuilsa', '2026-12-25', '태백산 유일사 코스', 'https://example.com/san/taebaeksan-yuilsa/?d=2026-12-25&s=610', [{ at: 480, title: '일어나기, 오늘 태백산', alarm: 0 }], 0);
  expect(ics).toContain('DTSTART:20261224T230000Z');
  expect(ics).toContain('SUMMARY:일어나기\\, 오늘 태백산');
  for (const line of ics.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
});

it('조사와 거리를 맞게 적는다', () => {
  expect([josa('태백산', '은', '는'), josa('한양도성 코스', '은', '는'), meters(1260), meters(430)]).toEqual(['태백산은', '한양도성 코스는', '1.3km', '450m']);
  expect([josa('Claude Haiku 5.5', '은', '는'), josa('Gemini 3.6', '은', '는'), josa('Google AI Mode', '은', '는')]).toEqual(['Claude Haiku 5.5는', 'Gemini 3.6은', 'Google AI Mode는']);
});

it('관리 기관이 왕복 시간을 안내한 코스는 그 시간대로 걷는다', () => {
  const total = (slug: string) => {
    const v = views.find((x) => x.course.slug === slug)!;
    return Math.round(buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: 0 }).total);
  };
  expect([total('sobaeksan-cheondong'), total('hallasan-seongpanak'), total('jirisan-jungsanri')]).toEqual([360, 540, 480]);
});

it('입산 마감에 맞춘 입산은 도중 마감도 지킨다', () => {
  for (const v of views.filter((x) => x.cutoffs.length)) {
    const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: 0 });
    expect(blockedBy(walk, lastEntry(walk, v.cutoffs) - 0.001, v.cutoffs), v.course.slug).toBeNull();
  }
});

it('겨울 높은 산은 눈길로 시작하고, 직접 고르면 그대로 따른다', () => {
  const at = (snow: boolean | null, date = '2026-12-26') => departures(board, date, 'normal', snow).find((d) => d.row.slug === 'taebaeksan-yuilsa')!.latest;
  expect(at(null)).toBe(at(true));
  expect(at(null)).toBeLessThan(at(false));
  expect(at(null, '2026-11-20')).toBe(at(false, '2026-11-20'));
  const low = departures(board, '2026-12-26').find((d) => d.row.slug === 'inwangsan')!.latest;
  expect(low).toBe(departures(board, '2026-12-26', 'normal', false).find((d) => d.row.slug === 'inwangsan')!.latest);
});

it('질문을 고르면 그 질문의 답변 수로 많이 권한 산부터 놓는다', () => {
  const q = questions[0]!;
  const list = byHeard(departures(forQuestion(board, q.slug), '2026-12-26'));
  const counts = list.map((d) => d.row.heard!.count);
  expect(counts).toEqual(counts.toSorted((a, b) => b - a));
  expect(list.every((d) => d.row.heard!.total === q.answers.length)).toBe(true);
});

it('통제된 산은 목록에서 통제라고 적는다', () => {
  const html = rowsHtml(departures(board, '2026-12-26').filter((d) => d.row.slug === 'seoraksan-osaek'), '2026-12-26', null);
  expect(html).toContain('통제');
  expect(html).toContain('gone');
});

it('인용문 받침에 맞춰 라고와 이라고를 고른다', () => {
  expect(['왕복 약 20~30분', '4시간이면 됩니다.', '약 3시간 걸려요', '4시간 코스'].map(saidSo)).toEqual(['이라고', '라고', '라고', '라고']);
});

describe('관리 기관이 안내한 구간 시간', () => {
  const walked = (slug: string) => {
    const v = views.find((x) => x.course.slug === slug)!;
    return { v, walk: buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: 0 }) };
  };
  it('올라가는 시간과 내려오는 시간을 안내대로 나눈다', () => {
    const split = (slug: string) => {
      const { walk } = walked(slug);
      return [walk.topAt, walk.total - walk.topAt].map(Math.round);
    };
    expect(split('jirisan-jungsanri')).toEqual([240, 240]);
    expect(split('seoraksan-osaek')).toEqual([240, 240]);
    expect(split('hallasan-seongpanak')).toEqual([270, 270]);
    expect(split('juwangsan-jubong')).toEqual([95, 185]);
    expect(split('odaesan-birobong')).toEqual([100, 110]);
    expect(split('seoraksan-ulsanbawi')).toEqual([120, 120]);
    expect(split('songnisan-munjangdae')).toEqual([210, 210]);
    expect(split('taebaeksan-yuilsa')).toEqual([135, 135]);
  });
  it('대피소와 갈림길에도 안내한 때에 닿는다', () => {
    const at = (slug: string, gate: string) => {
      const { v, walk } = walked(slug);
      return Math.round(reach(walk, v.cutoffs.find((c) => c.at.includes(gate))!.point));
    };
    expect(at('hambaeksan-manhangjae', '함백산 입구')).toBe(60);
    expect(at('hallasan-seongpanak', '진달래밭통제소')).toBe(180);
    expect(at('jirisan-jungsanri', '로타리')).toBe(130);
  });
  it('내려오는 시간을 모르면 표준보다 짧게 잡지 않는다', () => {
    for (const v of views.filter((x) => !x.official.officialRoundTrip && !x.official.legs?.length)) {
      const opt = { pace: 'normal' as const, snow: false, rest: 0 };
      const down = (official?: typeof v.shape.official) => {
        const w = buildWalk(v.terrain, { ...v.shape, official }, opt);
        return w.total - w.topAt;
      };
      expect(down(v.shape.official), v.course.slug).toBeGreaterThanOrEqual(down() - 0.001);
    }
  });
});

it('철마다 그 철의 마감과 문 여는 때를 쓴다', () => {
  const at = (slug: string, date: string) => {
    const v = views.find((x) => x.course.slug === slug)!;
    return [ofSeason(v.cutoffs, date)[0]?.time, opensAt(v.opens, date, buildDay(date, v.terrain.center).sunrise)];
  };
  expect(at('bukhansan-baegundae', '2027-01-10')).toEqual([16 * 60, 4 * 60]);
  expect(at('bukhansan-baegundae', '2027-03-10')).toEqual([17 * 60, 4 * 60]);
  expect(at('taebaeksan-yuilsa', '2027-03-10')).toEqual([15 * 60, 4 * 60]);
  expect(at('taebaeksan-yuilsa', '2027-07-10')).toEqual([16 * 60, 3 * 60]);
  expect(at('hallasan-seongpanak', '2026-10-10')).toEqual([11 * 60 + 30, 5 * 60 + 30]);
  expect(at('hallasan-seongpanak', '2027-01-10')[1]).toBe(6 * 60);
  expect(at('hallasan-yeongsil', '2027-07-10')[1]).toBe(5 * 60);
  expect(at('deogyusan-gondola', '2027-01-10')[1]).toBe(9 * 60);
  const [none, open] = at('seoraksan-ulsanbawi', '2026-12-25');
  expect(none).toBeUndefined();
  expect(open).toBeGreaterThan(5 * 60 + 25);
  expect(open).toBeLessThan(5 * 60 + 50);
});

it('고도 자료가 1,000m 아래로 재는 문장대도 겨울에는 눈길로 본다', () => {
  const at = (snow: boolean | null) => departures(board, '2026-12-26', 'normal', snow).find((d) => d.row.slug === 'songnisan-munjangdae')!.latest;
  expect(at(null)).toBe(at(true));
});

it('이번 주에 새로 나왔다는 시간은 앞선 주에 없던 것이다', () => {
  for (const { s, c } of fresh)
    for (const { finding, answer } of quotesFor(s.v.mountain.slug, every))
      if (answer.week !== c.answer.week) expect(finding.durations.map((d) => d.maxMinutes), s.v.course.slug).not.toContain(c.minutes);
});

it('봄과 가을 산불조심기간을 안다', () => {
  expect(['2027-01-31', '2027-02-01', '2027-05-15', '2027-05-16', '2027-11-20', '2026-12-25'].map(fireSeason)).toEqual([false, true, true, false, true, false]);
});

describe('내려올 때 걸리는 마감', () => {
  const at = (slug: string, date: string, opt: { pace?: 'slow' | 'normal'; snow?: boolean } = {}) => {
    const v = views.find((x) => x.course.slug === slug)!;
    const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, ...opt, rest: v.rest });
    return { v, walk, day: buildDay(date, v.terrain.center) };
  };
  it('여름에도 내려오는 곤돌라가 끊기기 전에 설천봉으로 돌아온다', () => {
    const { v, walk, day } = at('deogyusan-gondola', '2027-06-21');
    const best = latestStart(walk, day, v.cutoffs, v.opens);
    expect(best.cutoff?.at).toBe('내려오는 곤돌라');
    expect(best.start + walk.total).toBeLessThanOrEqual(16 * 60 + 30);
    expect(turnBack(walk, v.shape, day, best.start + 30, v.cutoffs).kind).toBe('never');
  });
  it('도중에 돌아설 때도 내려오는 길의 마감을 지킨다', () => {
    for (const opt of [{ pace: 'slow' as const, snow: true }, {}]) {
      const { v, walk, day } = at('hallasan-seongpanak', '2027-06-21', opt);
      const down = v.cutoffs.find((c) => c.at.startsWith('진달래밭대피소') && c.months?.[0] === 4)!;
      for (let start = 5 * 60; start < 13 * 60; start += 15) {
        const turn = turnBack(walk, v.shape, day, start, ofSeason(v.cutoffs, day.date));
        if (turn.kind !== 'mid' || turn.point < down.point) continue;
        expect(turn.time + reach(walk, down.point, true) - reach(walk, turn.point, true)).toBeLessThanOrEqual(down.time);
      }
    }
  });
});

it('오대산은 산불조심기간마다 통제로 적고, 그 사이에는 연다', () => {
  const { notices } = views.find((x) => x.course.slug === 'odaesan-birobong')!;
  expect(['2026-12-25', '2027-01-10', '2027-02-01', '2027-05-15', '2027-06-01', '2027-11-15', '2028-03-01'].map((d) => inForce(notices, d)?.shut ?? null)).toEqual([false, null, true, true, null, true, true]);
  expect(rowsHtml(departures(board, '2027-03-06').filter((d) => d.row.slug === 'odaesan-birobong'), '2027-03-06', null)).toContain('통제');
});

it('공단이 권한 시각은 늦어도 출발에만 쓰고 막혔다고 하지 않는다', () => {
  const v = views.find((x) => x.course.slug === 'gyebangsan-undu')!;
  const day = buildDay('2027-06-21', v.terrain.center);
  const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
  const best = latestStart(walk, day, v.cutoffs, v.opens);
  expect(best.start).toBe(10 * 60);
  expect(askWords('운두령', best.start, best)[0]).toBe('공단 권고를 지켜 다녀오려면 늦어도');
  expect(blockedBy(walk, 10 * 60 + 30, ofSeason(v.cutoffs, day.date))).toBeNull();
  expect(turnBack(walk, v.shape, day, 10 * 60 + 30, ofSeason(v.cutoffs, day.date)).kind).toBe('top');
});
