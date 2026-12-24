import { describe, expect, it } from 'vitest';
import { measure, myPace, readHikes, readPace, withHike, type Hike } from '../src/lib/pace.ts';

const hike = (date: string, ratio: number, slug = 'jirisan-jungsanri'): Hike => ({ slug, name: '지리산 중산리 코스', date, start: 540, end: 1080, ratio });

describe('다녀온 산행으로 재는 걸음', () => {
  it('쉬는 시간을 빼고 보통 걸음의 몇 배인지 잰다', () => {
    expect(measure(480, 60, 540, 540 + 60 + 528)).toEqual({ ratio: 1.1 });
  });
  it.each([
    ['내려온 시각이 더 이르면', 540, 'order'],
    ['절반만 걸었으면', 540 + 60 + 240, 'short'],
    ['두 배 넘게 걸렸으면', 540 + 60 + 1000, 'long'],
  ])('%s 걸음에 넣지 않는다', (_, end, odd) => {
    expect(measure(480, 60, 540, end)).toEqual({ odd });
  });
  it('최근 다섯 번만 평균을 낸다', () => {
    expect(myPace([hike('2026-01-01', 1.8), ...[1, 2, 3, 4, 5].map((d) => hike(`2026-12-0${d}`, 1.2))])).toBe(1.2);
    expect(myPace([])).toBeNull();
  });
  it('아무리 빨라도 「빠르게」보다 늦게 나서게 하지 않는다', () => {
    expect(myPace([hike('2026-12-01', 0.6)])).toBe(0.85);
  });
  it('같은 날 같은 산길을 다시 적으면 바꿔 넣는다', () => {
    expect(withHike([hike('2026-12-01', 1.3)], hike('2026-12-01', 1.1)).map((h) => h.ratio)).toEqual([1.1]);
  });
  it('망가진 저장 값은 버린다', () => {
    expect(readHikes('{')).toEqual([]);
    expect(readHikes('[{"slug":"x"},null]')).toEqual([]);
    expect(readHikes(undefined)).toEqual([]);
  });
  it('주소의 걸음은 정해 둔 말이거나 알맞은 배수일 때만 읽는다', () => {
    expect(['slow', '1.12', '5', '0.2', 'x', '', null].map(readPace)).toEqual(['slow', 1.12, null, null, null, null, null]);
  });
});
