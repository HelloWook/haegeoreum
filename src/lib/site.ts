import { existsSync, readFileSync } from 'node:fs';
import { courses, mountains, type Course, type Mountain } from '../../data/courses.ts';
import { extract, type Duration, type Extraction, type MountainFinding } from './genrank/extract.ts';
import { categoryUrl, entityUrl, loadGenrank, questionUrl, type Answer } from './genrank/load.ts';
import { duskAt, type Spot } from './dusk.ts';
import { buildDay, buildWalk, inForce, reach, snowy, type Cutoff, type CourseShape, type Day, type Months, type Notice, type Opening, type Walk } from './plan.ts';
import { addDays, todayKst } from './sun.ts';
import { judge, names, toldOf, toldTotal, trust, type Judged, type Told, type Trust } from './told.ts';
import { plain } from './words.ts';
import { AZ_COUNT, decodeHorizon, type TerrainFile } from './terrain.ts';

interface Sourced { value: number; /** 폭으로 안내했으면 짧은 쪽 */ low?: number; /** 인용 뒤에 더한 구간 */ plus?: string; /** 더한 구간이 다른 쪽에 있을 때 */ plusUrl?: string; scope: '왕복' | '편도' | '종주'; sourceUrl: string; quote: string }
interface OfficialCutoff { /** 겨울 시각. 달은 months */ time: string; months?: string; /** 나머지 철의 시각 */ summer?: string; /** 셋이 넘는 철마다의 시각. 있으면 time 대신 쓴다 */ bands?: { months: string; time: string }[]; /** 막지 않고 권하기만 한다 */ advised?: boolean; at: string; sourceUrl: string; quote: string }
/** 들머리에서 at 까지 오르는 데 걸린다고 안내한 시간(분) */
interface Leg { at: string; minutes: number; quote: string; sourceUrl: string }
interface Official {
  officialKm: Sourced | null;
  officialMinutes: Sourced | null;
  officialRoundTrip: Sourced | null;
  entryCutoff: OfficialCutoff | null;
  entryOpen: OfficialCutoff | null;
  entryRule?: { beforeSunrise: number; quote: string; sourceUrl: string };
  legs?: Leg[];
  midCutoffs: OfficialCutoff[];
  reservationRequired: boolean | null;
  closureNote: string | null;
  officialPageUrl: string;
}
interface OfficialFile {
  checkedOn: string;
  descentRule: { wording: string; agency: string; publishedOn: string; sourceUrl: string };
  courses: Record<string, Official>;
}

const read = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8'));
export const official = read<OfficialFile>('data/official.json');
export const buildDate = addDays(todayKst(), 1);
export const genrank = loadGenrank();
export const isSample = genrank.source === 'fixture';

/** 관리 기관 누리집에서 확인한 공지. 날짜가 있는 공지는 공지일부터 두 주만 보인다. */
export const NOTICES: Record<string, Notice[]> = {
  seoraksan: [
    { note: '12월 22일 공지로는 대설 때문에 대부분 막혔어요', until: '2027-01-05', shut: true, snow: true },
    { note: '12월 22일에 대설로 대부분 막혔던 산이에요. 지금 열렸는지는 날마다 달라요', until: '2027-02-28', shut: false, snow: true },
  ],
  odaesan: [
    { note: '12월 17일 공지로는 비로봉 구간에 눈이 1m 넘게 쌓여 안전장비가 꼭 있어야 해요', until: '2026-12-31', shut: false, snow: true },
    // 국립공원공단 상원사 코스 안내: 「국립공원 산불조심기간(2.1.~5.15., 11.15.~12.15. 기상상황에 따라 상이하게 달라질 수 있음)에는 상원사주차장부터 적멸보궁까지 산행이 가능하다」
    { note: '산불조심기간에는 적멸보궁까지만 올라갈 수 있어요. 날짜는 날씨에 따라 달라져요', yearly: [['02-01', '05-15'], ['11-15', '12-15']], shut: true, snow: false },
  ],
};

