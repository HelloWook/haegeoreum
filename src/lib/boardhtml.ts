import type { Departure } from './board.ts';
import { around, clock, inForce, span } from './plan.ts';

const FROM = 5 * 60;
const TO = 20 * 60;
const pct = (t: number) => `${(((Math.max(FROM, Math.min(TO, t)) - FROM) / (TO - FROM)) * 100).toFixed(1)}%`;

function changeWords(change: number | 'new' | null): string {
  if (change === 'new') return ', 이번 주에 새로 나왔어요';
  if (!change) return '';
  return change > 0 ? `, 지난주보다 ${change}편 늘었어요` : `, 지난주보다 ${-change}편 줄었어요`;
}

const HOURS = [6, 9, 12, 15, 18];
/** 막대 위에 한 번만 놓는 시각 눈금 */
export const hoursHtml = `<div class="row hours" aria-hidden="true"><span class="scale">${HOURS.map((h) => `<i style="left:${pct(h * 60)}">${h}시</i>`).join('')}</span></div>`;

/** extra 는 산 주소에 날짜와 함께 넘길 조건 */
export function rowsHtml(list: Departure[], date: string, now: number | null, extra = ''): string {
  return list
    .map(({ row, latest, finish, sunset, gate, sunOff, possible }) => {
      const notice = inForce(row.notices, date);
      const shut = notice?.shut;
      const gone = !possible || !!shut || (now !== null && latest < now);
      const notes = [
        !possible ? '하루에 다녀오기에는 해가 짧아요' : gone && !shut ? '오늘은 늦었어요' : null,
        possible && gate && (gate.advised ? `${clock(gate.time)} 전에 시작하라는 공단 권고에 맞춘 시각` : `${gate.at} 마감에 맞춘 시각`),
      ].filter(Boolean);
      const light = sunOff === null ? '출발지에 볕 없음' : sunset - sunOff > 25 ? `출발지는 ${around(sunOff)}쯤부터 그늘` : '';
      const heard = row.heard ? `<small><a href="${row.heard.url}">GenRank.com 답변 ${row.heard.total}편 중 ${row.heard.count}편</a>${changeWords(row.heard.change)}</small>` : '';
      return `<li><div class="row${gone ? ' gone' : ''}"><time${possible ? '' : ' class="no"'}>${possible ? clock(latest) : '못 가요'}</time><span><a href="${row.url}?d=${date}${extra}"><b>${row.mountain}</b> ${row.course}</a>${notice ? `<small class="shut"><strong>${shut ? '통제' : '주의'}</strong> ${notice.note}</small>` : ''}<small>${row.km}km, 쉬는 시간까지 ${span(finish - latest)}</small>${light ? `<small>${light}</small>` : ''}${notes.length ? `<small>${notes.join(', ')}</small>` : ''}${heard}</span><span class="track" style="--a:${pct(possible ? latest : 0)};--b:${pct(possible ? finish : 0)};--set:${pct(sunset)}" aria-hidden="true">${possible ? '<i></i>' : ''}</span></div></li>`;
    })
    .join('');
}
