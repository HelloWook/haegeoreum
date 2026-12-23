import { readFile } from 'node:fs/promises';
import { haversine, type LatLon } from '../../src/lib/geo.ts';

export interface TrailGraph {
  nodes: Map<number, LatLon>;
  edges: Map<number, { to: number; m: number; cost: number }[]>;
}

/** 산길을 찻길보다 먼저 고르게 하는 가중치 */
const WEIGHT: Record<string, number> = {
  path: 1, footway: 1, steps: 1, track: 1.15, pedestrian: 1.1,
  service: 1.5, unclassified: 1.7, residential: 1.7, living_street: 1.7, tertiary: 2.2,
};

export async function trailGraph(slug: string): Promise<TrailGraph> {
  const raw: { nodes: Record<string, [number, number]>; ways: { kind: string; nodes: number[] }[] } = JSON.parse(
    await readFile(`.cache/osm/${slug}.json`, 'utf8'),
  );
  const nodes = new Map(Object.entries(raw.nodes).map(([id, [lat, lon]]) => [Number(id), { lat, lon }]));
  const edges: TrailGraph['edges'] = new Map();
  const link = (a: number, b: number, m: number, cost: number) => {
    const list = edges.get(a) ?? [];
    list.push({ to: b, m, cost });
    edges.set(a, list);
  };
  for (const way of raw.ways) {
    const w = WEIGHT[way.kind] ?? 2;
    for (let i = 1; i < way.nodes.length; i++) {
      const [a, b] = [way.nodes[i - 1]!, way.nodes[i]!];
      const m = haversine(nodes.get(a)!, nodes.get(b)!);
      link(a, b, m, m * w);
      link(b, a, m, m * w);
    }
  }
  return { nodes, edges: mainland(edges) };
}

/** 이어진 길 가운데 가장 큰 묶음만 남긴다. 외딴 길 조각에 들머리가 붙는 것을 막는다. */
function mainland(edges: TrailGraph['edges']): TrailGraph['edges'] {
  const seen = new Set<number>();
  let best: number[] = [];
  for (const root of edges.keys()) {
    if (seen.has(root)) continue;
    const group = [root];
    seen.add(root);
    for (const id of group)
      for (const e of edges.get(id)!)
        if (!seen.has(e.to)) {
          seen.add(e.to);
          group.push(e.to);
        }
    if (group.length > best.length) best = group;
  }
  return new Map(best.map((id) => [id, edges.get(id)!]));
}

function nearest(g: TrailGraph, p: LatLon): { id: number; m: number } {
  let id = 0;
  let m = Infinity;
  for (const key of g.edges.keys()) {
    const d = haversine(g.nodes.get(key)!, p);
    if (d < m) [id, m] = [key, d];
  }
  return { id, m };
}

/** 지나는 점을 차례로 잇는 가장 짧은 등산로 */
export function route(g: TrailGraph, stops: LatLon[]): { line: LatLon[]; snapped: number[] } {
  const ids = stops.map((s) => nearest(g, s));
  const line: LatLon[] = [];
  for (let i = 1; i < ids.length; i++) {
    const leg = dijkstra(g, ids[i - 1]!.id, ids[i]!.id);
    if (!leg) throw new Error(`${i}번째 구간의 등산로가 이어지지 않아요`);
    line.push(...leg.map((id) => g.nodes.get(id)!).slice(i === 1 ? 0 : 1));
  }
  return { line, snapped: ids.map((s) => s.m) };
}

function dijkstra(g: TrailGraph, from: number, to: number): number[] | null {
  const dist = new Map([[from, 0]]);
  const prev = new Map<number, number>();
  const heap: [number, number][] = [[0, from]];
  const push = (item: [number, number]) => {
    heap.push(item);
    for (let i = heap.length - 1; i > 0; ) {
      const p = (i - 1) >> 1;
      if (heap[p]![0] <= heap[i]![0]) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0]!;
    const end = heap.pop()!;
    if (heap.length) {
      heap[0] = end;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let s = i;
        if (l < heap.length && heap[l]![0] < heap[s]![0]) s = l;
        if (r < heap.length && heap[r]![0] < heap[s]![0]) s = r;
        if (s === i) break;
        [heap[s], heap[i]] = [heap[i]!, heap[s]!];
        i = s;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, u] = pop();
    if (u === to) {
      const path = [u];
      for (let n = u; prev.has(n); ) path.push((n = prev.get(n)!));
      return path.reverse();
    }
    if (d > (dist.get(u) ?? Infinity)) continue;
    for (const e of g.edges.get(u) ?? []) {
      const nd = d + e.cost;
      if (nd < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nd);
        prev.set(e.to, u);
        push([nd, e.to]);
      }
    }
  }
  return null;
}