/** 도중의 마감이 걸린 곳. at 의 글자로는 자리를 알 수 없어 지점 이름과 짝지어 둔다. */
const GATES: Record<string, { match: string; point: (t: TerrainFile) => number; down?: boolean }[]> = {
  'hallasan-seongpanak': [
    { match: '진달래밭통제소', point: (t) => nearestTo(t, 33.3706, 126.5567) },
    { match: '하산 시작', point: (t) => t.points.length - 1, down: true },
    { match: '진달래밭대피소', point: (t) => nearestTo(t, 33.3706, 126.5567), down: true },
  ],
  'jirisan-jungsanri': [{ match: '로타리', point: (t) => stopAt(t, '법계사') }],
  'hallasan-yeongsil': [{ match: '윗세오름', point: (t) => t.points.length - 1, down: true }],
  // 만항재에서 기원단까지 2.0km, 거기서 꼭대기까지 1.1km
  'hambaeksan-manhangjae': [{ match: '함백산 입구', point: (t) => Math.round((stopAt(t, '함백산 정상') * 2) / 3.1) }],
  // 일주문에서 단풍터널 400m를 지나면 금선계곡이다
  'naejangsan-sinseonbong': [{ match: '금선계곡 입구', point: (t) => Math.round((400 / t.totalM) * (t.points.length - 1)) }],
  'deogyusan-gondola': [{ match: '내려오는 곤돌라', point: () => 0, down: true }],
  'odaesan-birobong': [{ match: '적멸보궁', point: (t) => nearestTo(t, 37.78972, 128.55622) }],
  // 계곡 길로 돌아올 때도 지나는 갈림길이라 가까운 점으로 찾지 않고, 주봉까지 3.1km 가운데 1.2km로 둔다
  'juwangsan-jubong': [{ match: '기암교', point: (t) => Math.round((stopAt(t, '주봉') * 1.2) / 3.1) }],
  'dobongsan-sinseondae': [{ match: '서원교', point: (t) => nearestTo(t, 37.6879, 127.02812) }],
  'gyeryongsan-donghaksa': [{ match: '세진정', point: (t) => nearestTo(t, 36.35311, 127.22141) }],
};

const stopAt = (t: TerrainFile, name: string) => t.stops.find((s) => s.name === name)!.at;
function nearestTo(t: TerrainFile, lat: number, lon: number): number {
  let best = 0;
  const d = (i: number) => (t.points[i]![0] - lat) ** 2 + ((t.points[i]![1] - lon) * 0.8) ** 2;
  t.points.forEach((_, i) => d(i) < d(best) && (best = i));
  return best;
}
/** 안내한 구간의 끝이 우리 산길의 몇 번째 점인지. 지점 이름, 마감이 걸린 곳, 꼭대기까지 거리의 비율 가운데 하나로 적혀 있다. */
function legPoint(slug: string, t: TerrainFile, top: number, at: string): number {
  const stop = t.stops.find((s) => s.name === at);
  if (stop) return stop.at;
  const gate = GATES[slug]?.find((g) => at.includes(g.match));
  if (gate) return gate.point(t);
  const [part, whole] = at.split('/').map(Number);
  if (!part || !whole) throw new Error(`${slug}: 「${at}」이 어디인지 알 수 없습니다.`);
  return Math.round((top * part) / whole);
}
/** '11-3' 과 그 나머지 철 */
function seasons(months = '11-3'): [Months, Months] {
  const [from, to] = months.split('-').map(Number) as Months;
  return [[from, to], [(to % 12) + 1, ((from + 10) % 12) + 1]];
}
/** 철마다 다른 시각을 둘로 편다. */
function bySeason(c: OfficialCutoff, months = c.months): { time: number; months?: Months }[] {
  if (c.bands) return c.bands.map((b) => ({ time: minutes(b.time), months: b.months.split('-').map(Number) as Months }));
  const [winter, summer] = seasons(months);
  return c.summer ? [{ time: minutes(c.time), months: winter }, { time: minutes(c.summer), months: summer }] : [{ time: minutes(c.time) }];
}
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

export interface CourseView {
  course: Course;
  mountain: Mountain;
  terrain: TerrainFile;
  shape: CourseShape;
  cutoffs: Cutoff[];
  opens: Opening[];
  /** 꼭대기 높이(m) */
  height: number;
  /** 다니는 거리(km). 관리 기관이 안내했으면 그 거리 */
  km: number;
  rest: number;
  /** 관리 기관이 안내한 폭의 짧은 쪽(다녀오는 데 걸리는 분) */
  officialLow: number | null;
  official: Official;
  notices: Notice[];
  url: string;
}

