import { around, clock, MARGIN, positionAt, type Day, type Light, type Trail, type Walk } from './plan.ts';

export interface StripBox { width: number; height: number; from: number; to: number }

const FILL: Record<Light, string> = { sun: 'var(--sun)', shade: 'var(--shade)', dusk: 'var(--duskfill)', dark: 'var(--dark)' };

/** 늦게 나서면 내려오는 때까지 띠를 늘린다. */
export function stripBox(day: Day, width: number, height: number, start: number, finish: number): StripBox {
  const from = Math.min(day.sunrise - 40, start - 20);
  const to = Math.max(day.dusk + 45, finish + 20);
  return { width, height, from: Math.floor(from / 30) * 30, to: Math.ceil(to / 30) * 30 };
}

/** 가로는 시각, 세로는 고도. 걷는 사람이 그 시각에 볕에 있는지 그늘에 있는지를 색으로 칠한다. */
export function stripSvg(trail: Trail, walk: Walk, day: Day, start: number, box: StripBox): string {
  const { width: w, height: h } = box;
  const X = (t: number) => ((t - box.from) / (box.to - box.from)) * w;
  const { min, max } = trail.terrain.points.reduce((a, p) => ({ min: Math.min(a.min, p[2]), max: Math.max(a.max, p[2]) }), { min: 1e9, max: -1e9 });
  const floor = h - 26;
  // 위 40px은 이름표 자리다. 산도 바늘도 그 아래에서 시작한다.
  const Y = (e: number) => floor - 14 - ((e - min) / Math.max(120, max - min)) * (floor - 66);

  const runs: { light: Light; pts: string[]; x0: number; x1: number }[] = [];
  const top: string[] = [];
  for (let i = 1; i < walk.steps.length; i++) {
    const [a, b] = [walk.steps[i - 1]!, walk.steps[i]!];
    const n = Math.max(1, Math.ceil((b.minute - a.minute) / 4));
    for (let k = 0; k < n; k++) {
      const [ta, tb] = [k / n, (k + 1) / n];
      const at = (t: number) => start + a.minute + (b.minute - a.minute) * t;
      const ele = (t: number) => trail.terrain.points[a.point]![2] * (1 - t) + trail.terrain.points[b.point]![2] * t;
      const light = trail.lightAt(day, ta < 0.5 ? a.point : b.point, (at(ta) + at(tb)) / 2);
      const p0 = `${X(at(ta)).toFixed(1)},${Y(ele(ta)).toFixed(1)}`;
      const p1 = `${X(at(tb)).toFixed(1)},${Y(ele(tb)).toFixed(1)}`;
      const last = runs.at(-1);
      if (last?.light === light) {
        last.pts.push(p1);
        last.x1 = X(at(tb));
      } else runs.push({ light, pts: [p0, p1], x0: X(at(ta)), x1: X(at(tb)) });
      if (!top.length) top.push(p0);
      top.push(p1);
    }
  }
  const areas = runs
    .map((r) => `<polygon fill="${FILL[r.light]}" points="${r.x0.toFixed(1)},${floor} ${r.pts.join(' ')} ${r.x1.toFixed(1)},${floor}"/>`)
    .join('');

  const perHour = (w * 60) / (box.to - box.from);
  const step = perHour > 56 ? 60 : perHour > 38 ? 120 : 180;
  let hours = '';
  for (let t = Math.ceil(box.from / 60) * 60; t < box.to; t += 60) {
    const major = t % step === 0;
    hours += `<line x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="${floor}" y2="${floor + (major ? 7 : 4)}" stroke="currentColor" stroke-opacity=".55"/>`;
    if (major && X(t) > 10 && X(t) < w - 14) hours += `<text x="${X(t).toFixed(1)}" y="${h - 4}" text-anchor="middle">${(t / 60) % 24}시</text>`;
  }
  const last = trail.lastSun(day, walk.steps.at(-1)!.point);
  // 좁은 화면에서 일몰 선과 겹치면 글자를 빼고 선만 남긴다.
  const label =
    last === null || (w < 700 && X(day.sunset) - X(last) < 86)
      ? ''
      : X(day.sunset) - X(last) < 86
        ? `<text class="on" x="${(X(last) - 6).toFixed(1)}" y="52" text-anchor="end">그늘 ${around(last)}쯤</text>`
        : `<text class="on" x="${(X(last) + 6).toFixed(1)}" y="52">${X(day.sunset) - X(last) < 128 ? '그늘' : '도착지 그늘'} ${around(last)}쯤</text>`;
  const shadeMark =
    last !== null && day.sunset - last > 25 && label
      ? `<line class="gone" x1="${X(last).toFixed(1)}" x2="${X(last).toFixed(1)}" y1="38" y2="${floor}"/>${label}`
      : '';
  const mark = (t: number, label: string, cls: string, y: number) =>
    `<line class="${cls}" x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="${y + 5}" y2="${floor}"/><text class="${cls} on" x="${(X(t) - 5).toFixed(1)}" y="${y + 3}" text-anchor="end">${label}</text>`;

  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${clock(start)}에 나서 ${clock(start + walk.total)}에 내려오는 하루. 일몰은 ${clock(day.sunset)}">
<rect x="${X(day.sunset).toFixed(1)}" y="0" width="${(X(day.dusk) - X(day.sunset)).toFixed(1)}" height="${floor}" fill="var(--dark)" fill-opacity=".16"/>
<rect x="${X(day.dusk).toFixed(1)}" y="0" width="${(w - X(day.dusk)).toFixed(1)}" height="${floor}" fill="var(--dark)" fill-opacity=".34"/>
${areas}<polyline class="trail" points="${top.join(' ')}"/>
${mark(day.sunset - MARGIN, `하산 마감 ${clock(day.sunset - MARGIN)}`, 'due', 28)}${mark(day.sunset, `일몰 ${clock(day.sunset)}`, 'set', 10)}${shadeMark}
<line x1="0" x2="${w}" y1="${floor}" y2="${floor}" stroke="currentColor" stroke-opacity=".55"/>${hours}</svg>`;
}

export interface Where { point: number; next: number; t: number; ele: number; light: Light; phase: 'before' | 'up' | 'top' | 'down' | 'after' }

export function whereAt(trail: Trail, walk: Walk, day: Day, start: number, now: number): Where {
  const { step, t } = positionAt(walk, now - start);
  const [a, b] = [walk.steps[step]!, walk.steps[step + 1]!];
  const pts = trail.terrain.points;
  const passed = now - start;
  return {
    point: a.point,
    next: b.point,
    t,
    ele: pts[a.point]![2] * (1 - t) + pts[b.point]![2] * t,
    light: trail.lightAt(day, t < 0.5 ? a.point : b.point, now),
    phase: passed < 0 ? 'before' : passed > walk.total - 1 ? 'after' : a.point === b.point ? 'top' : passed < walk.topAt ? 'up' : 'down',
  };
}
