export const AZ_FROM = 60;
export const AZ_STEP = 2;
export const AZ_COUNT = 121;
export const ALT_UNIT = 0.25;

export interface TerrainFile {
  slug: string;
  center: { lat: number; lon: number };
  /** 지형 격자 한 변(m) */
  size: number;
  min: number;
  max: number;
  totalM: number;
  /** [위도, 경도, 고도 m], 약 100m 간격 */
  points: [number, number, number][];
  stops: { name: string; at: number }[];
  /** 지점마다 방위 60°~300°의 능선 높이(0.25° 단위)를 이어 붙인 base64 */
  horizon: string;
}

export function decodeHorizon(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** 그 지점에서 그 방위를 봤을 때 능선이 가리는 높이(°) */
export function ridgeAltitude(horizon: Uint8Array, point: number, azimuth: number): number {
  const f = (azimuth - AZ_FROM) / AZ_STEP;
  if (f < 0 || f > AZ_COUNT - 1) return 0;
  const k = Math.min(AZ_COUNT - 2, Math.floor(f));
  const a = horizon[point * AZ_COUNT + k]!;
  const b = horizon[point * AZ_COUNT + k + 1]!;
  return (a + (b - a) * (f - k)) * ALT_UNIT;
}
