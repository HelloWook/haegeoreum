import { coursesIn, type Duration } from './genrank/extract.ts';
import { blockedBy, MARGIN, clock, ofSeason, span, type Cutoff, type Day, type Walk } from './plan.ts';
import { alsoLate } from './words.ts';

/** 답변 문장이 이 코스를 말하는지 가리는 낱말. any 에서 하나 이상, all 은 모두(또는 km 가 맞고) 있고 not 은 없어야 한다. */
export interface RouteWords { any: string[]; all?: string[]; not?: string[]; km?: number }

/** AI가 답변에 적은 걷는 시간. up 은 꼭대기까지, all 은 다녀오는 데 걸린다는 시간(분) */
export interface Told {
  kind: 'up' | 'all';
  minutes: number;
  /** 쉬는 시간까지 넣어 말한 시간 */
  rested?: true;
  /** 올라가는 시간인데 편도라고 밝히지 않은 말. 왕복으로 알아들은 셈으로 all 로 둔다 */
  vague?: true;
  /** 시간을 적은 문장에 길 이름이 없을 때, 바로 곁에서 길을 말한 문장 */
  lead?: string;
}

const kmIn = (text: string, km: number) => [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:km|㎞|킬로미터)/gi)].some((m) => Math.abs(Number(m[1]) - km) <= 0.2);
export function names(text: string, w: RouteWords): boolean {
  const has = (word: string) => text.includes(word);
  if (!w.any.some(has) || w.not?.some(has)) return false;
  return !w.all || w.all.every(has) || (w.km !== undefined && kmIn(text, w.km));
}

/** 시간 문장에 길 이름이 없으면 같은 덩어리의 앞뒤 두 줄까지만 찾는다. 그 사이에 다른 길이 나오면 버린다. */
function leadOf(d: Duration, w: RouteWords): string | null {
  if (coursesIn(d.quote).length || w.not?.some((x) => d.quote.includes(x))) return null;
  const parts = d.context.split(/\n|(?<=[.!?。])\s+/).map((x) => x.trim()).filter(Boolean);
  const at = parts.indexOf(d.quote);
  const near = parts.slice(Math.max(0, at - 2), at + 3).filter((x) => x !== d.quote);
  const lead = near.find((x) => names(x, w));
  if (!lead || lead.length > 140 || w.not?.some((x) => near.some((n) => n.includes(x)))) return null;
  return lead;
}

/** 다른 길 이야기이거나 왕복인지 편도인지 알 수 없는 문장은 셈하지 않는다. 폭이 있으면 넉넉한 쪽을 쓴다. */
export function toldOf(d: Duration, words: RouteWords, sameWayBack: boolean): Told | null {
  let lead: string | undefined;
  if (!names(d.quote, words)) {
    lead = leadOf(d, words) ?? undefined;
    if (!lead) return null;
  }
  const told = { minutes: d.maxMinutes, ...(lead && { lead }), ...(/휴식[^,.]{0,6}포함/.test(d.quote) && { rested: true as const }) };
  if (!sameWayBack) return d.scope === '왕복' || (d.scope === '편도' && /정상(?:까지|에)/.test(d.quote)) ? null : { kind: 'all', ...told };
  // 돌아 내려오는 다른 길의 시간이다.
  if (d.scope === '불명' || /순환|환종주/.test(d.quote)) return null;
  return { kind: d.scope === '왕복' ? 'all' : 'up', ...told };
}

/** 말한 시간을 쉬지 않고 다녀오는 시간으로 맞춘 것. 꼭대기까지만 말했으면 내려오는 시간을 더한다. */
export function toldTotal(told: Told, walk: Walk, rest: number): number {
  return told.minutes - (told.rested ? rest : 0) + (told.kind === 'up' ? walk.total - walk.topAt - rest : 0);
}

export const toldWords = (t: Told) => `${t.kind === 'up' ? '꼭대기까지 ' : ''}${span(t.minutes)}`;

export interface Trust {
  /** 그 말만 믿었을 때 나서게 되는 시각 */
  start: number;
  /** 그때 나서면 실제로 내려오는 시각 */
  finish: number;
  /** 하산 마감을 넘긴 분. 음수면 남는다. */
  over: number;
  /** 그때 나서면 걸리는 첫 마감 */
  gate: Cutoff | null;
}

/** 그 말을 믿고 하산 마감에 맞춰 나섰을 때. 쉬는 시간은 AI 쪽에도 똑같이 더한다. */
export function trust(told: Told, walk: Walk, day: Day, rest: number, cutoffs: Cutoff[] = []): Trust {
  const believed = toldTotal(told, walk, rest) + rest;
  const due = day.sunset - MARGIN;
  const start = Math.floor((due - believed) / 5) * 5;
  const finish = start + walk.total;
  return { start, finish, over: finish - due, gate: blockedBy(walk, start, ofSeason(cutoffs, day.date)) };
}

/** 관리 기관이 폭으로 안내한 곳에서는 그 안에 드는 말을 틀렸다고 하지 않는다. */
export type Judged = 'short' | 'fine' | 'long';
export function judge(t: Trust, total: number, officialLow: number | null): Judged {
  if (t.over >= 15) return officialLow !== null && total >= officialLow ? 'fine' : 'short';
  return t.over <= -15 ? 'long' : 'fine';
}

/** AI의 시간 아래 붙는 말. walked 는 고른 조건에서 쉬지 않고 걷는 시간 */
export function saidTag(told: Told & { total: number }, judged: Judged, walked: number): string {
  if (told.vague) return '올라가는 시간만 적고 편도라고 밝히지 않았어요';
  const gap = Math.round((walked - told.total) / 5) * 5;
  if (judged === 'short' || gap > 15) return `${judged === 'short' ? '' : '이 조건에서는 '}걷는 시간만 ${span(gap)} 모자라요`;
  return told.total > walked * 1.1 ? '넉넉하게 말했어요' : '계산한 시간과 비슷해요';
}

/** 그 말을 어떻게 믿었는지 */
export const believing = (told: Told): string => (told.vague ? `왕복 ${span(told.minutes)}으로 알고` : 'AI 말만 믿고');

export function trustWords(told: Told, t: Trust, day: Day, judged: Judged): string {
  return judgedWords(told, t, day, judged) + (told.rested ? ' 쉬는 시간까지 넣어 말한 답이라 그만큼 빼고 견줬어요.' : '');
}
function judgedWords(told: Told, t: Trust, day: Day, judged: Judged): string {
  if (judged === 'fine') return '공식 안내나 지형으로 계산한 시간과 거의 같아요.';
  if (judged === 'long') return `넉넉하게 말한 답이에요. ${clock(t.start)}에 출발하면 ${clock(t.finish)}에 내려와요.${alsoLate(t.gate)}`;
  const late = t.finish > day.sunset ? `해가 지고 ${span(t.finish - day.sunset)} 뒤인 ${clock(t.finish)}에 내려와요.` : `${clock(t.finish)}에 내려와요. 하산 마감을 ${span(t.over)} 넘겨요.`;
  return `${toldWords(told)}이면 된다는 말만 믿고 ${clock(t.start)}에 출발하면 ${late}${alsoLate(t.gate)}`;
}
