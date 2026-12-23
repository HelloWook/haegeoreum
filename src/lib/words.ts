import { clock, MARGIN, ofSeason, span, type Cutoff, type Day, type LatestStart, type Light, type Opening, type Plan, type Turn } from './plan.ts';
import type { Where } from './strip.ts';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
export function dateWords(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${WEEK[d.getUTCDay()]}요일`;
}

/** 받침에 따라 조사를 고른다. */
export function josa(word: string, withFinal: string, without: string): string {
  const code = word.replace(/[^가-힣]+$/u, '').at(-1)?.charCodeAt(0);
  return word + (code && (code - 0xac00) % 28 ? withFinal : without);
}

const atGate = (c: Cutoff) => c.point === 0 && !c.down;

/** 문장 안에서는 괄호로 붙은 방향 설명을 뺀다. */
const gateName = (c: Cutoff) => c.at.replace(/\([^)]*\)/g, '');

export function blockedWords(c: Cutoff): string {
  return atGate(c)
    ? `${gateName(c)} 입산 마감(${clock(c.time)})이 지나 들어갈 수 없어요.`
    : `${gateName(c)} 마감(${clock(c.time)})에 늦어 코스를 마칠 수 없어요.`;
}

/** 늦는다는 말 뒤에 마감에도 늦는다고 덧붙인다. */
export const alsoLate = (c: Cutoff | null): string => (c ? ` ${gateName(c)} ${atGate(c) ? '입산 ' : ''}마감(${clock(c.time)})에도 늦어요.` : '');

/** 받침과 ㄹ을 따져 「로/으로」를 붙인다. */
export function toward(word: string): string {
  const code = word.at(-1)!.charCodeAt(0);
  const last = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 : 0;
  return word + (last && last !== 8 ? '으로' : '로');
}

interface Back { turn: Turn; start: string; /** 눈길 철에 마른 길로 따졌다 */ dry?: boolean }

/** 그대로 다녀오면 어떻게 되는지 먼저, 돌아설 때를 그다음에 말한다. */
export function verdictWords(plan: Plan, day: Day, blocked: Cutoff | null = null, back?: Back): string {
  if (blocked && atGate(blocked)) return blockedWords(blocked);
  const early = plan.start < day.sunrise ? ' 해 뜨기 전에 나서니 헤드랜턴이 있어야 해요.' : '';
  const turn = back?.turn.kind === 'mid' ? ` ${clock(back.turn.time)}에 돌아서면 ${clock(back.turn.finish)}에 ${toward(back.start)} 돌아와요.` : '';
  if (plan.verdict === 'late' || plan.verdict === 'tight') {
    const after = Math.round(plan.finish - day.sunset);
    const how = after >= 1 ? `해가 지고 ${span(after)} 뒤예요` : `하산 마감을 ${span(Math.max(1, plan.finish - day.sunset + MARGIN))} 넘겨요`;
    const dark = !turn && plan.darkMinutes >= 1 ? ` 마지막 ${span(plan.darkMinutes)}, ${meters(plan.darkMeters)}는 캄캄한 산길이에요.` : '';
    return `꼭대기까지 다녀오면 ${back?.dry ? '마른 길이어도 ' : ''}${clock(plan.finish)}, ${how}.${alsoLate(blocked)}${turn || dark}${early}`;
  }
  if (blocked) return blockedWords(blocked) + turn + early;
  return `${back?.dry ? '마른 길이라면 ' : ''}${clock(plan.finish)}에 다 내려와요. 해 지기 ${span(day.sunset - plan.finish)} 전이에요.${early}`;
}

/** 걸리는 시간을 마른 길 걷기, 눈길과 느린 걸음으로 늘어난 만큼, 쉬기로 나눠 적는다. */
export function partsWords(dry: number, total: number, rest: number, pace: 'slow' | 'normal' | 'fast', snow: boolean): string {
  const [base, walked] = [Math.round(dry / 5) * 5, Math.round(total) - rest];
  const why = [snow && '눈길', pace === 'slow' && '느린 걸음'].filter(Boolean).join('과 ');
  return why && pace !== 'fast' && walked > base ? `마른 길 ${span(base)} + ${why} ${span(walked - base)} + 쉬기 ${span(rest)}` : `걷기 ${span(walked)} + 쉬기 ${span(rest)}`;
}

/** AI의 시간 옆에 붙는 말. 마른 길에서는 맞아도 고른 조건에서 모자라면 그렇게 적는다. walked 는 고른 조건에서 쉬지 않고 걷는 시간 */
export function saidTag(judged: 'short' | 'fine' | 'long', said: number, walked: number, harder: boolean): string {
  if (judged === 'short') return '짧아요';
  if (harder && said < walked - 15) return '이 조건에는 짧아요';
  return judged === 'long' && said > walked * 1.1 ? '넉넉해요' : '비슷해요';
}

/** 그렇게 나섰을 때 얼마나 늦는지 한 줄로. 늦지 않으면 빈 문자열 */
export function riskWords(why: string, start: number, finish: number, day: Day): string {
  if (finish - day.sunset + MARGIN < 15) return '';
  return `${why} ${clock(start)}에 나서면 ${finish > day.sunset ? '해가 진 뒤인' : '하산 마감을 넘겨'} ${clock(finish)}에 내려와요.`;
}

export function meters(m: number): string {
  return m >= 950 ? `${(m / 1000).toFixed(1)}km` : `${Math.max(50, Math.round(m / 50) * 50)}m`;
}

const LIGHT: Record<Light, string> = { sun: '볕이 들어요', shade: '산 그늘이에요', dusk: '해가 져서 어둑해요', dark: '캄캄해요' };

export function nearestStop<T extends { at: number }>(stops: T[], point: number): T {
  return stops.reduce((a, s) => (Math.abs(s.at - point) < Math.abs(a.at - point) ? s : a));
}

/** beyond 는 돌아서야 할 때를 넘겨서도 꼭대기까지 간다고 본 자리다. */
export function whereWords(w: Where, now: number, stops: { name: string; at: number }[], beyond = false): string {
  const ele = `${Math.round(w.ele / 10) * 10}m`;
  const at = `${clock(now)}${beyond ? ' 돌아서지 않고 꼭대기까지 갔다면' : ''}`;
  if (w.phase === 'before') return `${clock(now)} 아직 나서기 전이에요. 들머리는 ${LIGHT[w.light].replace('요', '요.')}`;
  if (w.phase === 'after') return `${at} 다 내려왔어요. 날머리는 ${LIGHT[w.light].replace('요', '요.')}`;
  const near = nearestStop(stops, w.point);
  const verb = w.phase === 'top' ? '쉬는 중이에요' : w.phase === 'up' ? '오르는 중이에요' : '내려오는 중이에요';
  return `${at} ${near.name} 근처, 높이 ${ele}에서 ${verb}. ${LIGHT[w.light]}.`;
}

/** 답변 원문에서 글머리표와 강조 기호만 걷어 낸다. */
export function plain(s: string): string {
  return s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s*\[\d+(?:[,\s\]\[]+\d+)*\]/g, '').replace(/`/g, '').replace(/(^|\s)\*([^*\n]+)\*(?=\s|$|[.,])/g, '$1$2').replace(/\*\*|__|^#+\s*|^\s*[-*•]\s*/gm, '').replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim();
}

