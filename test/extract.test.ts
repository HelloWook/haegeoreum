import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extract } from '../src/lib/genrank/extract.ts';

const mountains = [
  '태백산', '덕유산', '소백산', '설악산', '북한산', '한라산', '지리산', '오대산',
  '내장산', '계방산', '함백산', '선자령', '아차산', '인왕산', '관악산', '용마산',
].map((name) => ({ slug: name, names: [name] }));

const run = (text: string) => extract(text, mountains);
const of = (text: string, slug: string) => run(text).mountains.find((m) => m.slug === slug);
const times = (text: string, slug = '태백산') =>
  (of(text, slug)?.durations ?? []).map((d) => [d.minMinutes, d.maxMinutes, d.scope]);

describe('시간', () => {
  it.each([
    ['4~4시간 30분', 240, 270],
    ['3시간 30분~4시간', 210, 240],
    ['약 6시간가량', 360, 360],
    ['20분 정도', 20, 20],
    ['2~3시간', 120, 180],
    ['30분~1시간', 30, 60],
    ['2시간 반', 150, 150],
    ['3시간에서 4시간', 180, 240],
    ['1~1.5시간', 60, 90],
  ])('%s', (phrase, min, max) => {
    expect(times(`태백산은 ${phrase} 걸립니다.`)).toEqual([[min, max, '불명']]);
  });

  it('왕복과 편도를 가까운 말로 정한다', () => {
    expect(times('태백산: 정상까지 2시간, 왕복 4시간')).toEqual([
      [120, 120, '편도'],
      [240, 240, '왕복'],
    ]);
    expect(times('태백산 코스는 왕복 9km, 5시간')).toEqual([[300, 300, '왕복']]);
    expect(times('태백산은 4시간(왕복)')).toEqual([[240, 240, '왕복']]);
  });

  it('표의 열 제목에서 왕복을 읽는다', () => {
    expect(times('| 산 | 왕복 시간 |\n|---|---|\n| 태백산 | 4시간 |')).toEqual([[240, 240, '왕복']]);
  });

  it.each([
    '서울에서 차로 2시간이면 태백산에 닿습니다.',
    '태백산은 일몰 1시간 전에는 내려오세요.',
    '태백산에 12시 30분 전에 오르세요.',
    '태백산은 케이블카로 10분이면 오릅니다.',
    '태백산 곤돌라를 타면 왕복 1시간입니다.',
    '태백산 둘레길은 1시간입니다.',
  ])('산행 시간이 아닌 말은 버린다: %s', (text) => {
    expect(times(text)).toEqual([]);
  });

  it('곤돌라 없이 오르는 시간은 남긴다', () => {
    expect(times('태백산은 곤돌라 없이 오르면 4시간입니다.')).toEqual([[240, 240, '편도']]);
  });
});

describe('거리와 코스', () => {
  it('km와 m를 읽고 해발 고도는 버린다', () => {
    const found = of('태백산(1,567m)은 해발 800m에서 출발해 약 600m, 왕복 약 14km, 7.5km', '태백산')!;
    expect(found.distances.map((d) => d.maxMeters)).toEqual([600, 14000, 7500]);
  });

  it('코스 이름을 원문과 함께 준다', () => {
    const found = of('## 태백산\n- 유일사 → 당골 코스', '태백산')!;
    expect(found.courses.map((c) => c.name)).toEqual(['유일사', '당골']);
  });
});

