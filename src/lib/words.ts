import { clock, MARGIN, ofSeason, span, type Cutoff, type Day, type LatestStart, type Light, type Opening, type Pace, type Plan, type Turn } from './plan.ts';
import type { Where } from './strip.ts';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
export function dateWords(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${WEEK[d.getUTCDay()]}요일`;
}

/** 받침에 따라 조사를 고른다. */
export function josa(word: string, withFinal: string, without: string): string {
  const last = word.replace(/[^가-힣0-9a-z]+$/iu, '').at(-1) ?? '';
  // 숫자는 한국어로, 로마자는 l·m·n 으로 끝날 때만 받침이 있는 것으로 읽는다.
  const closed = /[가-힣]/.test(last) ? (last.charCodeAt(0) - 0xac00) % 28 > 0 : /[013678lmn]/i.test(last);
  return word + (closed ? withFinal : without);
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

interface Back { turn: Turn; start: string }

/** 그대로 다녀오면 어떻게 되는지 먼저, 돌아설 때를 그다음에 말한다. */
export function verdictWords(plan: Plan, day: Day, blocked: Cutoff | null = null, back?: Back): string {
  if (blocked && atGate(blocked)) return blockedWords(blocked);
  const early = plan.start < day.sunrise ? ' 나설 때는 어두우니 헤드랜턴을 챙기세요.' : '';
  const turn = back?.turn.kind === 'mid' ? ` ${clock(back.turn.time)}에 돌아서면 ${clock(back.turn.finish)}에 ${toward(back.start)} 돌아와요.` : back?.turn.kind === 'top' ? ` 꼭대기에서 덜 쉬고 ${clock(back.turn.time)}에 내려오기 시작하면 ${clock(back.turn.finish)}에 다 내려와요.` : '';
  if (plan.verdict === 'late' || plan.verdict === 'tight') {
    const after = Math.round(plan.finish - day.sunset);
    const how = after >= 1 ? `해가 지고 ${span(after)} 뒤예요` : `하산 마감을 ${span(Math.max(1, plan.finish - day.sunset + MARGIN))} 넘겨요`;
    const dark = !turn && plan.darkMinutes >= 1 ? ` 마지막 ${span(plan.darkMinutes)}, ${meters(plan.darkMeters)}는 캄캄한 산길이에요.` : '';
    return `꼭대기까지 다녀오면 ${clock(plan.finish)}, ${how}.${alsoLate(blocked)}${turn || dark}${early}`;
  }
  if (blocked) return blockedWords(blocked) + turn + early;
  return `다 내려오면 ${clock(plan.finish)}, 쉬는 시간까지 ${span(plan.finish - plan.start)}이에요. 해 지기 ${span(day.sunset - plan.finish)} 전이에요.${early}`;
}

/** 걸리는 시간을 마른 길 걷기, 눈길과 느린 걸음으로 늘어난 만큼, 쉬기로 나눠 적는다. */
export function partsWords(dry: number, total: number, rest: number, pace: Pace | number, snow: boolean): string {
  const [base, walked] = [Math.round(dry / 5) * 5, Math.round(total) - rest];
  const why = [snow && '눈길', pace === 'slow' && '느린 걸음', typeof pace === 'number' && pace > 1 && '내 걸음'].filter(Boolean).join('과 ');
  return why && pace !== 'fast' && walked > base ? `마른 길 ${span(base)} + ${why} ${span(walked - base)} + 쉬기 ${span(rest)}` : `걷기 ${span(walked)} + 쉬기 ${span(rest)}`;
}

/** 그렇게 나섰을 때 내려오는 시각(at)과 얼마나 늦는지. 늦지 않으면 null. easy 는 마른 길을 보통 걸음으로 갔을 때 내려오는 시각 */
export interface Risk { why: string; at: string; how: string; easy: string }
export function riskWords(why: string, start: number, finish: number, day: Day, easy = finish): Risk | null {
  if (finish - day.sunset + MARGIN < 15) return null;
  const after = Math.round(finish - day.sunset);
  return {
    why: `${why} ${clock(start)}에 나서면`,
    at: clock(finish),
    how: after >= 1 ? `해가 지고 ${span(after)} 뒤에 내려와요` : `하산 마감을 ${span(finish - day.sunset + MARGIN)} 넘겨 내려와요`,
    easy: finish - easy >= 5 ? `${clock(start)}에 나서면 마른 길을 보통 걸음으로 걸어도 ${clock(easy)}에 내려와요.` : '',
  };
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
  if (w.phase === 'before') return `${clock(now)} 아직 나서기 전이에요. 산 입구는 ${LIGHT[w.light].replace('요', '요.')}`;
  if (w.phase === 'after') return `${at} 다 내려왔어요. 도착지는 ${LIGHT[w.light].replace('요', '요.')}`;
  const near = nearestStop(stops, w.point);
  const verb = w.phase === 'top' ? '쉬는 중이에요' : w.phase === 'up' ? '오르는 중이에요' : '내려오는 중이에요';
  return `${at} ${near.name} 근처, 높이 ${ele}에서 ${verb}. ${LIGHT[w.light]}.`;
}

/** 답변 원문에서 글머리표와 강조 기호만 걷어 낸다. */
export function plain(s: string): string {
  return s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s*\[\d+(?:[,\s\]\[]+\d+)*\]/g, '').replace(/`/g, '').replace(/(^|\s)\*([^*\n]+)\*(?=\s|$|[.,])/g, '$1$2').replace(/\*\*|__|^#+\s*|^\s*[-*•]\s*|^\s*\d{1,2}[.)]\s+(?=\D)/gm, '').replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim();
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
export function askWords(from: string, start: number, best: LatestStart, shut = false): [string, string] {
  if (start !== best.start) return ['이 시각에', `${from}에서 출발하면`];
  if (!best.possible) return ['문 여는 시각에 맞춰', `${from}에서 출발해도 늦어요`];
  if (shut) return ['통제 기간이에요. 열리면 늦어도', `${from}에서 출발해야 해요`];
  return [`${best.cutoff ? `${best.cutoff.advised ? '공단 권고를' : '마감을'} 지켜 다녀오려면` : '해\u00a0지기 두\u00a0시간 전에 내려오려면'} 늦어도`, `${from}에서 출발해야 해요`];
}

/** 인용문 뒤에 붙는 말. 받침이 있으면 '이라고' */
export function saidSo(quote: string): string {
  const last = quote.replace(/[^가-힣]+$/u, '').at(-1)?.charCodeAt(0) ?? 0;
  return /[다요죠]$/.test(quote.replace(/[.!?…\s]+$/u, '')) || (last - 0xac00) % 28 === 0 ? '라고' : '이라고';
}

export const paceWords = (pace: Pace | number): string => (typeof pace === 'number' ? `보통의 ${pace.toFixed(2)}배 걸음` : { slow: '천천히', normal: '보통 걸음', fast: '빠르게' }[pace]);
export const condWords = (date: string, pace: Pace | number, snow: boolean) => `${dateWords(date)}, ${snow ? '눈길' : '마른 길'}, ${paceWords(pace)}`;
