import { clock, MARGIN, span, type Cutoff, type Day, type LatestStart, type Light, type Plan } from './plan.ts';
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

export function verdictWords(plan: Plan, day: Day, best: LatestStart): string {
  const due = clock(day.sunset - MARGIN);
  if (plan.start > best.start && best.cutoff && plan.start <= day.sunset - MARGIN - (plan.finish - plan.start)) {
    return `${best.cutoff.at} 마감 ${clock(best.cutoff.time)}에 걸려요. ${clock(best.start)}까지는 나서야 해요.`;
  }
  if (plan.verdict === 'late') {
    const dark = plan.minutes.dark;
    return dark >= 1
      ? `${clock(plan.finish)}에 내려와요. 마지막 ${span(dark)}, ${meters(plan.darkMeters)}는 캄캄한 산길이에요.`
      : `${clock(plan.finish)}에 내려와요. 해는 ${clock(day.sunset)}에 먼저 져요.`;
  }
  if (plan.verdict === 'tight') return `${clock(plan.finish)}에 내려와요. 해는 남아 있지만 하산 마감 ${due}을 넘겨요.`;
  const early = plan.start < day.sunrise ? ` 해 뜨기 전에 나서니 헤드랜턴이 있어야 해요.` : '';
  return `${clock(plan.finish)}에 다 내려와요. 해 지기 ${span(day.sunset - plan.finish)} 전이에요.${early}`;
}

export function meters(m: number): string {
  return m >= 950 ? `${(m / 1000).toFixed(1)}km` : `${Math.max(50, Math.round(m / 50) * 50)}m`;
}

const LIGHT: Record<Light, string> = { sun: '볕이 들어요', shade: '산 그늘이에요', dusk: '해가 져서 어둑해요', dark: '캄캄해요' };

export function whereWords(w: Where, now: number, stops: { name: string; at: number }[]): string {
  const ele = `${Math.round(w.ele / 10) * 10}m`;
  if (w.phase === 'before') return `${clock(now)} 아직 나서기 전이에요. 들머리는 ${LIGHT[w.light].replace('요', '요.')}`;
  if (w.phase === 'after') return `${clock(now)} 다 내려왔어요. 날머리는 ${LIGHT[w.light].replace('요', '요.')}`;
  const near = stops.reduce((a, s) => (Math.abs(s.at - w.point) < Math.abs(a.at - w.point) ? s : a), stops[0]!);
  const verb = w.phase === 'top' ? '쉬는 중이에요' : w.phase === 'up' ? '오르는 중이에요' : '내려오는 중이에요';
  return `${clock(now)} ${near.name} 근처, 높이 ${ele}에서 ${verb}. ${LIGHT[w.light]}.`;
}

/** 답변 원문에서 글머리표와 강조 기호만 걷어 낸다. */
export function plain(s: string): string {
  return s.replace(/\*\*|__|^#+\s*|^\s*[-*•]\s*/gm, '').replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim();
}

export function cutoffWords(c: Cutoff): string {
  return `${c.at} ${clock(c.time)}`;
}
