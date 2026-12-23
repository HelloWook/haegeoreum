import { clock, isWinter, MARGIN, span, type Cutoff, type Day, type LatestStart, type Light, type Plan, type Turn } from './plan.ts';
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

export function blockedWords(c: Cutoff): string {
  return c.point === 0 && !c.down
    ? `${c.at} 입산 마감(${clock(c.time)})이 지나 들어갈 수 없어요.`
    : `${c.at} 마감(${clock(c.time)})에 늦어 코스를 마칠 수 없어요.`;
}

/** 받침과 ㄹ을 따져 「로/으로」를 붙인다. */
export function toward(word: string): string {
  const code = word.at(-1)!.charCodeAt(0);
  const last = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 : 0;
  return word + (last && last !== 8 ? '으로' : '로');
}

interface Back { turn: Turn; start: string; /** 눈길 철에 마른 길로 따졌다 */ dry?: boolean }

/** 그대로 다녀오면 어떻게 되는지 먼저, 돌아설 때를 그다음에 말한다. */
export function verdictWords(plan: Plan, day: Day, blocked: Cutoff | null = null, back?: Back): string {
  if (blocked?.point === 0 && !blocked.down) return blockedWords(blocked);
  const turn = back?.turn.kind === 'mid' ? ` ${clock(back.turn.time)}에 돌아서면 ${clock(back.turn.finish)}에 ${toward(back.start)} 돌아와요.` : '';
  if (blocked) return blockedWords(blocked) + turn;
  if (plan.verdict === 'late' || plan.verdict === 'tight') {
    const after = Math.round(plan.finish - day.sunset);
    const how = after >= 1 ? `해가 지고 ${span(after)} 뒤예요` : `하산 마감을 ${span(plan.finish - day.sunset + MARGIN)} 넘겨요`;
    const dark = !turn && plan.darkMinutes >= 1 ? ` 마지막 ${span(plan.darkMinutes)}, ${meters(plan.darkMeters)}는 캄캄한 산길이에요.` : '';
    return `꼭대기까지 다녀오면 ${back?.dry ? '마른 길이어도 ' : ''}${clock(plan.finish)}, ${how}.${turn || dark}`;
  }
  const early = plan.start < day.sunrise ? ` 해 뜨기 전에 나서니 헤드랜턴이 있어야 해요.` : '';
  return `${clock(plan.finish)}에 다 내려와요. 해 지기 ${span(day.sunset - plan.finish)} 전이에요.${early}`;
}

export function meters(m: number): string {
  return m >= 950 ? `${(m / 1000).toFixed(1)}km` : `${Math.max(50, Math.round(m / 50) * 50)}m`;
}

const LIGHT: Record<Light, string> = { sun: '볕이 들어요', shade: '산 그늘이에요', dusk: '해가 져서 어둑해요', dark: '캄캄해요' };

export function nearestStop<T extends { at: number }>(stops: T[], point: number): T {
  return stops.reduce((a, s) => (Math.abs(s.at - point) < Math.abs(a.at - point) ? s : a));
}

export function whereWords(w: Where, now: number, stops: { name: string; at: number }[]): string {
  const ele = `${Math.round(w.ele / 10) * 10}m`;
  if (w.phase === 'before') return `${clock(now)} 아직 나서기 전이에요. 들머리는 ${LIGHT[w.light].replace('요', '요.')}`;
  if (w.phase === 'after') return `${clock(now)} 다 내려왔어요. 날머리는 ${LIGHT[w.light].replace('요', '요.')}`;
  const near = nearestStop(stops, w.point);
  const verb = w.phase === 'top' ? '쉬는 중이에요' : w.phase === 'up' ? '오르는 중이에요' : '내려오는 중이에요';
  return `${clock(now)} ${near.name} 근처, 높이 ${ele}에서 ${verb}. ${LIGHT[w.light]}.`;
}

/** 답변 원문에서 글머리표와 강조 기호만 걷어 낸다. */
export function plain(s: string): string {
  return s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s*\[\d+(?:[,\s\]\[]+\d+)*\]/g, '').replace(/`/g, '').replace(/(^|\s)\*([^*\n]+)\*(?=\s|$|[.,])/g, '$1$2').replace(/\*\*|__|^#+\s*|^\s*[-*•]\s*/gm, '').replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim();
}

export function cutoffNote(cutoffs: Cutoff[], date: string): string {
  if (!cutoffs.length) return '입산 마감 시각이 따로 안내되지 않은 곳이에요.';
  if (!isWinter(date)) return '확인해 둔 입산 마감은 겨울 것이라 계산에서 뺐어요. 이 철의 마감은 관리 기관 공지에서 확인하세요.';
  return `마감 ${cutoffs.map((c) => `${c.at} ${clock(c.time)}`).join(', ')}`;
}

/** 제목은 시각 앞뒤로 나뉜다: 앞말, 10:10, 뒷말 */
export function askWords(who: string, from: string, start: number, best: LatestStart, shut = false): [string, string] {
  if (start !== best.start) return [who, `에 ${from}에서 출발하면`];
  if (!best.possible) return [`${who}, 문 여는 시각인`, `에 ${from}에서 출발해도 늦어요`];
  if (shut) return [`${who}, 지금은 통제 중이에요. 열리면`, `에는 ${from}에서 출발해야 해요`];
  return [`${who}, ${best.cutoff ? '마감을 지켜 다녀오려면' : '해 지기 두 시간 전에 내려오려면'}`, `에는 ${from}에서 출발해야 해요`];
}

/** 인용문 뒤에 붙는 말. 받침이 있으면 '이라고' */
export function saidSo(quote: string): string {
  const last = quote.replace(/[^가-힣]+$/u, '').at(-1)?.charCodeAt(0) ?? 0;
  return /[다요죠]$/.test(quote.replace(/[.!?…\s]+$/u, '')) || (last - 0xac00) % 28 === 0 ? '라고' : '이라고';
}

export const condWords = (date: string, pace: 'slow' | 'normal' | 'fast', snow: boolean) =>
  `${dateWords(date)}, ${snow ? '눈길' : '마른 길'}, ${{ slow: '천천히', normal: '보통 걸음', fast: '빠르게' }[pace]}`;