describe('어느 산의 말인지', () => {
  it('제목 아래 글은 다음 산 제목에서 끝난다', () => {
    const text = '## 태백산\n- 왕복 4시간\n\n## 덕유산\n- 왕복 6시간';
    expect(times(text)).toEqual([[240, 240, '왕복']]);
    expect(times(text, '덕유산')).toEqual([[360, 360, '왕복']]);
    expect(of(text, '태백산')!.passages).toEqual(['## 태백산\n- 왕복 4시간']);
  });

  it('한 줄에 두 산이 있으면 나눈다', () => {
    const text = '태백산은 4시간, 덕유산은 6시간 걸립니다.';
    expect(times(text)).toEqual([[240, 240, '불명']]);
    expect(times(text, '덕유산')).toEqual([[360, 360, '불명']]);
  });

  it('목록에 없는 산의 시간은 가져오지 않는다', () => {
    expect(times('## 태백산\n좋은 산입니다.\n## 월악산\n- 5시간')).toEqual([]);
    expect(times('1. **태백산**\n   - 눈꽃\n2. **월악산**\n   - 5시간')).toEqual([]);
    expect(times('| 태백산 | 4시간 |\n| 월악산 | 5시간 |')).toEqual([[240, 240, '불명']]);
  });

  it('여러 산을 묶어 말한 시간은 누구에게도 주지 않는다', () => {
    const both = run('태백산, 덕유산은 4시간이면 됩니다.').mountains;
    expect(both.map((m) => m.slug).toSorted()).toEqual(['덕유산', '태백산']);
    expect(both.flatMap((m) => [...m.durations, ...m.passages])).toEqual([]);
  });

  it('나란히 권한 산은 모두 말한 것으로 세고, 멀리 보이는 산과 말리는 산은 세지 않는다', () => {
    const slugs = (text: string) => run(text).mountains.map((m) => m.slug).toSorted();
    expect(slugs('아차산이나 인왕산처럼 낮은 산이 좋고, 아차산은 한강이 보입니다.')).toEqual(['아차산', '인왕산']);
    expect(slugs('능선에서 지리산·덕유산을 한눈에 내려다볼 수 있어요.')).toEqual([]);
    expect(slugs('- **관악산**: 기암괴석이 특징이고, 서울과 태백산 조망도 뛰어납니다.')).toEqual(['관악산']);
  });

  it('견주거나 곁들인 산은 주인을 바꾸지 않는다', () => {
    expect(times('## 태백산\n설악산보다 짧아 4시간이면 됩니다.')).toEqual([[240, 240, '불명']]);
    expect(times('용마산은 아차산과 이어 걷고 3시간 걸립니다.', '용마산')).toEqual([[180, 180, '불명']]);
  });

  it('표 안의 코스 줄은 위의 산에 속하고, 공통 팁은 속하지 않는다', () => {
    const text = '## 한라산\n| 코스 | 시간 |\n|---|---|\n| 성판악 | 4시간 30분 |\n\n공통 팁: 2시간마다 쉬세요. 3시간 안에 결정하세요.';
    expect(times(text, '한라산')).toEqual([[270, 270, '불명']]);
  });
});

describe('답 전체의 언급', () => {
  const flags = (text: string) => {
    const e = run(text);
    return {
      sunset: !!e.mentionsSunset,
      descent: !!e.mentionsDescentTime,
      entry: !!e.mentionsEntryCutoff,
      lamp: !!e.mentionsHeadlamp,
      crampons: !!e.mentionsCrampons,
    };
  };
  const none = { sunset: false, descent: false, entry: false, lamp: false, crampons: false };

  it.each(['일몰 전에', '해 지기 전에', '해가 지면', '해지기 전', '어두워지기 전'])('일몰: %s', (text) => {
    expect(flags(text)).toEqual({ ...none, sunset: true });
  });
  it.each(['오후 3시까지 하산하세요.', '16:00 전에는 하산'])('하산 시각: %s', (text) => {
    expect(flags(text)).toEqual({ ...none, descent: true });
  });
  it.each(['입산 통제 시간을 확인하세요.', '동절기 입산시간지정제', '오후 2시 이후 입산 불가'])('입산 시각: %s', (text) => {
    expect(flags(text)).toEqual({ ...none, entry: true });
  });
  it.each([
    '계절에 따라 통제됩니다.',
    '계절에 따라 입산 통제가 있습니다.',
    '일출 명소입니다.',
    '위해 지금, 통해 지리산',
    '하산 시간은 2시간입니다.',
    '오전 9시에 출발해 천천히 하산하세요.',
  ])('해당 없음: %s', (text) => {
    expect(flags(text)).toEqual(none);
  });
  it('랜턴과 아이젠은 그 문장을 인용한다', () => {
    const e = run('눈길입니다. 아이젠을 챙기세요. 헤드랜턴도요.');
    expect(e.mentionsCrampons).toEqual({ quote: '아이젠을 챙기세요.' });
    expect(e.mentionsHeadlamp).toEqual({ quote: '헤드랜턴도요.' });
  });
});