export function cutoffNote(cutoffs: Cutoff[], openings: Opening[], date: string): string {
  const now = ofSeason(cutoffs, date);
  const [firm, advised] = [now.filter((c) => !c.advised), now.find((c) => c.advised)];
  if (firm.length) return `마감 ${firm.map((c) => `${c.at} ${clock(c.time)}`).join(', ')}${advised ? `. 해가 일찍 지는 산이라 공단은 ${clock(advised.time)} 전에 시작하라고 권해요.` : ''}`;
  const o = openings[0];
  if (o && 'beforeSunrise' in o) return `해 뜨기 ${span(o.beforeSunrise)} 전부터 해가 질 때까지만 들어갈 수 있어요.`;
  return '입산 마감 시각을 확인하지 못했어요. 나서기 전에 관리 기관 안내를 보세요.';
}

/** 제목은 시각 앞뒤로 나뉜다: 앞말, 10:10, 뒷말 */
export function askWords(who: string, from: string, start: number, best: LatestStart, shut = false): [string, string] {
  if (start !== best.start) return [who, `에 ${from}에서 출발하면`];
  if (!best.possible) return [`${who}, 문 여는 시각인`, `에 ${from}에서 출발해도 늦어요`];
  if (shut) return [`${who}, 통제 기간이에요. 열리면`, `에는 ${from}에서 출발해야 해요`];
  return [`${who}, ${best.cutoff ? `${best.cutoff.advised ? '공단 권고를' : '마감을'} 지켜 다녀오려면` : '해\u00a0지기 두\u00a0시간 전에 내려오려면'}`, `에는 ${from}에서 출발해야 해요`];
}

/** 인용문 뒤에 붙는 말. 받침이 있으면 '이라고' */
export function saidSo(quote: string): string {
  const last = quote.replace(/[^가-힣]+$/u, '').at(-1)?.charCodeAt(0) ?? 0;
  return /[다요죠]$/.test(quote.replace(/[.!?…\s]+$/u, '')) || (last - 0xac00) % 28 === 0 ? '라고' : '이라고';
}

export const condWords = (date: string, pace: 'slow' | 'normal' | 'fast', snow: boolean) =>
  `${dateWords(date)}, ${snow ? '눈길' : '마른 길'}, ${{ slow: '천천히', normal: '보통 걸음', fast: '빠르게' }[pace]}`;
