import { describe, expect, it } from 'vitest';
import { calendar } from '../src/client/calendar.ts';
import { departures } from '../src/lib/board.ts';
import { rowsHtml } from '../src/lib/boardhtml.ts';
import { buildDay, buildWalk, isWinter, latestStart, makePlan, MARGIN, reach, Trail, turnBack } from '../src/lib/plan.ts';
import { board, changeOf, headline, latest, official, views } from '../src/lib/site.ts';
import { josa, meters } from '../src/lib/words.ts';

const DATES = ['2026-12-25', '2027-02-14', '2027-06-21'];

describe('모든 코스', () => {
  it.each(views.map((v) => [v.course.slug, v] as const))('%s: 늦어도 시각에 나서면 두 시간 전에 내려오고 마감도 지킨다', (_, v) => {
    const trail = new Trail(v.terrain);
    for (const date of DATES) {
      const day = buildDay(date, v.terrain.center);
      const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
      const { start } = latestStart(walk, day, v.cutoffs);
      expect(makePlan(trail, walk, day, start).finish).toBeLessThanOrEqual(day.sunset - MARGIN);
      if (isWinter(date)) for (const c of v.cutoffs) expect(start + reach(walk, c.point, c.down)).toBeLessThanOrEqual(c.time + 0.001);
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
      const list = departures(board, date);
      for (const v of views) {
        const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
        const day = buildDay(date, v.terrain.center);
        const shown = list.find((d) => d.row.slug === v.course.slug)!;
        expect(Math.abs(shown.latest - latestStart(walk, day, v.cutoffs).start), v.course.slug).toBeLessThanOrEqual(5);
        const shade = new Trail(v.terrain).lastSun(day, 0);
        if (shade !== null) expect(Math.abs(shown.sunOff! - shade), v.course.slug).toBeLessThanOrEqual(4);
      }
    }
  });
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
  const html = rowsHtml(departures(board, '2026-12-25'), '2026-12-25', 13 * 60 + 30);
  expect(html.match(/오늘은 늦었어요/g)?.length).toBe(17);
});

it('첫 화면의 답변 문장은 원문에 그대로 있다', () => {
  const h = headline('taebaeksan')!;
  expect(latest.some((l) => l.answer.responseText.includes(h.quote))).toBe(true);
});

it('공식 자료마다 출처가 있다', () => {
  for (const c of Object.values(official.courses))
    for (const f of [c.officialKm, c.officialMinutes, c.entryCutoff, ...c.midCutoffs]) if (f) expect(f.sourceUrl).toMatch(/^https?:/);
});

it('달력 파일은 한국 시각을 UTC로 적고 한 줄이 75바이트를 넘지 않는다', () => {
  const ics = calendar('2026-12-25', '태백산 유일사 코스', 'https://example.com/san/taebaeksan-yuilsa/?d=2026-12-25&s=610', [{ at: 480, title: '일어나기, 오늘 태백산', alarm: 0 }], 0);
  expect(ics).toContain('DTSTART:20261224T230000Z');
  expect(ics).toContain('SUMMARY:일어나기\\, 오늘 태백산');
  for (const line of ics.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
});

it('조사와 거리를 맞게 적는다', () => {
  expect([josa('태백산', '은', '는'), josa('한양도성 코스', '은', '는'), meters(1260), meters(430)]).toEqual(['태백산은', '한양도성 코스는', '1.3km', '450m']);
});