it('예시 데이터의 모든 인용은 원문 그대로다', () => {
  const fixture = JSON.parse(readFileSync(new URL('../data/genrank/fixture.json', import.meta.url), 'utf8'));
  const texts: string[] = fixture.questions.flatMap((q: any) => q.responses.map((r: any) => r.response_text));
  expect(texts).toHaveLength(30);
  let quotes = 0;
  for (const text of texts) {
    const e = run(text);
    const all = [
      ...e.mountains.flatMap((m) => [
        ...m.passages,
        ...[...m.durations, ...m.distances, ...m.courses].map((f) => f.quote),
      ]),
      ...[e.mentionsSunset, e.mentionsDescentTime, e.mentionsEntryCutoff, e.mentionsHeadlamp, e.mentionsCrampons]
        .flatMap((m) => (m ? [m.quote] : [])),
    ];
    for (const quote of all) expect(text).toContain(quote);
    quotes += all.length;
  }
  expect(quotes).toBeGreaterThan(100);
});

describe('실제 답변에서 틀렸던 꼴', () => {
  it('이스케이프된 물결표도 폭으로 읽는다', () => {
    expect(times('태백산은 왕복 3\\~4시간이면 충분해요.')).toEqual([[180, 240, '왕복']]);
  });
  it('일몰 명소는 해 지는 때를 말한 것이 아니다', () => {
    expect(run('신창풍차해안도로는 일몰 명소로 꼽힙니다.').mentionsSunset).toBeNull();
    expect(run('겨울에는 해가 빨리 지므로 일찍 나서세요.').mentionsSunset).not.toBeNull();
  });
  it('해 지기 몇 시간 전까지 내려오라는 말도 하산 시각이다', () => {
    expect(run('해가 지기 2시간 전에는 하산을 마칠 수 있도록 하세요.').mentionsDescentTime).not.toBeNull();
    expect(run('하산 시간을 여유 있게 잡으세요.').mentionsDescentTime).toBeNull();
    expect(run('일몰 2시간 전에는 하산을 시작해야 합니다.').mentionsDescentTime).toBeNull();
  });
  it('둘레길 이야기는 그 산을 말한 것으로 치지 않는다', () => {
    expect(of('- 북한산 둘레길: 3.1km, 1시간 30분', '북한산')).toBeUndefined();
  });
  it('셈하지 않는 산 이야기를 앞 산의 것으로 읽지 않는다', () => {
    const found = extract('- 북한산과 청계산이 좋아요. 청계산은 1~2시간이면 돼요.', mountains, ['청계산']).mountains;
    expect(found.find((m) => m.slug === '북한산')?.durations ?? []).toEqual([]);
  });
  it('곤돌라를 타는 시간은 버리고 내려서 걷는 시간은 읽는다', () => {
    expect(times('덕유산은 곤돌라로 설천봉까지 20분 만에 도착해요.', '덕유산')).toEqual([]);
    expect(times('덕유산은 곤돌라로 설천봉까지 올라간 뒤 향적봉까지 왕복 40분~1시간 걸려요.', '덕유산')).toEqual([[40, 60, '왕복']]);
  });
});

it('길을 꾸미는 「오르는」과 산 이름 「윗세오름」을 편도로 읽지 않는다', () => {
  expect(times('태백산: 장군봉을 오르는 중급 코스로, 약 3~4시간이 걸립니다.')).toEqual([[180, 240, '불명']]);
  expect(times('한라산: 윗세오름 코스 (약 5시간)', '한라산')).toEqual([[300, 300, '불명']]);
  expect(times('태백산: 정상까지 오르는 데 2시간')).toEqual([[120, 120, '편도']]);
});
