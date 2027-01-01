import { hereAt, hereWords, nearestPoint } from '../lib/here.ts';
import { jijeom } from '../lib/jijeom.ts';
import { clock, reach, type CourseShape, type Cutoff, type Day, type Walk } from '../lib/plan.ts';
import type { TerrainFile } from '../lib/terrain.ts';
import { meters } from '../lib/words.ts';

interface Course { terrain: TerrainFile; shape: CourseShape; start: string; end: string }
interface Now { day: Day; walk: Walk; cutoffs: Cutoff[]; start: number; /** 고른 날이 오늘이면 지금 시각 */ live: number | null }

/** 이보다 멀면 아직 산에 오지 않은 것으로 본다(m). */
const FAR = 1500;
/** 이보다 가까우면 산길 위에 있는 것으로 본다(m). */
const ON = 150;

/** 산에서 켜는 시계를 붙인다. 돌려준 함수를 부르면 바뀐 날과 걸음으로 다시 셈한다. */
export function mountHere(c: Course, read: () => Now): () => void {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const [place, time, form, found, locate] = [$<HTMLSelectElement>('hereat'), $<HTMLInputElement>('heretime'), $<HTMLFormElement>('hereform'), $('found'), $<HTMLButtonElement>('locate')];
  let picked = false;
  let spot: number | null = null;
  const down = () => new FormData(form).get('way') === 'down';

  function render(): void {
    const { day, walk, cutoffs, start, live } = read();
    const point = spot ?? Number(place.value);
    if (!picked) time.value = clock(live ?? Math.round((start + reach(walk, point, down()) + 60) / 5) * 5);
    const [h, m] = time.value.split(':').map(Number);
    if (h === undefined || m === undefined || Number.isNaN(h + m)) return;
    const minute = h * 60 + m;
    const words = hereWords(hereAt(walk, c.shape, day, point, minute, down(), cutoffs), day, c.start, c.end);
    $('hereif').textContent = spot === null
      ? `${place.selectedOptions[0]!.textContent}에 ${time.value}에 있다면`
      : `${time.value}, 산길에서 ${meters(point * (c.terrain.totalM / (c.terrain.points.length - 1)))} 지점, 높이 ${Math.round(c.terrain.points[point]![2] / 10) * 10}m`;
    $('herehead').textContent = words.head;
    $('herebig').textContent = words.big;
    $('heretail').textContent = words.tail;
    $('heremore').textContent = words.more;
  }

  function look(): void {
    if (!navigator.geolocation) {
      found.textContent = '이 브라우저는 위치를 알려 주지 않아요. 가까운 곳을 직접 고르세요.';
      return;
    }
    found.textContent = '위치를 찾는 중이에요. 산에서는 30초쯤 걸리기도 해요.';
    locate.disabled = true;
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      locate.disabled = false;
      const { point, away } = nearestPoint(c.terrain.points, c.shape, coords.latitude, coords.longitude, down());
      if (away > FAR) {
        spot = null;
        found.textContent = `이 산길에서 ${meters(away)} 떨어져 있어요. 산에 가서 다시 누르세요. 지금은 있을 곳을 골라 미리 볼 수 있어요.`;
        return render();
      }
      spot = point;
      picked = false;
      const number = ` 지금 자리의 국가지점번호는 ${jijeom({ lat: coords.latitude, lon: coords.longitude })}예요. 119에는 이 번호를 불러 주세요.${coords.accuracy > 100 ? ` 위치 오차가 ${meters(coords.accuracy)}쯤이에요.` : ''}`;
      found.textContent = away > ON ? `산길에서 ${meters(away)} 벗어나 있어요. 가장 가까운 지점으로 계산했어요.${number}` : `산길 위에 있어요. 걷다가 다시 누르면 새로 계산해요.${number}`;
      render();
    }, (e) => {
      locate.disabled = false;
      found.textContent = e.code === e.PERMISSION_DENIED ? '위치 권한이 꺼져 있어요. 브라우저 설정에서 켜거나 가까운 곳을 직접 고르세요.' : '위치를 찾지 못했어요. 하늘이 트인 곳에서 다시 누르거나 가까운 곳을 직접 고르세요.';
    }, { enableHighAccuracy: true, timeout: 40_000, maximumAge: 20_000 });
  }

  locate.addEventListener('click', look);
  place.addEventListener('change', () => { spot = null; render(); });
  time.addEventListener('input', () => { picked = true; render(); });
  form.addEventListener('submit', (e) => e.preventDefault());
  for (const r of form.querySelectorAll('[name=way]')) r.addEventListener('change', () => (spot === null ? render() : look()));
  setInterval(() => { if (read().live !== null && !picked) render(); }, 30_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && read().live !== null) render(); });
  return render;
}
