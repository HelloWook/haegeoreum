import type { LatLon } from './geo.ts';

const RAD = Math.PI / 180;
/** GRS80 타원체와 UTM-K(EPSG:5179): 북위 38°, 동경 127.5°, 축척 0.9996, 가산값 동 1,000,000m, 북 2,000,000m */
const A = 6_378_137;
const F = 1 / 298.257222101;
const E2 = F * (2 - F);
const SCALE = 0.9996;

function meridian(lat: number): number {
  return A * ((1 - E2 / 4 - (3 * E2 ** 2) / 64 - (5 * E2 ** 3) / 256) * lat
    - ((3 * E2) / 8 + (3 * E2 ** 2) / 32 + (45 * E2 ** 3) / 1024) * Math.sin(2 * lat)
    + ((15 * E2 ** 2) / 256 + (45 * E2 ** 3) / 1024) * Math.sin(4 * lat)
    - ((35 * E2 ** 3) / 3072) * Math.sin(6 * lat));
}

/** 위도·경도를 UTM-K 평면 좌표(m)로 옮긴다. */
export function utmk({ lat, lon }: LatLon): { east: number; north: number } {
  const p = lat * RAD;
  const ep = E2 / (1 - E2);
  const n = A / Math.sqrt(1 - E2 * Math.sin(p) ** 2);
  const t = Math.tan(p) ** 2;
  const c = ep * Math.cos(p) ** 2;
  const a = (lon - 127.5) * RAD * Math.cos(p);
  return {
    east: 1_000_000 + SCALE * n * (a + ((1 - t + c) * a ** 3) / 6 + ((5 - 18 * t + t ** 2 + 72 * c - 58 * ep) * a ** 5) / 120),
    north: 2_000_000 + SCALE * (meridian(p) - meridian(38 * RAD) + n * Math.tan(p) * (a ** 2 / 2 + ((5 - t + 9 * c + 4 * c ** 2) * a ** 4) / 24 + ((61 - 58 * t + t ** 2 + 600 * c - 330 * ep) * a ** 6) / 720)),
  };
}

const LETTERS = '가나다라마바사아자차카타파하';

/** 국가지점번호. 100km 칸을 글자 둘로, 그 안의 자리를 10m 단위 네 자리 숫자 둘로 적는다. */
export function jijeom(at: LatLon): string {
  const { east, north } = utmk(at);
  const part = (v: number, from: number) => ({ letter: LETTERS[Math.floor((v - from) / 100_000)]!, digits: String(Math.floor((v % 100_000) / 10)).padStart(4, '0') });
  const [x, y] = [part(east, 700_000), part(north, 1_300_000)];
  return `${x.letter}${y.letter} ${x.digits} ${y.digits}`;
}
