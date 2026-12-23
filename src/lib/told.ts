import type { Duration } from './genrank/extract.ts';
import { MARGIN, clock, span, type Day, type Walk } from './plan.ts';

/** 답변 문장이 이 코스를 말하는지 가리는 낱말. any 에서 하나 이상, all 은 모두 있고 not 은 없어야 한다. */
export interface RouteWords { any: string[]; all?: string[]; not?: string[] }

/** AI가 답변에 적은 걷는 시간. up 은 꼭대기까지, all 은 다녀오는 데 걸린다는 시간(분) */
export interface Told { kind: 'up' | 'all'; minutes: number }

/** 다른 길 이야기이거나 왕복인지 편도인지 알 수 없는 문장은 셈하지 않는다. 폭이 있으면 넉넉한 쪽을 쓴다. */
export function toldOf(d: Duration, words: RouteWords, sameWayBack: boolean): Told | null {
  const has = (w: string) => d.quote.includes(w);
  if (!words.any.some(has) || words.all?.some((w) => !has(w)) || words.not?.some(has)) return null;
  if (!sameWayBack) return d.scope === '왕복' ? null : { kind: 'all', minutes: d.maxMinutes };
  if (d.scope === '불명') return null;
  return { kind: d.scope === '왕복' ? 'all' : 'up', minutes: d.maxMinutes };
}

export interface Trust {
  /** 그 말만 믿었을 때 나서게 되는 시각 */
  start: number;
  /** 그때 나서면 실제로 내려오는 시각 */
  finish: number;
  /** 하산 마감을 넘긴 분. 음수면 남는다. */
  over: number;
}

/** 그 말을 믿고 하산 마감에 맞춰 나섰을 때. 쉬는 시간은 AI 쪽에도 똑같이 더한다. */
export function trust(told: Told, walk: Walk, day: Day, rest: number): Trust {
  const down = walk.total - walk.topAt - rest;
  const believed = told.minutes + rest + (told.kind === 'up' ? down : 0);
  const due = day.sunset - MARGIN;
  const start = Math.floor((due - believed) / 5) * 5;
  const finish = start + walk.total;
  return { start, finish, over: finish - due };
}

export function trustWords(t: Trust, day: Day): string {
  if (t.over < 15 && t.over > -15) return `이 말대로 ${clock(t.start)}에 나서면 ${clock(t.finish)}에 내려와요. 셈한 시간과 거의 같아요.`;
  if (t.over <= -15) return `이 말대로 ${clock(t.start)}에 나서면 ${clock(t.finish)}에 내려와요. 넉넉하게 말한 답이에요.`;
  if (t.finish > day.sunset) return `이 말대로 ${clock(t.start)}에 나서면 해가 지고 ${span(t.finish - day.sunset)} 뒤인 ${clock(t.finish)}에 내려와요.`;
  return `이 말대로 ${clock(t.start)}에 나서면 ${clock(t.finish)}에 내려와요. 하산 마감을 ${span(t.over)} 넘겨요.`;
}
