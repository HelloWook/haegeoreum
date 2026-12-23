import type { Departure } from './board.ts';
import { around, clock, span } from './plan.ts';

const FROM = 5 * 60;
const TO = 20 * 60;
const pct = (t: number) => `${(((Math.max(FROM, Math.min(TO, t)) - FROM) / (TO - FROM)) * 100).toFixed(1)}%`;

function changeWords(change: number | 'new' | null): string {
  if (change === 'new') return ', 이번 주에 새로 나왔어요';
  if (!change) return '';
  return change > 0 ? `, 지난주보다 ${change}편 늘었어요` : `, 지난주보다 ${-change}편 줄었어요`;
}

export function rowsHtml(list: Departure[], date: string, now: number | null): string {
  return list
    .map(({ row, latest, finish, sunset, gate, sunOff, possible }) => {
      const gone = !possible || (now !== null && latest < now);
      const notes = [
        !possible ? '하루에 다녀오기에는 해가 짧아요' : gone ? '오늘은 늦었어요' : row.closed && date <= row.closed.until ? row.closed.note : null,
        possible && gate && `${gate} 마감에 맞춘 시각`,
      ].filter(Boolean);
      const light = sunOff === null ? ', 들머리에 볕 없음' : sunset - sunOff > 25 ? `, 들머리 볕 ${around(sunOff)}쯤까지` : '';
      const heard = row.heard ? `<small><a href="${row.heard.url}">GenRank.com 답변 ${row.heard.total}편 중 ${row.heard.count}편</a>에 나와요${changeWords(row.heard.change)}</small>` : '';
      return `<li><div class="row${gone ? ' gone' : ''}"><time>${possible ? clock(latest) : '없음'}</time><span><a href="${row.url}?d=${date}"><b>${row.mountain}</b> ${row.course}</a><small>${row.km}km, ${span(finish - latest)}${light}</small>${notes.length ? `<small>${notes.join(', ')}</small>` : ''}${heard}</span><span class="track" style="--a:${pct(possible ? latest : 0)};--b:${pct(possible ? finish : 0)};--set:${pct(sunset)}" aria-hidden="true"><i></i></span></div></li>`;
    })
    .join('');
}
