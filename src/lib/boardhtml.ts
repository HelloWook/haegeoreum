import type { Departure } from './board.ts';
import { clock, span } from './plan.ts';

const FROM = 5 * 60;
const TO = 20 * 60;
const pct = (t: number) => `${(((Math.max(FROM, Math.min(TO, t)) - FROM) / (TO - FROM)) * 100).toFixed(1)}%`;

export function rowsHtml(list: Departure[], date: string, now: number | null): string {
  return list
    .map(({ row, latest, finish, sunset, gate, sunOff }) => {
      const gone = now !== null && latest < now;
      const notes = [
        gone ? '오늘은 늦었어요' : row.closed,
        gate && `${gate} 마감에 맞춘 시각`,
      ].filter(Boolean);
      const light = sunOff === null ? ', 들머리에 볕 없음' : sunset - sunOff > 25 ? `, 들머리 볕 ${clock(sunOff)}까지` : '';
      const heard = row.heard ? `<small><a href="${row.heard.url}">GenRank.com 답변 ${row.heard.total}편 중 ${row.heard.count}편</a>에 나와요</small>` : '';
      return `<li><div class="row${gone ? ' gone' : ''}"><time>${clock(latest)}</time><span><a href="${row.url}?d=${date}"><b>${row.mountain}</b> ${row.course}</a><small>${row.km}km, ${span(finish - latest)}${light}</small>${notes.length ? `<small>${notes.join(', ')}</small>` : ''}${heard}</span><span class="track" style="--a:${pct(latest)};--b:${pct(finish)};--set:${pct(sunset)}" aria-hidden="true"><i></i></span></div></li>`;
    })
    .join('');
}
