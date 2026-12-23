import { kstToUtc } from '../lib/sun.ts';

export interface CalendarItem { at: number; title: string; alarm: number }

const stamp = (utc: number) => new Date(utc).toISOString().replace(/[-:]|\.\d{3}/g, '');
const escape = (s: string) => s.replace(/[\\;,]/g, (ch) => `\\${ch}`).replace(/\n/g, '\\n');

/** RFC 5545 는 한 줄을 75바이트까지만 허락한다. */
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 73) {
      out.push(cur);
      cur = ' ';
      size = 1;
    }
    cur += ch;
    size += n;
  }
  return [...out, cur].join('\r\n');
}

export function calendar(slug: string, date: string, name: string, url: string, items: CalendarItem[], made = Date.now()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//haegeoreum//KO', 'CALSCALE:GREGORIAN'];
  items.forEach((it, i) => {
    const at = kstToUtc(date, Math.round(it.at));
    lines.push(
      'BEGIN:VEVENT', `UID:${slug}-${date}-${i}@haegeoreum`, `SEQUENCE:${Math.floor(made / 60_000) % 2 ** 31}`, `DTSTAMP:${stamp(made)}`,
      `DTSTART:${stamp(at)}`, `DTEND:${stamp(at + 600_000)}`,
      `SUMMARY:${escape(it.title)}`, `DESCRIPTION:${escape(`${name}\n${url}`)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(it.title)}`, `TRIGGER:-PT${it.alarm}M`, 'END:VALARM', 'END:VEVENT',
    );
  });
  return `${[...lines, 'END:VCALENDAR'].map(fold).join('\r\n')}\r\n`;
}

export function downloadCalendar(slug: string, date: string, name: string, url: string, items: CalendarItem[]): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([calendar(slug, date, name, url, items)], { type: 'text/calendar' }));
  a.download = `haegeoreum-${date}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
