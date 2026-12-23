import { MARGIN, PACE, type Pace } from './plan.ts';
import { dayTimes } from './sun.ts';
import type { BoardRow } from './site.ts';

export interface Departure { row: BoardRow; latest: number; finish: number; sunset: number; gate: string | null }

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
      return { row, latest, finish: latest + total, sunset, gate };
    })
    .sort((a, b) => b.latest - a.latest);
}
