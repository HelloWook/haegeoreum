import { mkdir, writeFile } from 'node:fs/promises';
import { PNG } from 'pngjs';
import { courses, type Course } from '../data/courses.ts';
import { haversine, offset, resample, type LatLon } from '../src/lib/geo.ts';
import { AZ_COUNT, AZ_FROM, AZ_STEP, ALT_UNIT, type TerrainFile } from '../src/lib/terrain.ts';
import { Dem } from './lib/dem.ts';
import { route, trailGraph } from './lib/osm.ts';

const STEP = 100;
const FAR_KM = 45;
const EYE = 1.6;
/** 지구가 둥글어 멀리 있는 산이 내려앉는 몫. 대기 굴절을 뺀 값 */
const CURVE = (1 - 0.13) / (2 * 6_371_000);
const GRID = 256;

function corners(points: LatLon[], km: number): [LatLon, LatLon] {
  const lat = points.map((p) => p.lat);
  const lon = points.map((p) => p.lon);
  return [
    { lat: Math.min(...lat) - km / 110.5, lon: Math.min(...lon) - km / 86 },
    { lat: Math.max(...lat) + km / 110.5, lon: Math.max(...lon) + km / 86 },
  ];
}

function smooth(values: number[]): number[] {
  return values.map((_, i) => {
    let sum = 0;
    let w = 0;
    for (let k = -2; k <= 2; k++) {
      const v = values[i + k];
      if (v === undefined) continue;
      const g = [6, 4, 1][Math.abs(k)]!;
      sum += v * g;
      w += g;
    }
    return sum / w;
  });
}

function horizon(p: LatLon, base: number, near: Dem, far: Dem): number[] {
  const out: number[] = [];
  for (let k = 0; k < AZ_COUNT; k++) {
    const az = AZ_FROM + k * AZ_STEP;
    let best = 0;
    for (let d = 90; d < FAR_KM * 1000; d += d < 2500 ? 25 : d * 0.02) {
      const h = (d < 3500 ? near : far).at(offset(p, az, d)) - base - d * d * CURVE;
      const t = h / d;
      if (t > best) best = t;
    }
    out.push(Math.atan(best) * (180 / Math.PI));
  }
  return out;
}

async function build(course: Course): Promise<string> {
  const graph = await trailGraph(course.slug);
  const { line, snapped } = route(graph, course.stops);
  // 들머리가 등산로 자료보다 바깥이면 곧은 선으로 잇는다.
  if (snapped[0]! > 30) line.unshift(course.stops[0]!);
  if (snapped.at(-1)! > 30) line.push(course.stops.at(-1)!);
  const samples = resample(line, STEP);
  const points = samples.map((s) => s.point);
  const near = new Dem(13);
  const far = new Dem(10);
  await Promise.all([near.cover(...corners(points, 6)), far.cover(...corners(points, FAR_KM + 2))]);

  // 그늘은 잰 높이 그대로, 걷는 시간은 잔 오르내림을 고른 높이로 셈한다.
  const raw = points.map((p) => near.at(p));
  const ele = smooth(raw);
  const horizons = points.map((p, i) => horizon(p, raw[i]! + EYE, near, far));
  const packed = new Uint8Array(points.length * AZ_COUNT);
  horizons.flat().forEach((v, i) => (packed[i] = Math.min(255, Math.round(v / ALT_UNIT))));

  const [sw, ne] = corners(points, 0);
  const center = { lat: (sw.lat + ne.lat) / 2, lon: (sw.lon + ne.lon) / 2 };
  const spanM = Math.max(haversine(sw, { lat: ne.lat, lon: sw.lon }), haversine(sw, { lat: sw.lat, lon: ne.lon }));
  const size = Math.min(11_000, Math.max(3600, spanM * 1.25 + 2400));
  const png = new PNG({ width: GRID, height: GRID, colorType: 2 });
  let min = Infinity;
  let max = -Infinity;
  for (let j = 0; j < GRID; j++)
    for (let i = 0; i < GRID; i++) {
      const north = offset(center, 0, size / 2 - (j / (GRID - 1)) * size);
      const h = Math.max(0, near.at(offset(north, 90, (i / (GRID - 1)) * size - size / 2)));
      min = Math.min(min, h);
      max = Math.max(max, h);
      const v = Math.round(h * 16);
      const o = (j * GRID + i) * 4;
      png.data[o] = v >> 8;
      png.data[o + 1] = v & 255;
      png.data[o + 2] = 0;
      png.data[o + 3] = 255;
    }
  await writeFile(`public/terrain/${course.slug}.png`, PNG.sync.write(png, { colorType: 2, filterType: 4 }));

  const stops = course.stops.map((s) => {
    let at = 0;
    points.forEach((q, i) => {
      if (haversine(q, s) < haversine(points[at]!, s)) at = i;
    });
    return { name: s.name, at };
  });
  stops[0]!.at = 0;
  stops.at(-1)!.at = points.length - 1;

  const file: TerrainFile = {
    slug: course.slug,
    center,
    size: Math.round(size),
    min: Math.round(min),
    max: Math.round(max),
    totalM: Math.round(samples.at(-1)!.m),
    points: points.map((p, i) => [+p.lat.toFixed(5), +p.lon.toFixed(5), Math.round(ele[i]!)]),
    stops,
    horizon: Buffer.from(packed).toString('base64'),
  };
  await writeFile(`data/terrain/${course.slug}.json`, JSON.stringify(file));
  const peak = Math.max(...ele);
  return `${course.slug}  ${(file.totalM / 1000).toFixed(2)}km  ${ele[0]!.toFixed(0)}→${peak.toFixed(0)}m  격자 ${file.size}m  어긋남 ${snapped.map((m) => m.toFixed(0)).join('/')}m  순서 ${stops.map((s) => s.at).join('<')}`;
}

const only = process.argv.slice(2);
await mkdir('public/terrain', { recursive: true });
await mkdir('data/terrain', { recursive: true });
const queue = courses.filter((c) => !only.length || only.includes(c.slug));
let failed = 0;
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      try {
        console.log(await build(c));
      } catch (e) {
        failed++;
        console.error(`${c.slug}  실패: ${(e as Error).message}`);
      }
    }
  }),
);
process.exitCode = failed ? 1 : 0;