function view(course: Course): CourseView {
  const terrain = read<TerrainFile>(`data/terrain/${course.slug}.json`);
  const facts = official.courses[course.slug]!;
  const topPoint = terrain.stops[course.top]!.at;
  const om = facts.officialMinutes;
  const legs = facts.legs ?? [];
  const oneWay = course.sameWayBack && om?.scope === '편도';
  const shape: CourseShape = {
    sameWayBack: course.sameWayBack,
    topPoint,
    official: om ? {
      up: legs.find((l) => l.at === 'top')?.minutes ?? (oneWay ? om.value : undefined),
      all: facts.officialRoundTrip?.value ?? (oneWay ? undefined : om.value),
      marks: legs.filter((l) => l.at !== 'top').map((l) => [legPoint(course.slug, terrain, topPoint, l.at), l.minutes]),
    } : undefined,
  };
  const okm = facts.officialKm;
  const cutoffs: Cutoff[] = [];
  const gates = GATES[course.slug] ?? [];
  const entry = facts.entryCutoff;
  for (const c of [...(entry ? [entry] : []), ...facts.midCutoffs]) {
    const gate = gates.find((g) => c.at.includes(g.match));
    const where = gate ? { point: gate.point(terrain), down: gate.down } : c === entry || c.advised ? { point: 0 } : null;
    if (where) for (const s of bySeason(c)) cutoffs.push({ ...s, at: c.at, ...where, ...(c.advised && { advised: true }) });
  }
  return {
    course,
    mountain: mountains.find((m) => m.slug === course.mountain)!,
    terrain,
    shape,
    cutoffs,
    opens: facts.entryRule ? [{ beforeSunrise: facts.entryRule.beforeSunrise }] : facts.entryOpen ? bySeason(facts.entryOpen, entry?.months).map((s) => ({ months: [1, 12], ...s })) : [],
    height: course.height ?? terrain.points[topPoint]![2],
    km: okm ? okm.value * (okm.scope === '편도' && course.sameWayBack ? 2 : 1) : Math.round((terrain.totalM * (course.sameWayBack ? 2 : 1)) / 100) / 10,
    rest: course.slug === 'deogyusan-gondola' ? 10 : 30,
    officialLow: om?.low ?? null,
    official: facts,
    notices: NOTICES[course.mountain] ?? [],
    url: `/san/${course.slug}/`,
  };
}

export const views: CourseView[] = courses.map(view);

/** 목록에서 가장 늦은 출발을 셈하는 데 필요한 값만 추린 것 */
export interface BoardRow {
  slug: string;
  mountain: string;
  course: string;
  region: string;
  url: string;
  lat: number;
  lon: number;
  /** 보통 걸음, 쉬는 시간 제외(분) */
  walk: number;
  rest: number;
  opens: Opening[];
  km: number;
  /** walk 는 들머리에서 그 마감까지 걷는 분 */
  gates: (Cutoff & { walk: number })[];
  questions: string[];
  notices: Notice[];
  /** 들머리에서 본 능선 높이 */
  ridge: number[];
  heard: Heard | null;
  /** 질문마다 이 산이 나온 답변 수 */
  by: Record<string, Heard>;
  /** 꼭대기 높이(m) */
  top: number;
}

export interface Heard { count: number; total: number; url: string; change: number | 'new' | null }
const NAMES = mountains.map((m) => ({ slug: m.slug, names: m.aliases }));

/** 셈하지 않는 산. 그 산 이야기를 우리 산의 것으로 잘못 읽지 않으려고 이름을 알아 둔다. */
const OTHERS = [...new Set(genrank.answers.flatMap((a) => a.entities.map((e) => e.name)))]
  .filter((n) => /^[가-힣]{1,4}산$/.test(n) && !mountains.some((m) => m.aliases.includes(n)));

export interface ReadAnswer { answer: Answer; found: Extraction }
/** 받아 둔 모든 측정 주의 답변. 새 주가 앞에 온다. */
export const every: ReadAnswer[] = genrank.answers
  // Copilot은 문장 끝에 출처 번호를 맨숫자로 붙인다.
  .map((a) => (a.modelId.includes('copilot') ? { ...a, responseText: a.responseText.replace(/ \d{1,2}(?=\s*\.?$)/gm, '') } : a))
  .map((answer) => ({ answer, found: extract(answer.responseText, NAMES, OTHERS) }))
  .sort((a, b) => b.answer.week.localeCompare(a.answer.week));
