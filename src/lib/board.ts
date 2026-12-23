import { MARGIN, PACE, type Pace } from './plan.ts';
import { dayTimes, kstToUtc, sunPosition } from './sun.ts';
import { ridgeAltitude } from './terrain.ts';
import type { BoardRow } from './site.ts';

export interface Departure { row: BoardRow; latest: number; finish: number; sunset: number; gate: string | null; /** 들머리에서 볕이 떠나는 때 */ sunOff: number | null }

export function departures(rows: BoardRow[], date: string, pace: Pace = 'normal'): Departure[] {
  return rows
    .map((row) => {
      const { sunset } = dayTimes(date, row.lat, row.lon);
      const total = row.walk * PACE[pace] + row.rest;
      let latest = sunset - MARGIN - total;
      let gate: string | null = null;
      for (const g of row.gates) {
        const by = g.time - g.walk * PACE[pace] - (g.rested ? row.rest : 0);
        if (by < latest) [latest, gate] = [by, g.at];
      }
      latest = Math.floor(latest / 5) * 5;
      let sunOff: number | null = null;
      for (let t = Math.floor(sunset); t > 600; t -= 3) {
        const s = sunPosition(kstToUtc(date, t), row.lat, row.lon);
        if (s.altitude > ridgeAltitude(Uint8Array.from(row.ridge), 0, s.azimuth)) {
          sunOff = Math.min(sunset, t + 1);
          break;
        }
      }
      return { row, latest, finish: latest + total, sunset, gate, sunOff };
    })
    .sort((a, b) => b.latest - a.latest);
}
