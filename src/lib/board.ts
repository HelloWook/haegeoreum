import { MARGIN, ofSeason, opensAt, factor, SNOW, snowy, type Cutoff, type Pace } from './plan.ts';
import { dayTimes, kstToUtc, sunPosition } from './sun.ts';
import { ridgeAltitude } from './terrain.ts';
import type { BoardRow } from './site.ts';

export interface Departure { row: BoardRow; latest: number; finish: number; sunset: number; gate: Cutoff | null; /** 들머리에서 볕이 떠나는 때 */ sunOff: number | null; /** 문을 열자마자 나서도 늦으면 false */ possible: boolean }

/** snow가 null이면 겨울 높은 산만 눈길로 본다. */
export function departures(rows: BoardRow[], date: string, pace: Pace | number = 'normal', snow: boolean | null = null): Departure[] {
  return rows
    .map((row) => {
      const scale = factor(pace) * ((snow ?? snowy(date, row.top, row.notices)) ? SNOW : 1);
      const { sunset, sunrise } = dayTimes(date, row.lat, row.lon);
      const total = row.walk * scale + row.rest;
      let latest = sunset - MARGIN - total;
      let gate: Cutoff | null = null;
      for (const g of ofSeason(row.gates, date) as BoardRow['gates']) {
        const by = g.time - g.walk * scale - (g.down ? row.rest : 0);
        if (by < latest) [latest, gate] = [by, g];
      }
      latest = Math.floor(latest / 5) * 5;
      let sunOff: number | null = null;
      for (let t = Math.floor(sunset); t > 600; t -= 2) {
        const s = sunPosition(kstToUtc(date, t), row.lat, row.lon);
        if (s.altitude > ridgeAltitude(Uint8Array.from(row.ridge), 0, s.azimuth)) {
          sunOff = Math.min(sunset, t + 1);
          break;
        }
      }
      return { row, latest, finish: latest + total, sunset, gate, sunOff, possible: latest >= opensAt(row.opens, date, sunrise) };
    })
    .sort((a, b) => b.latest - a.latest);
}

/** 고른 질문의 답변에 많이 나온 산부터. 같으면 늦게 나서도 되는 산부터 */
export function forQuestion(rows: BoardRow[], q: string): BoardRow[] {
  return rows.filter((r) => r.by[q]).map((r) => ({ ...r, heard: r.by[q]! }));
}
export const byHeard = (list: Departure[]) => list.toSorted((a, b) => (b.row.heard?.count ?? 0) - (a.row.heard?.count ?? 0) || b.latest - a.latest);