export const latest: ReadAnswer[] = every.filter((r) => r.answer.week === genrank.latestWeek);
export const weekCount = new Set(every.map((r) => r.answer.week)).size;

/** 바로 앞 측정 주 */
const before: ReadAnswer[] = (() => {
  const week = genrank.weeks[1];
  if (!week || addDays(week, 7) !== genrank.latestWeek) return [];
  return every.filter((r) => r.answer.week === week);
})();

/** 지난주보다 이 산을 말한 답변이 몇 편 늘었는지. 두 주에 모두 답한 질문과 AI만 견준다. */
export function changeOf(mountain: string, now = latest, last = before): number | 'new' | null {
  const c = comparedOf(mountain, now, last);
  return c && (c.now && !c.was ? 'new' : c.now - c.was);
}
/** 두 주에 모두 답한 질문과 AI만 놓고 이 산을 말한 답변의 수 */
function comparedOf(mountain: string, now = latest, last = before): { was: number; now: number } | null {
  const key = (l: ReadAnswer) => `${l.answer.questionSlug} ${l.answer.modelId}`;
  const [a1, b1] = [new Set(now.map(key)), new Set(last.map(key))];
  const mentions = (list: ReadAnswer[]) =>
    list.filter((l) => a1.has(key(l)) && b1.has(key(l)) && l.found.mountains.some((m) => m.slug === mountain)).length;
  if (![...a1].some((k) => b1.has(k))) return null;
  return { was: mentions(last), now: mentions(now) };
}

export interface Quoted { finding: MountainFinding; answer: Answer }
export function quotesFor(mountain: string, from = latest): Quoted[] {
  return from.flatMap(({ answer, found }) => {
    const finding = found.mountains.find((m) => m.slug === mountain);
    return finding ? [{ finding, answer }] : [];
  });
}

export interface Question {
  slug: string;
  text: string;
  short: string;
  answers: ReadAnswer[];
  /** 답변에 많이 나온 차례 */
  mountains: { slug: string; count: number }[];
  url: string;
  genrankUrl: string;
}

const SHORT: Record<string, string> = {
  'mountains-hiking-ko': '등산하기 좋은 산',
  'mountain-trails-beginners-ko': '초보자',
  'travel-mountains-best-general': '단풍',
  'travel-mountains-best-general-2': '겨울 눈꽃',
  'hiking-destinations-breathtaking-ko': '경치 좋은 길',
};

export const questions: Question[] = [...new Set(latest.map((l) => l.answer.questionSlug))].map((slug) => {
  const answers = latest.filter((l) => l.answer.questionSlug === slug);
  const count = new Map<string, number>();
  for (const a of answers) for (const m of a.found.mountains) count.set(m.slug, (count.get(m.slug) ?? 0) + 1);
  return {
    slug,
    text: answers[0]!.answer.questionText,
    short: SHORT[slug] ?? answers[0]!.answer.questionText,
    answers,
    mountains: [...count].map(([s, c]) => ({ slug: s, count: c })).sort((a, b) => b.count - a.count),
    url: `/jilmun/${slug}/`,
    genrankUrl: questionUrl(slug),
  };
});

/** GenRank.com 순위에서 이 산의 자리 */
export function rankOf(m: Mountain): { rank: number; url: string } | null {
  const row = genrank.ranking.find((r) => m.aliases.some((a) => r.name.includes(a)));
  return row ? { rank: row.rank, url: isSample ? categoryUrl() : entityUrl(row.slug) } : null;
}

