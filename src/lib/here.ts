import { clock, MARGIN, reach, span, turnBack, type CourseShape, type Cutoff, type Day, type Walk } from './plan.ts';
import { toward } from './words.ts';

/** 산에서 지금 있는 곳과 시각으로 다시 정한, 늦어도 돌아서야 하는 때 */
export interface Here {
  /** top: 꼭대기까지 가도 된다. mid: 가다가 돌아선다. now: 지금 돌아선다. down: 내려가는 중 */
  kind: 'top' | 'mid' | 'now' | 'down';
  /** 늦어도 돌아서는 때. 내려가는 중이면 다 내려오는 때 */
  time: number;
  /** 그때 돌아서면 다 내려오는 때 */
  finish: number;
  /** 지금 돌아서면 다 내려오는 때 */
  now: number;
}

/** cutoffs 는 그 철의 것만 넘긴다. 이미 지나온 마감은 따지지 않는다. */
export function hereAt(walk: Walk, shape: CourseShape, day: Day, point: number, minute: number, down: boolean, cutoffs: Cutoff[] = []): Here {
  // 다른 길로 내려오는 코스에서 오르다 돌아서면 온 길을 되짚는다. 내리막이라 올라온 시간보다 길지 않다.
  const back = down || shape.sameWayBack ? walk.total - reach(walk, point, true) : reach(walk, point);
  const now = minute + back;
  if (down) return { kind: 'down', time: now, finish: now, now };

  const ahead = cutoffs.filter((c) => c.down || c.point > point);
  // 계획대로 걸어 지금 여기 닿았을 출발 시각으로 바꾸면 전날 밤과 같은 셈이 된다.
  const turn = turnBack(walk, shape, day, minute - reach(walk, point), ahead);
  if (turn.kind === 'top') {
    const leave = reach(walk, shape.topPoint, true);
    const latest = Math.min(day.sunset - MARGIN - (walk.total - leave), ...ahead.filter((c) => c.down && !c.advised).map((c) => c.time - reach(walk, c.point, true) + leave));
    return { kind: 'top', time: latest, finish: latest + walk.total - leave, now };
  }
  if (turn.kind === 'mid' && turn.time > minute) return { kind: 'mid', time: turn.time, finish: turn.finish, now };
  return { kind: 'now', time: minute, finish: now, now };
}

/** 산길에서 가장 가까운 지점과 거기까지의 거리(m). 오르내리는 길이 다르면 지금 걷는 쪽에서만 찾는다. */
export function nearestPoint(points: [number, number, number][], shape: CourseShape, lat: number, lon: number, down: boolean): { point: number; away: number } {
  const east = Math.cos((lat * Math.PI) / 180);
  let best = { point: 0, away: Infinity };
  points.forEach(([a, b], point) => {
    if (!shape.sameWayBack && (down ? point < shape.topPoint : point > shape.topPoint)) return;
    const away = Math.hypot(a - lat, (b - lon) * east) * 111_195;
    if (away < best.away) best = { point, away };
  });
  return best;
}

export interface HereWords { head: string; big: string; tail: string; more: string }
export function hereWords(h: Here, day: Day, start: string, end: string): HereWords {
  const left = (finish: number) => (finish <= day.sunset ? `해 지기 ${span(day.sunset - finish)} 전이에요.` : `해가 지고 ${span(finish - day.sunset)} 뒤예요.`);
  if (h.kind === 'down') return { head: '이대로 내려가면', big: clock(h.time), tail: `${end}에 닿아요`, more: `${left(h.finish)}${h.finish > day.sunset - 30 ? ' 헤드랜턴을 지금 꺼내 두세요.' : ''}` };
  if (h.kind === 'now') return { head: '꼭대기가 가까워도', big: '지금', tail: '돌아서세요', more: `지금 돌아서면 ${clock(h.now)}에 ${toward(start)} 돌아와요. ${left(h.now)}${h.now > day.sunset - 30 ? ' 헤드랜턴을 지금 꺼내 두세요.' : ''}` };
  const turn = `그때 돌아서면 ${clock(h.finish)}에 ${toward(h.kind === 'top' ? end : start)} 내려와요. 지금 돌아서면 ${clock(h.now)}이에요.`;
  return h.kind === 'top'
    ? { head: '꼭대기까지 가도 돼요. 늦어도', big: clock(h.time), tail: '꼭대기에서 내려오기 시작하세요', more: turn }
    : { head: '꼭대기까지는 못 가요. 늦어도', big: clock(h.time), tail: '어디에 있든 돌아서세요', more: turn };
}
