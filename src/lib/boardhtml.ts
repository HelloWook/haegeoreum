import type { Departure } from './board.ts';
import { clock, span } from './plan.ts';

const FROM = 5 * 60;
const TO = 20 * 60;
const pct = (t: number) => `${(((Math.max(FROM, Math.min(TO, t)) - FROM) / (TO - FROM)) * 100).toFixed(1)}%`;

export function rowsHtml(list: Departure[], date: string, now: number | null): string {
  return list
    .map(({ row, latest, finish, sunset, gate }) => {
      const gone = now !== null && latest < now;
      const note = gone ? '오늘은 늦었어요' : gate ? `${gate} 마감에 맞춘 시각` : `해 지기 ${span(sunset - finish)} 전 하산`;
      return `<li><a class="row${gone ? ' gone' : ''}" href="${row.url}?d=${date}"><time>${clock(latest)}</time><span><b>${row.mountain}</b> ${row.course}<small>${row.region}, ${row.km}km, 쉬는 시간까지 ${span(finish - latest)}</small><small>${row.closed ?? note}</small></span><span class="track" style="--a:${pct(latest)};--b:${pct(finish)};--set:${pct(sunset)}" aria-hidden="true"><i></i></span></a></li>`;
    })
    .join('');
}
