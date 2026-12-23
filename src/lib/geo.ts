export interface LatLon { lat: number; lon: number }

const R = 6_371_000;
const RAD = Math.PI / 180;

export function haversine(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** 가까운 거리에서만 쓰는 평면 이동 */
export function offset(p: LatLon, azimuth: number, meters: number): LatLon {
  return {
    lat: p.lat + (meters * Math.cos(azimuth * RAD)) / R / RAD,
    lon: p.lon + (meters * Math.sin(azimuth * RAD)) / (R * Math.cos(p.lat * RAD)) / RAD,
  };
}

/** 선을 고른 간격으로 다시 찍는다. 처음과 끝은 그대로 둔다. */
export function resample(line: LatLon[], step: number): { point: LatLon; m: number }[] {
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1]! + haversine(line[i - 1]!, line[i]!));
  const total = cum.at(-1)!;
  const n = Math.max(1, Math.round(total / step));
  const out: { point: LatLon; m: number }[] = [];
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const m = (total * i) / n;
    while (k < line.length - 2 && cum[k + 1]! < m) k++;
    const span = cum[k + 1]! - cum[k]! || 1;
    const t = (m - cum[k]!) / span;
    const a = line[k]!;
    const b = line[k + 1]!;
    out.push({ point: { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t }, m });
  }
  return out;
}
