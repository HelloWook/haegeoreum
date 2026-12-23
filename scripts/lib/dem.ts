import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { PNG } from 'pngjs';
import type { LatLon } from '../../src/lib/geo.ts';

type Tile = Float32Array;
const tiles = new Map<string, Promise<Tile>>();
const S = 256;

function tile(z: number, x: number, y: number): Promise<Tile> {
  const key = `${z}-${x}-${y}`;
  let t = tiles.get(key);
  if (!t) tiles.set(key, (t = load(z, x, y, key)));
  return t;
}

async function load(z: number, x: number, y: number, key: string): Promise<Tile> {
  const file = `.cache/dem/${key}.png`;
  let buf: Buffer;
  try {
    buf = await readFile(file);
  } catch {
    const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
    let res: Response | undefined;
    for (let i = 0; i < 4 && !res?.ok; i++) res = await fetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => undefined);
    if (!res?.ok) throw new Error(`고도 타일을 받지 못했어요: ${key}`);
    buf = Buffer.from(await res.arrayBuffer());
    await mkdir('.cache/dem', { recursive: true });
    await writeFile(file, buf);
  }
  const { data } = PNG.sync.read(buf);
  const out = new Float32Array(S * S);
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4]! * 256 + data[i * 4 + 1]! + data[i * 4 + 2]! / 256 - 32768;
  return out;
}

function pixel(p: LatLon, z: number): [number, number] {
  const n = 2 ** z * S;
  const s = Math.sin((p.lat * Math.PI) / 180);
  return [((p.lon + 180) / 360) * n - 0.5, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n - 0.5];
}

export class Dem {
  readonly z: number;
  private loaded = new Map<number, Tile>();
  constructor(z: number) {
    this.z = z;
  }

  async cover(sw: LatLon, ne: LatLon): Promise<void> {
    const [x0, y1] = pixel(sw, this.z);
    const [x1, y0] = pixel(ne, this.z);
    const jobs: Promise<void>[] = [];
    for (let x = Math.floor(x0 / S); x <= Math.floor((x1 + 1) / S); x++)
      for (let y = Math.floor(y0 / S); y <= Math.floor((y1 + 1) / S); y++)
        jobs.push(tile(this.z, x, y).then((t) => void this.loaded.set(x * 1e6 + y, t)));
    await Promise.all(jobs);
  }

  at(p: LatLon): number {
    const [fx, fy] = pixel(p, this.z);
    const x = Math.floor(fx);
    const y = Math.floor(fy);
    const tx = fx - x;
    const ty = fy - y;
    return (
      (this.px(x, y) * (1 - tx) + this.px(x + 1, y) * tx) * (1 - ty) +
      (this.px(x, y + 1) * (1 - tx) + this.px(x + 1, y + 1) * tx) * ty
    );
  }

  private px(x: number, y: number): number {
    const t = this.loaded.get(Math.floor(x / S) * 1e6 + Math.floor(y / S));
    if (!t) throw new Error('읽지 않은 고도 타일이에요');
    return t[(y % S) * S + (x % S)]!;
  }
}
