import { measure, myPace, readHikes, withHike, type Hike } from '../lib/pace.ts';
import { buildWalk, clock, latestStart, snowy, span, type CourseShape, type Cutoff, type Day, type Notice, type Opening } from '../lib/plan.ts';
import { todayKst } from '../lib/sun.ts';
import type { TerrainFile } from '../lib/terrain.ts';
import { dateWords } from '../lib/words.ts';
import { store } from './store.ts';

interface Course { slug: string; mountain: string; course: string; top: number; rest: number; terrain: TerrainFile; shape: CourseShape; cutoffs: Cutoff[]; opens: Opening[]; notices: Notice[] }

const minutes = (value: string): number | null => (/^\d{2}:\d{2}/.test(value) ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5)) : null);
const ODD = {
  order: '내려온 시각이 나선 시각보다 일러요. 두 시각을 다시 보세요.',
  short: '계산한 시간의 절반 남짓이라 다른 길이거나 도중에 돌아온 산행 같아요. 이 산행은 걸음에 넣지 않아요.',
  long: '계산한 시간의 두 배가 넘어요. 오래 쉰 산행은 걸음에 넣지 않아요.',
};

/** 다녀온 산행을 적는 칸을 붙인다. apply 는 내 걸음이 바뀔 때마다 불린다. */
export function mountPace(c: Course, day: () => Day, apply: (pace: number | null) => void): void {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const form = $<HTMLFormElement>('hikeform');
  const [date, from, to, note, list] = [$<HTMLInputElement>('hikedate'), $<HTMLInputElement>('hikefrom'), $<HTMLInputElement>('hiketo'), $('hikenote'), $<HTMLUListElement>('hikes')];
  let hikes = readHikes(store.get().hikes);

  const snowOn = (on: string) => snowy(on, c.top, c.notices);
  function read(): ReturnType<typeof measure> | null {
    const [start, end] = [minutes(from.value), minutes(to.value)];
    if (start === null || end === null || !date.value) return null;
    const walk = buildWalk(c.terrain, c.shape, { pace: 'normal', snow: snowOn(date.value), rest: c.rest });
    return measure(walk.total - c.rest, c.rest, start, end);
  }
  function preview(): void {
    const m = read();
    const ok = m && 'ratio' in m;
    $('hikebig').textContent = ok ? `${m.ratio.toFixed(2)}배` : '';
    $('hikewhy').textContent = ok ? `${from.value}에 나서 ${to.value}에 내려왔다면, 보통 걸음의` : '';
    if (!ok) return void ($('hikethen').textContent = m ? ODD[m.odd] : '간 날과 두 시각을 모두 적으세요.');
    const pace = myPace([{ slug: '', name: '', date: '', start: 0, end: 0, ratio: m.ratio }])!;
    const next = latestStart(buildWalk(c.terrain, c.shape, { pace, snow: snowOn(day().date), rest: c.rest }), day(), c.cutoffs, c.opens);
    $('hikethen').textContent = next.possible ? `이 걸음이면 ${dateWords(day().date)} ${c.mountain}에는 늦어도 ${clock(next.start)}에 나서야 해요.` : `이 걸음이면 ${dateWords(day().date)} ${c.mountain}에는 해 지기 두 시간 전까지 다녀올 수 없어요.`;
  }
  function render(): void {
    const pace = myPace(hikes);
    $('hikehead').hidden = !hikes.length;
    list.replaceChildren(...hikes.map((h) => {
      const li = document.createElement('li');
      const text = document.createElement('span');
      text.textContent = `${dateWords(h.date)} ${h.name}, ${clock(h.start)}부터 ${clock(h.end)}까지 ${span(h.end - h.start)}. ${h.ratio.toFixed(2)}배`;
      const drop = document.createElement('button');
      drop.type = 'button';
      drop.textContent = '지우기';
      drop.setAttribute('aria-label', `${dateWords(h.date)} ${h.name} 지우기`);
      drop.addEventListener('click', () => {
        save(hikes.filter((x) => x !== h));
        note.textContent = hikes.length ? '지우고 내 걸음을 다시 계산했어요.' : '모두 지웠어요. 보통 걸음으로 돌아가요.';
      });
      li.append(text, drop);
      return li;
    }));
    const mine = $<HTMLAnchorElement>('mypace');
    if (pace) mine.textContent = `산행 ${Math.min(5, hikes.length)}번으로 맞춘 내 걸음은 보통의 ${pace.toFixed(2)}배예요`;
    else mine.textContent = mine.dataset.first!;
  }
  function save(next: Hike[]): void {
    hikes = next;
    store.set({ hikes: JSON.stringify(hikes) });
    apply(myPace(hikes));
    render();
    preview();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const m = read();
    if (!m || 'odd' in m) return void (note.textContent = m ? ODD[m.odd] : '간 날과 두 시각을 모두 적으세요.');
    const [start, end] = [minutes(from.value)!, minutes(to.value)!];
    const kst = new Date(Date.now() + 9 * 3_600_000);
    if (date.value > todayKst() || (date.value === todayKst() && end > kst.getUTCHours() * 60 + kst.getUTCMinutes())) return void (note.textContent = '아직 오지 않은 시각이에요. 내려온 다음에 적으세요.');
    save(withHike(hikes, { slug: c.slug, name: `${c.mountain} ${c.course}`, date: date.value, start, end, ratio: m.ratio }));
    note.textContent = `저장했어요. 이제 모든 산의 출발 시각을 내 걸음, 보통의 ${myPace(hikes)!.toFixed(2)}배로 계산해요.`;
  });
  form.addEventListener('input', preview);

  date.max = todayKst();
  date.value = todayKst();
  const { last, lastDate } = store.get();
  // 알람을 받아 둔 산행이면 그날과 나선 시각을 채워 둔다.
  if (last && lastDate && lastDate <= todayKst() && last.includes(`/san/${c.slug}/`)) {
    date.value = lastDate;
    const start = Number(new URL(last, location.origin).searchParams.get('s'));
    if (start) from.value = clock(start);
  }
  render();
  preview();
}

/** 이 기기에 적어 둔 산행으로 잰 걸음 */
export const savedPace = (): number | null => myPace(readHikes(store.get().hikes));

/** 내려온 시각을 아직 적지 않은 지난 산행 */
export function unlogged(): { slug: string; name: string; date: string } | null {
  const { last, lastDate, lastName, hikes } = store.get();
  const slug = last && /\/san\/([a-z0-9-]+)\//.exec(last)?.[1];
  if (!slug || !lastDate || !lastName || lastDate >= todayKst()) return null;
  return readHikes(hikes).some((h) => h.slug === slug && h.date === lastDate) ? null : { slug, name: lastName, date: lastDate };
}