export interface Claim extends Told { /** 폭으로 말했으면 짧은 쪽(분) */ least?: number; quote: string; answer: Answer }
const leastOf = (d: Duration) => (d.minMinutes < d.maxMinutes ? { least: d.minMinutes } : {});
/** 이 코스를 두고 AI가 말한 걷는 시간, 새 주부터. 답변 하나에서 하나만, 같은 AI가 같은 시간을 되풀이하면 가장 새 답만 쓴다. */
export function claimsFor(v: CourseView): Claim[] {
  const seen = new Set<string>();
  return quotesFor(v.mountain.slug, every).flatMap(({ finding, answer }) => {
    for (const d of finding.durations) {
      const told = toldOf(d, v.course.words, v.course.sameWayBack);
      if (!told) continue;
      const key = `${answer.modelName} ${told.kind} ${told.minutes}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ ...told, ...leastOf(d), quote: d.quote, answer }];
    }
    return [];
  });
}

/** 화면에 옮기는 인용. 길 이름이 곁 문장에 있었으면 함께 보인다. */
export const quoteOf = (c: { quote: string; lead?: string }) => `${c.lead ? `${plain(c.lead)} … ` : ''}${plain(c.quote)}`;

/** 답변에 붙은 시간 하나와 그 시간이 말하는 산길. 어느 길인지 알 수 없으면 v 가 null */
export function timeFor(finding: MountainFinding): { d: Duration; v: CourseView | null } | null {
  const of = (d: Duration) => views.find((v) => v.course.mountain === finding.slug && toldOf(d, v.course.words, v.course.sameWayBack)) ?? null;
  const all = finding.durations.map((d) => ({ d, v: of(d) }));
  return all.find((x) => x.v) ?? all[0] ?? null;
}

export interface Weighed extends Claim { total: number; trust: Trust; judged: Judged }
/** 한 산길을 두고 AI들이 말한 시간을 짧은 것부터 늘어놓은 것 */
export interface Spread {
  v: CourseView;
  walk: Walk;
  day: Day;
  claims: Weighed[];
  /** 쉬는 시간을 뺀 실제 걷는 시간 */
  real: number;
}
export function spreadOf(v: CourseView): Spread {
  const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
  const day = buildDay(buildDate, v.terrain.center);
  const claims = claimsFor(v)
    .map((c) => {
      const [total, t] = [toldTotal(c, walk, v.rest), trust(c, walk, day, v.rest, v.cutoffs)];
      return { ...c, total, trust: t, judged: judge(t, total, v.officialLow) };
    })
    .sort((a, b) => a.total - b.total);
  return { v, walk, day, claims, real: walk.total - v.rest };
}

/** 공식 오르막 시간과 같은 시간만 적고 편도라고 밝히지 않은 답, 새 주부터. 왕복이 한 시간 넘게 더 걸리는 곳만 찾는다. */
function halvesFor(v: CourseView): Weighed[] {
  const up = v.shape.official?.up;
  if (!v.shape.sameWayBack || !up) return [];
  const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: v.rest });
  const day = buildDay(buildDate, v.terrain.center);
  const { words, stops, top } = v.course;
  return quotesFor(v.mountain.slug, every).flatMap(({ finding, answer }) => {
    const d = finding.durations.find((d) =>
      d.scope === '불명' && !/까지|순환|종주/.test(d.quote)
      && (names(d.quote, words) || (d.quote.includes(stops[top]!.name) && !words.not?.some((x) => d.quote.includes(x))))
      && d.minMinutes <= up * 1.05 && d.maxMinutes >= up * 0.95 && walk.total - v.rest - d.maxMinutes >= 60);
    if (!d) return [];
    const told: Told = { kind: 'all', minutes: d.maxMinutes, vague: true };
    return [{ ...told, ...leastOf(d), quote: d.quote, answer, total: d.maxMinutes, trust: trust(told, walk, day, v.rest, v.cutoffs), judged: 'short' as const }];
  });
}
export interface Half { v: CourseView; /** 가장 새 답 */ c: Weighed; /** 그렇게 적은 답의 수 */ times: number; up: number; /** 쉬지 않고 다녀오는 데 걸리는 분 */ real: number }
/** 올라가는 시간만 적은 답이 있는 산길. 많이 모자라는 곳부터 */
export const halves: Half[] = views.flatMap((v) => {
  const [c, ...more] = halvesFor(v);
  return c ? [{ v, c, times: more.length + 1, up: v.shape.official!.up!, real: spreadOf(v).real }] : [];
}).sort((a, b) => b.real - b.c.minutes - (a.real - a.c.minutes));

/** 산길의 걷는 시간을 적은 말 모두와, 그 가운데 그대로 믿고 나서면 산속에서 해가 지는 말. 가장 많이 남는 산길부터 */
const timed = views.flatMap((v) => [...spreadOf(v).claims, ...halves.filter((h) => h.v === v).map((h) => h.c)].map((c) => ({ v, c })));
export const timedCount = timed.length;
export interface Caught { v: CourseView; c: Weighed; spot: Spot; sunset: number; times: number }
const caughtAll = timed.flatMap(({ v, c }) => {
  const day = buildDay(buildDate, v.terrain.center);
  const walk = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: snowy(buildDate, v.height, v.notices), rest: v.rest });
  const spot = duskAt(v.terrain, walk, c.trust.start, day.sunset);
  return spot ? [{ v, c, spot, sunset: day.sunset }] : [];
});
export const caughtCount = caughtAll.length;
/** 그 말을 한 답변 가운데 해가 지는 때를 함께 말한 것 */
export const caughtSaidSunset = caughtAll.filter(({ c }) => every.find((r) => r.answer === c.answer)?.found.mentionsSunset).length;
export const caught: Caught[] = [...Map.groupBy(caughtAll, (x) => x.v).values()]
  .map((list) => ({ ...list.toSorted((a, b) => b.spot.left - a.spot.left)[0]!, times: list.length }))
  .sort((a, b) => b.spot.left - a.spot.left);

export const board: BoardRow[] = views.map((v) => {
  const bare = buildWalk(v.terrain, v.shape, { pace: 'normal', snow: false, rest: 0 });
  return {
    slug: v.course.slug,
    mountain: v.mountain.name,
    course: v.course.name,
    region: v.mountain.region,
    url: v.url,
    lat: v.terrain.center.lat,
    lon: v.terrain.center.lon,
    walk: bare.total,
    rest: v.rest,
    opens: v.opens,
    km: Math.round(v.km * 10) / 10,
    gates: v.cutoffs.map((c) => ({ ...c, walk: reach(bare, c.point, c.down) })),
    questions: questions.filter((q) => q.mountains.some((m) => m.slug === v.mountain.slug)).map((q) => q.slug),
    ridge: [...decodeHorizon(v.terrain.horizon).subarray(0, AZ_COUNT)],
    heard: { count: quotesFor(v.mountain.slug).length, total: latest.length, url: rankOf(v.mountain)?.url ?? categoryUrl(), change: changeOf(v.mountain.slug) },
    by: Object.fromEntries(questions.flatMap((q) => {
      const m = q.mountains.find((x) => x.slug === v.mountain.slug);
      return m ? [[q.slug, { count: m.count, total: q.answers.length, url: q.genrankUrl, change: null }]] : [];
    })),
    top: v.height,
    notices: v.notices,
  };
});

/** AI가 권했지만 등산로를 아직 넣지 못한 산 */
export const missing = genrank.ranking
  .filter((r) => OTHERS.includes(r.name))
  .slice(0, 12)
  .map((r) => ({ name: r.name, url: isSample ? categoryUrl() : entityUrl(r.slug) }));

export interface Hit { quote: string; answer: Answer }
const hits = (key: 'mentionsSunset' | 'mentionsDescentTime' | 'mentionsEntryCutoff' | 'mentionsHeadlamp') => (list: ReadAnswer[]): Hit[] =>
  list.flatMap(({ answer, found }) => (found[key] ? [{ quote: found[key].quote, answer }] : []));
export const saidSunset = hits('mentionsSunset');
export const saidDescent = hits('mentionsDescentTime');
export const saidCutoff = hits('mentionsEntryCutoff');
export const saidHeadlamp = hits('mentionsHeadlamp');

/** 입산 마감이 몇 시인지 시각까지 적은 답변 */
export const saidGateTime = every.filter(({ answer }) =>
  answer.responseText.split(/\n|(?<=[.!?])\s+/).some((s) => /입산|통제|탐방\s*(?:시간|제한)|출입/.test(s) && /\d{1,2}:\d{2}|\d{1,2}\s*시(?!간)/.test(s)));

/** 이 산이 그만한 거리라고 적은 답변 */
export const saidKm = (mountain: string, km: number): Quoted[] =>
  quotesFor(mountain, every).filter(({ finding }) => new RegExp(`(?<![\\d.])${km}\\s*(?:km|㎞|킬로)`).test(finding.passages.join('\n')));

/** 마지막으로 새 주를 받다가 실패했으면 그 사실을 화면에 적는다. */
const lastRefresh = existsSync('data/genrank/status.json') ? read<{ ok: boolean; lastAttempt: string }>('data/genrank/status.json') : null;
export const refreshFailed = lastRefresh?.ok === false;
/** GenRank.com에 새 측정 주가 있는지 마지막으로 물은 날(한국 날짜) */
export const checkedOn = lastRefresh && new Date(Date.parse(lastRefresh.lastAttempt) + 9 * 3_600_000).toISOString().slice(0, 10);

export const count = {
  answers: latest.length,
  services: new Set(latest.map((l) => l.answer.modelId)).size,
  duration: latest.filter((l) => l.found.mountains.some((m) => m.durations.length)).length,
};

const month = Number(todayKst().slice(5, 7));
export const seasonal =
  month === 12 || month <= 2 ? 'travel-mountains-best-general-2' : month >= 10 ? 'travel-mountains-best-general' : 'mountains-hiking-ko';

/** AI마다 말이 다른 산길. 짧은 말을 믿었을 때 가장 늦어지는 곳부터 */
export const spreads: Spread[] = views
  .map(spreadOf)
  .filter((s) => s.claims.length > 1 && s.claims.at(-1)!.total - s.claims[0]!.total >= 30)
  .sort((a, b) => b.claims[0]!.trust.over - a.claims[0]!.trust.over);

/** 이번 주에 처음 나온 걷는 시간. 왕복인지 적지 않은 옛 답에 같은 시간이 있어도 새것으로 치지 않는다. */
export const fresh: { s: Spread; c: Weighed }[] = views.map(spreadOf).flatMap((s) => {
  const now = s.claims.filter((c) => c.answer.week === genrank.latestWeek);
  return now
    .filter((c) => !quotesFor(s.v.mountain.slug, every).some(({ finding, answer }) =>
      answer.week !== genrank.latestWeek && finding.durations.some((d) => d.maxMinutes === c.minutes)))
    .map((c) => ({ s, c }));
});
/** 지난주와 견줘 답변에 나온 횟수가 가장 많이 바뀐 산 */
export const movers: { m: Mountain; was: number; now: number; url: string }[] = mountains
  .flatMap((m) => {
    const c = comparedOf(m.slug);
    return c && c.now !== c.was ? [{ m, ...c, url: views.find((v) => v.mountain === m)!.url }] : [];
  })
  .sort((a, b) => Math.abs(b.now - b.was) - Math.abs(a.now - a.was) || b.now - a.now)
  .slice(0, 4);

/** 답변에 나온 시간 가운데 어느 길인지 분명해 셈에 쓴 것 */
export const timeCount = {
  all: every.reduce((n, r) => n + r.found.mountains.reduce((k, m) => k + m.durations.length, 0), 0),
  used: every.reduce((n, r) => n + r.found.mountains.reduce((k, m) => k + m.durations.filter((d) => courses.some((c) => c.mountain === m.slug && toldOf(d, c.words, c.sameWayBack))).length, 0), 0),
};

/** 첫 화면에 놓을 코스: 철에 맞는 질문에서 AI의 말을 믿었을 때 가장 늦어지는 곳, 없으면 걷는 시간까지 적은 산 가운데 가장 많이 나온 곳 */
export const featured: CourseView = (() => {
  const q = questions.find((x) => x.slug === seasonal) ?? questions[0];
  const risky = [...halves.map((h) => ({ v: h.v, c: h.c })), ...spreads.map((s) => ({ v: s.v, c: s.claims[0]! }))]
    .filter(({ v, c }) => c.judged === 'short' && c.trust.over >= 30 && q?.mountains.some((m) => m.slug === v.mountain.slug) && !inForce(v.notices, buildDate)?.shut)
    .sort((a, b) => b.c.trust.over - a.c.trust.over)[0];
  if (risky) return risky.v;
  const claimed = q?.mountains.map((m) => views.find((v) => v.mountain.slug === m.slug && claimsFor(v).length)).find((v) => v);
  if (claimed) return claimed;
  const timed = q?.mountains.find((m) => quotesFor(m.slug).filter((x) => x.finding.durations.some((d) => d.maxMinutes >= 120)).length >= 2);
  return views.find((v) => v.mountain.slug === timed?.slug) ?? views[0]!;
})();

export const sourceLink = categoryUrl();
