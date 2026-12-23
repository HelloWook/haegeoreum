const RAD = Math.PI / 180;
const DAY = 86_400_000;
const KST = 9 * 3_600_000;

export interface SunPosition {
  /** 북쪽 0°, 시계 방향 */
  azimuth: number;
  /** 대기 굴절을 더한 겉보기 고도(°) */
  altitude: number;
}

/** 한국 날짜(YYYY-MM-DD)의 0시부터 센 분을 UTC 밀리초로 바꾼다. */
export function kstToUtc(date: string, minutes: number): number {
  return Date.parse(`${date}T00:00:00Z`) - KST + minutes * 60_000;
}

export function todayKst(now: number = Date.now()): string {
  return new Date(now + KST).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

/** NOAA 태양 위치 식. 한국 위도에서 오차는 0.02° 안쪽이다. */
export function sunPosition(utc: number, lat: number, lon: number): SunPosition {
  const t = (utc / DAY + 2440587.5 - 2451545) / 36525;
  const l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
  const m = (357.52911 + t * (35999.05029 - 0.0001537 * t)) * RAD;
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c =
    Math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * m) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * m) * 0.000289;
  const omega = (125.04 - 1934.136 * t) * RAD;
  const lambda = (l0 + c - 0.00569 - 0.00478 * Math.sin(omega)) * RAD;
  const eps = (23.4392911 - 0.0130042 * t + 0.00256 * Math.cos(omega)) * RAD;
  const decl = Math.asin(Math.sin(eps) * Math.sin(lambda));

  const y = Math.tan(eps / 2) ** 2;
  const l0r = l0 * RAD;
  const eqTime =
    (4 / RAD) *
    (y * Math.sin(2 * l0r) -
      2 * e * Math.sin(m) +
      4 * e * y * Math.sin(m) * Math.cos(2 * l0r) -
      0.5 * y * y * Math.sin(4 * l0r) -
      1.25 * e * e * Math.sin(2 * m));

  const utcMinutes = (((utc % DAY) + DAY) % DAY) / 60_000;
  const solar = (((utcMinutes + eqTime + 4 * lon) % 1440) + 1440) % 1440;
  const h = (solar / 4 - 180) * RAD;
  const phi = lat * RAD;

  const sinAlt = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(h);
  const alt = Math.asin(sinAlt) / RAD;
  const az =
    Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) / RAD + 180;

  return { azimuth: (az + 360) % 360, altitude: alt + refraction(alt) };
}

function refraction(alt: number): number {
  if (alt > 85 || alt < -2) return 0;
  return 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * RAD) / 60;
}

export interface DayTimes {
  sunrise: number;
  sunset: number;
  /** 시민박명이 끝나는 때. 이 뒤로는 불빛 없이 발밑이 보이지 않는다. */
  dusk: number;
  dawn: number;
}

/** 0시부터 센 분. 해 윗변이 수평선에 닿는 때를 일출몰로 본다. */
export function dayTimes(date: string, lat: number, lon: number): DayTimes {
  const at = (min: number) => sunPosition(kstToUtc(date, min), lat, lon).altitude;
  const cross = (from: number, to: number, target: number) => {
    let a = from;
    let b = to;
    const rising = at(a) < target;
    for (let i = 0; i < 20; i++) {
      const mid = (a + b) / 2;
      if (at(mid) < target === rising) a = mid;
      else b = mid;
    }
    return (a + b) / 2;
  };
  const RIM = -0.266;
  return {
    dawn: cross(180, 750, -6),
    sunrise: cross(180, 750, RIM),
    sunset: cross(750, 1320, RIM),
    dusk: cross(750, 1320, -6),
  };
}
