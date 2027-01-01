import { spotAt, standWords, type Late, type Spot } from '../lib/dusk.ts';
import { jijeom } from '../lib/jijeom.ts';
import { clock, span, sunAt, type CourseShape, type Day, type LatestStart, type Trail, type Walk } from '../lib/plan.ts';
import type { TerrainFile } from '../lib/terrain.ts';
import { meters } from '../lib/words.ts';
import { StandView } from './standview.ts';

interface Course { slug: string; mountain: string; course: string; end: string; terrain: TerrainFile; shape: CourseShape }
export interface StandState { day: Day; walk: Walk; late: Late; best: LatestStart; snow: boolean; shut: boolean }

/** 해 질 때 서 있을 자리에 미리 서 보는 화면을 붙인다. 돌려준 함수에 새로 셈한 하루를 넘기면 다시 그린다. */
export function mountStand(c: Course, trail: Trail, heights: Promise<Float32Array>, luminance: (rgb: [number, number, number]) => number): (s: StandState) => void {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const [box, slider, go, now, sent] = [$('standview'), $<HTMLInputElement>('leave'), $<HTMLButtonElement>('godown'), $('standnow'), $('standsent')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let s: StandState;
  let late: Late;
  let view: StandView | null = null;
  /** 해가 지고 나서 걸은 분. 0 이면 해가 지는 순간 */
  let walked = 0;
  let bright = false;
  let raf = 0;

  const passed = () => s.day.sunset - late.start + walked;
  /** 일찍 나섰을 때 같은 자리를 지나는 시각 */
  const sooner = () => s.best.start + s.day.sunset - late.start;
  const minute = () => (bright ? sooner() : s.day.sunset + walked);
  const spot = (): Spot => spotAt(c.terrain, s.walk, passed());

  function light(here: Spot): string {
    const l = trail.lightAt(s.day, here.point, minute());
    return { sun: '볕이 들어요', shade: '산 그늘이에요', dusk: '어둑해요', dark: '캄캄해요' }[l];
  }

  function paint(here: Spot): void {
    const sun = sunAt(s.day, minute());
    const top = view?.set({ spot: here, walk: s.walk, passed: passed(), sun, snow: s.snow, lamp: walked > 0 && !bright }) ?? null;
    if (!top) return;
    const style = $('stand').style;
    style.setProperty('--top', `rgb(${top.join(' ')})`);
    style.setProperty('--on-top', luminance(top) > 0.17 ? '#16241f' : '#f5f7f3');
  }

  function render(): void {
    const at = spotAt(c.terrain, s.walk, s.day.sunset - late.start);
    const here = spot();
    const w = standWords(late, at, s.day.sunset, c.end);
    $('standhead').textContent = w.head;
    $('standtail').textContent = w.tail;
    $('standbig').textContent = walked ? meters(here.left) : w.big;
    $('standsmall').textContent = walked ? `${clock(s.day.sunset)}에 해가 졌는데 아직 남은 산길이에요.` : w.small;
    $('leavetime').textContent = clock(late.start);
    slider.value = String(late.start);
    slider.setAttribute('aria-valuetext', `${w.head} ${w.tail}`);
    $('number').textContent = jijeom(here.at);
    $('standwhy').hidden = late.by !== 'ai';
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-bright]')) b.setAttribute('aria-pressed', String((b.dataset.bright === '1') === bright));
    $('compare').hidden = at.down || !s.best.possible || s.shut || late.start <= s.best.start;
    $('latetime').textContent = clock(s.day.sunset);
    $('soontime').textContent = clock(sooner());
    $('soonstart').textContent = clock(s.best.start);
    $('avoidtime').textContent = clock(s.best.start);
    $('avoid').hidden = !s.best.possible || s.shut;
    go.hidden = at.down || bright;
    go.textContent = raf ? '잠깐 멈추기' : walked && !here.down ? '이어서 내려가기' : here.down && walked ? '해 질 때로 돌아가기' : '불 켜고 내려가 보기';
    now.textContent = bright
      ? `${clock(s.best.start)}에 나서면 같은 자리를 ${clock(sooner())}에 지나요. ${light(here)}.`
      : !walked
        ? at.down ? '나서는 시각을 늦추면 해 질 때 서 있는 자리가 산으로 올라가요.' : ''
        : here.down
          ? `${clock(late.start + s.walk.total)}에야 ${c.end}에 닿아요. 해가 지고 ${span(late.start + s.walk.total - s.day.sunset)} 동안 산길을 걸었어요.`
          : `${clock(minute())}, 높이 ${Math.round(here.ele / 10) * 10}m. ${light(here)}. 불빛은 몇십 미터 앞까지만 닿아요.`;
    paint(here);
  }

  function stop(): void {
    cancelAnimationFrame(raf);
    raf = 0;
  }
  function back(): void {
    stop();
    walked = 0;
    bright = false;
  }

  slider.addEventListener('input', () => {
    back();
    late = { start: Number(slider.value), by: Number(slider.value) === s.late.start ? s.late.by : 'own' };
    render();
  });
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-bright]')) {
    b.addEventListener('click', () => {
      back();
      bright = b.dataset.bright === '1';
      render();
    });
  }
  go.addEventListener('click', () => {
    if (raf) {
      stop();
      return render();
    }
    const all = late.start + s.walk.total - s.day.sunset;
    if (walked && spot().down) {
      back();
      return render();
    }
    // 움직임을 줄인 기기에서는 누를 때마다 넷에 하나씩 나아간다.
    if (calm.matches) {
      walked = Math.min(all, walked + all / 4);
      return render();
    }
    let last = performance.now();
    const tick = (t: number) => {
      walked = Math.min(all, walked + (Math.min(60, t - last) / 15_000) * all);
      last = t;
      raf = walked < all ? requestAnimationFrame(tick) : 0;
      render();
    };
    raf = requestAnimationFrame(tick);
    render();
  });

  $('standsend').addEventListener('click', async () => {
    const at = spot();
    const text = at.down
      ? `${c.mountain} ${c.course}, ${clock(late.start)}에 나서면 해 지기 전에 내려와요.`
      : `${c.mountain} ${c.course}, ${clock(late.start)}에 나서면 해 질 때(${clock(s.day.sunset)}) 높이 ${Math.round(at.ele / 10) * 10}m 산속이에요. ${meters(at.left)} 남아요.${s.best.possible ? ` 늦어도 ${clock(s.best.start)}에는 나서요.` : ''}`;
    const url = `${location.origin}/san/${c.slug}/?d=${s.day.date}`;
    try {
      const shot = view && (await view.picture());
      const files = shot ? [new File([shot], `${c.slug}.png`, { type: 'image/png' })] : [];
      if (navigator.share) {
        await navigator.share({ text, url, ...(files.length && navigator.canShare?.({ files }) && { files }) });
        sent.textContent = '장면을 보냈어요.';
      } else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        sent.textContent = '글과 주소를 복사했어요. 문자나 메신저에 붙여 넣으세요.';
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') sent.textContent = `이 브라우저에서는 보낼 수 없어요. 직접 옮겨 적으세요: ${text}`;
    }
  });

  let x: number | null = null;
  box.addEventListener('pointerdown', (e) => {
    if (!view) return;
    x = e.clientX;
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', (e) => {
    if (x === null) return;
    view?.look((x - e.clientX) * 0.16);
    x = e.clientX;
  });
  for (const type of ['pointerup', 'pointercancel']) box.addEventListener(type, () => (x = null));

  void heights.then((h) => {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    box.append(canvas);
    try {
      view = new StandView(canvas, c.terrain, h);
    } catch {
      return canvas.remove();
    }
    const flags = [c.shape.topPoint, c.shape.sameWayBack ? 0 : c.terrain.points.length - 1].map((at) => {
      const el = document.createElement('div');
      el.className = 'flag';
      el.append(document.createElement('span'));
      el.firstElementChild!.textContent = c.terrain.stops.find((x) => x.at === at)?.name ?? c.end;
      box.append(el);
      return { el, at };
    });
    view.onDraw = () => {
      for (const f of flags) {
        const p = view!.project(f.at);
        f.el.hidden = !p;
        if (p) f.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      }
      box.classList.add('live');
      box.dataset.ready = '';
    };
    canvas.addEventListener('webglcontextlost', () => {
      view = null;
      stop();
      canvas.remove();
      for (const f of flags) f.el.remove();
      box.classList.remove('live');
    });
    render();
  }, () => {});

  return (next) => {
    s = next;
    late = next.late;
    slider.max = String(Math.floor((next.day.sunset - 60) / 5) * 5);
    back();
    render();
  };
}
