# 해거름

AI가 추천한 산에서 해 지기 전에 내려오려면 **늦어도 몇 시에 나서야 하는지**, AI의 말만 믿고 가면 **해 질 때 어디에 서 있는지** 알려 주는 웹사이트입니다. 산에 가기 전날 밤, 알람을 맞출 때 엽니다.

<https://haegeoreum.vercel.app>

지리산을 물었더니 한 AI는 4~5시간이라고 했습니다. 그 5시간을 왕복으로 알고 09:50에 나서면, 해가 지는 17:23에 아직 높이 1290m 산속에 있고 산 입구까지 2.8km가 남습니다. 해거름은 그 자리를 실제 지형 위에 붉은 깃발로 세우고, 대신 05:15에 나서라고 알려 줍니다.

AI에게 갈 만한 산을 물으면 이름과 걷는 시간은 말해 줘도 몇 시까지 출발해야 하는지는 좀처럼 말해 주지 않습니다. 해거름은 [GenRank.com](https://www.genrank.com/)이 매주 모으는 AI 답변에서 산과 걷는 시간을 읽습니다. 그리고 실제 지형, 그날의 태양, 관리 기관의 입산 마감을 겹쳐 출발 시각을 계산합니다. 산에서는 휴대폰이 잡은 자리에서 늦어도 언제 돌아서야 하는지를 신호 없이 다시 계산합니다.

![지리산에서 늦어도 5시 15분에는 나서야 한다고 알려 주는 첫 화면](docs/first.png)

![휴대폰 화면 다섯. 첫 화면의 출발 시각 05:15와 해 질 때 서 있는 자리, AI가 말한 시간만 믿었을 때 19:56에 내려오는 화면, 달력에 넣는 알람 목록, 산에서 돌아설 시각을 알려 주는 시계, 다녀와서 재는 내 걸음](docs/phone.png)

## 할 수 있는 일

- AI 답변에 적힌 시간대로 걸으면 **해가 지는 순간 산길 어디에 서 있는지** 계산합니다. 높이와 남은 거리를 첫 화면에 적고 입체 지형에 붉은 깃발을 세웁니다. 산과 가는 날, 걸음을 바꾸면 깃발도 옮겨 갑니다.
- 다녀와서 내려온 시각을 적으면 **내 걸음**을 잽니다. 다음에 여는 산길 24개의 출발 시각이 모두 내 걸음으로 바뀝니다. 알람을 받아 둔 산행은 다음에 열 때 「몇 시에 내려왔나요?」 하고 먼저 묻습니다. 기록은 기기 안에만 남습니다.
- 산에서 켜면 지금 있는 곳과 지금 시각으로 「꼭대기까지 가도 되는지, 늦어도 몇 시에 돌아서야 하는지」를 다시 계산합니다. 한 번 연 산길은 신호가 없어도 되고, 위치는 기기 밖으로 나가지 않습니다. 집에서는 있을 곳과 시각을 골라 미리 볼 수 있습니다.
- 산 21곳, 산길 24개를 담았습니다. 산과 가는 날을 고르면 늦어도 나서야 하는 시각이 나옵니다. 걸음과 눈길 여부를 바꾸면 다시 계산합니다. 해발 1,000m가 넘는 산은 12월부터 2월까지 눈길로 시작합니다.
- AI가 공식 오르막 시간과 비슷한 시간을 왕복인지 편도인지 밝히지 않고 적은 산길을 찾아, 공식 왕복 시간과 나란히 보여 줍니다. 한 답변에서 한라산은 왕복 9시간이라고 밝히고 설악산은 4시간이라고만 적었는데, 공단 안내로는 올라가는 데만 4시간입니다.
- AI의 말만 믿고 나서면 실제로 몇 시에 내려오는지 첫 화면에서 보여 주고, 그 하루를 입체 지형 위에서 그대로 걸어 볼 수 있습니다. 산마다 여러 AI가 말한 시간도 한 줄에 놓고 견줍니다.
- 하루를 옆으로 밀면 산 그늘이 입체 지형 위를 옮겨 갑니다.
- 일어날 시각, 돌아설 시각, 내려올 시각을 달력에 알람으로 넣습니다.
- 「가족에게 하산 시각 보내기」를 누르면 몇 시까지 연락이 없으면 전화해 달라는 글과 계획 링크를 보냅니다.
- 「산 고르기」 표에서 질문별로 AI가 많이 말한 산을, 지금 나서도 되는 산부터 봅니다.
- 산 및 등산로 전체(`/san/`), 산길마다, AI에게 한 질문마다 따로 열리는 주소가 있습니다. 질문 화면에서는 어느 AI가 어느 산을 말했는지 봅니다.
- 매주 새 답변이 들어오면 지난주보다 많이 나온 산과 적게 나온 산을 첫 화면에 적습니다.
- 한 번 연 산은 신호가 없는 곳에서도 열립니다. 담아 둔 화면일 때는 맨 위에 그렇다고 적습니다. 열어 본 적 없는 쪽은 안내 화면이 대신 뜹니다.

## GenRank 응답이 결과가 되는 길

첫 화면의 「한 AI는 4~5시간이라고 했어요」, 19:56, 해 질 때 서 있는 높이 1290m와 붉은 깃발은 모두 API가 준 답변의 시간으로 계산합니다. 답변을 코드에 옮겨 적은 곳은 없습니다.

1. `GET /questions/{slug}/results`가 준 답변 원문을 `data/genrank/weeks/<측정 주>.json`에 그대로 저장합니다.
2. `src/lib/genrank/extract.ts`가 원문에서 산 이름, 시간, 왕복인지 편도인지를 읽습니다. 산마다 답변 몇 편에 나왔는지도 여기서 읽은 것으로 셉니다.
3. `src/lib/told.ts`가 그 시간이 어느 산길의 것인지 가리고, 그 말을 믿으면 나서게 될 시각을 구합니다.
4. `src/lib/dusk.ts`가 그 시각에 나서 공식 시간대로 걸었을 때 해가 지는 순간의 지점을 찾습니다.

관리 기관의 소요 시간과 입산 마감은 GenRank에 없는 자료라 `data/official.json`에 출처와 함께 따로 둡니다. 두 자료를 맞대야 AI의 말과 실제가 얼마나 다른지 나옵니다.

## 화면을 정한 방법

첫 화면은 전날 밤 알람을 맞추는 손에 맞췄습니다. 390px 휴대폰의 첫 화면 안에 산 이름, 가는 날, 출발 시각, 알람 버튼, AI의 말을 믿었을 때의 결과가 차례로 다 들어옵니다.

![390px 휴대폰 첫 화면. 위에서부터 산 이름, 가는 날, 05:15, 알람 버튼, AI가 말한 시간과 19:56, 해 질 때 서 있는 자리](docs/phone-first.png)

390px 화면에서 위에서 아래로 놓은 차례입니다. 좌우 여백은 18px입니다.

| 차례 | 내용 | 글자 | 색 |
| --- | --- | --- | --- |
| 1 | 지리산 중산리 코스 | 23px, 굵기 720 | 짙은 녹색 `#16241f` |
| 2 | 가는 날, 길 상태, 걸음 | 15px | 짙은 녹색 |
| 3 | **05:15** | 90px, 굵기 760 | 짙은 녹색, 하늘색 바탕 `#cfe2e4` |
| 4 | 알람 맞추기, 산에서 켜기 | 17px, 높이 50px | 앞의 것만 채운 버튼 |
| 5 | AI가 말한 시간과 측정 주 | 17px, 15px | 짙은 녹색 |
| 6 | **19:56** 해가 지고 2시간 33분 뒤 | 47px, 굵기 760 | 붉은색 |
| 7 | 해 질 때 서 있는 자리 | 16px | 짙은 녹색, 지형 위에는 붉은 깃발 |

- **순서:** 답인 시각을 화면에서 가장 크게 쓰고(휴대폰 90px, 큰 화면 156px), 근거는 그 아래에 둡니다. 카드나 숫자 상자로 나누지 않습니다.
- **색:** 『사회과부도』의 등고 채색에서 가져왔습니다. 노랑은 볕, 남색은 그늘, 붉은색은 산길과 늦는 시각에만 씁니다. 하늘 배경은 고른 시각의 태양 높이에 따라 낮빛에서 밤빛으로 바뀌고, 글자색도 대비에 맞춰 바뀝니다.
- **그림:** 산은 실제 고도로 만든 입체 모형입니다. 시각을 옮기면 그늘이 실제 태양 방향으로 움직입니다. 색이 번지는 그라데이션 바탕, 떠 있는 카드와 그림자, 한쪽에 색 띠를 두른 상자, 이모지, 유리 상자는 쓰지 않습니다. `test/design.test.ts`가 스타일과 만들어진 화면 전체에서 이것들이 없는지 확인합니다.
- **글꼴:** Wanted Sans 한 벌에서 굵기와 크기로만 구분하고, 쓰는 글자만 남겨 100KB로 줄였습니다.

[`test/design.test.ts`](test/design.test.ts)

```ts
    expect(soft).toEqual([]);
    expect(css).not.toMatch(/backdrop-filter|filter:\s*blur/);
    for (const { name, body } of rules) if (/box-shadow/.test(body)) expect(name).toMatch(/needle/);
```

색은 [`src/styles/main.css`](src/styles/main.css)에 이것만 정해 두고 씁니다.

```css
  --paper: #f5f7f3;
  --ink: #16241f;
  --sun: #ffc52e;
  --shade: #5b769f;
  --dark: #141d33;
  --trail: #c93120;
  --sky: #cfe2e4;
```

`npm run phone`은 사이트맵의 32쪽을 320, 360, 390, 430px 너비로 모두 열어 재고, 기준에 어긋나면 실패합니다. 2026년 12월 24일 결과입니다.

| 잰 것 | 기준 | 가장 나쁜 값 |
| --- | --- | --- |
| 옆으로 넘친 화면 | 0 | 0 |
| 누르는 자리 | 24px 이상(WCAG 2.2 AA) | 26px |
| 글자 크기 | 13px 이상 | 13px |
| 글자와 배경의 대비 | 4.5:1 이상(WCAG AA) | 4.62:1 |

## 주소와 검색 정보

화면은 모두 미리 만든 HTML이라 자바스크립트 없이도 내용이 읽힙니다. 제목, 설명, 공유 그림은 `src/layouts/Base.astro`가 쪽마다 받아 넣고, `test/seo.test.ts`가 32쪽의 제목과 설명이 서로 다른지, 공유 그림이 1200×630으로 있는지 확인합니다. `noindex`는 404와 오프라인 안내에만 붙습니다. `robots.txt`는 모든 수집을 허용합니다.

```text
User-agent: *
Allow: /

Sitemap: https://haegeoreum.vercel.app/sitemap-index.xml
```

모든 쪽이 이 틀을 지나고, 산길 쪽은 산길마다 제목과 설명, 그림을 넘깁니다.

[`src/layouts/Base.astro`](src/layouts/Base.astro)

```astro
    <title>{title}</title>
    <meta name="description" content={description} />
    <link rel="canonical" href={canonical} />
    <meta property="og:title" content={title} />
    <meta property="og:description" content={description} />
    <meta property="og:image" content={imageUrl} />
```

[`src/pages/san/[slug].astro`](src/pages/san/%5Bslug%5D.astro)

```astro
<Base title={`${name}, 몇 시에 나서야 할까요? | 해거름`} description={description} image={`/og/${v.course.slug}.png`} jsonLd={breadcrumb(Astro.url.pathname, name, Astro.site!)}>
```

| 주소 | 쪽 | 제목 | 공유 그림 |
| --- | --- | --- | --- |
| `/` | 1 | 해거름 하산 시계 \| 해 지기 전에 내려오려면 몇 시에 나설까요? | `/og/home.png` |
| `/san/` 산 및 등산로 전체 | 1 | AI가 추천한 산 21곳, 늦어도 몇 시에 나설까요? | `/og/san.png` |
| `/san/<산길>/` | 24 | 지리산 중산리 코스, 몇 시에 나서야 할까요? | `/og/<산길>.png` |
| `/jilmun/<질문>/` AI에게 한 질문 | 5 | 겨울 눈꽃 · AI가 추천한 산과 출발 시각 | `/og/<질문>.png` |
| `/kijun/` 계산 방법 | 1 | 산행 출발 시각은 어떻게 계산하나요? | `/og/kijun.png` |

## GenRank.com으로 가는 링크

자료를 보여 주는 자리마다 그 자료가 나온 쪽으로 바로 이어 줍니다.

| 화면의 자료 | 이어지는 GenRank.com 쪽 |
| --- | --- |
| AI가 말한 걷는 시간과 인용문 | 그 답변이 나온 질문 `/ko-kr/q/<질문>` |
| 산마다 답변 몇 편에 나왔는지, 지난주와의 차이 | 그 산 `/ko-kr/e/<산>` |
| 여러 질문을 모아 센 숫자 | 산 및 등산로 `/ko-kr/c/places-travel-mountains`와 질문 5개 |

모두 누를 수 있는 `<a href>`이고, 바로 옆에 측정 주를 적습니다. `test/links.test.ts`는 만들어진 모든 화면을 열어, 답변 편수나 측정 주를 적은 문장에 GenRank.com 링크가 하나라도 빠지면 실패합니다. 첫 화면의 AI 말과 인용문은 이렇게 만듭니다.

[`src/components/Course.astro`](src/components/Course.astro)

```astro
          ? <><a href={questionUrl(claim!.answer.questionSlug)}>한 AI는 {josa(range(claim!), '이라고', '라고')} 했어요</a> <span class="nb when">GenRank.com {week(claim!.answer.week)} 측정 주{!risky && ','}</span>
            <cite>출처 <a href={questionUrl(claim.answer.questionSlug)}>GenRank.com 「{claim.answer.questionText}」</a> {claim.answer.modelName}, <span>{week(claim.answer.week)} 측정 주</span></cite>
```

[`src/lib/genrank/load.ts`](src/lib/genrank/load.ts)

```ts
export const questionUrl = (slug: string) => `${SITE}/q/${encodeURIComponent(slug)}`;
export const entityUrl = (slug: string) => `${SITE}/e/${encodeURIComponent(slug)}`;
```

## 실행

Node.js 22.18 이상이 필요합니다.

```sh
npm ci
npm run dev        # http://localhost:4321
npm test
npm run phone      # 휴대폰 화면 점검. 미리보기 서버(4330)를 띄워 두고 돌립니다
npm run build      # dist/ 에 정적 파일
```

API 키가 없으면 `data/genrank/fixture.json`의 지어낸 예시로 돌아가고, 모든 화면 위에 예시라는 띠가 뜹니다. 실제 자료를 받으려면 키를 `.env`에 넣고 새로 받습니다.

```sh
cp .env.example .env     # GENRANK_API_KEY=...
npm run refresh          # data/genrank/weeks/<측정 주>.json
REQUIRE_LIVE_DATA=1 npm run build
```

`REQUIRE_LIVE_DATA=1`이면 실제 자료가 없을 때 빌드가 멈춥니다. 배포할 때 켜 두세요. Vercel이 아닌 곳에 올릴 때는 `SITE_URL`에 배포 주소를 넣습니다.

## 사용한 GenRank API

모두 서버 쪽에서만 부릅니다. 키는 환경 변수로만 읽고 브라우저로 보내지 않습니다.

| 경로 | 쓰는 곳 |
| --- | --- |
| `GET /runs` | 완료된 새 측정 주가 있는지 확인 |
| `GET /questions/{slug}/results` | 산을 묻는 질문 5개에 AI 서비스마다 내놓은 답변 원문 |
| `GET /categories/places-travel-mountains/rankings` | 산 및 등산로 순위 |

응답은 측정 주마다 `data/genrank/weeks/`에 저장합니다. 이미 받은 주는 다시 부르지 않습니다. GitHub Actions(`.github/workflows/refresh.yml`)가 월요일과 화요일 오전 7시에 새 주를 확인해 커밋합니다. 화면에는 자료마다 측정 주와 GenRank 원문 링크가 붙습니다.

자료가 비었거나 늦거나 오류가 났을 때 화면에 이렇게 적습니다.

| 때 | 화면 | 만드는 곳 |
| --- | --- | --- |
| 그 산길의 걷는 시간을 말한 답이 없음 | 「걷는 시간을 적은 답이 없어요」와 답변 몇 편을 읽었는지. [관악산 사당능선](https://haegeoreum.vercel.app/san/gwanaksan-sadang/)에서 볼 수 있습니다 | `src/components/Course.astro` |
| 새 답변이 있는지 확인이 늦음 | 「새 답변이 있는지 확인하는 중이에요」 | `src/components/Latest.astro` |
| 확인에 실패함 | 「확인하지 못했어요」와 「다시 확인하기」 | `src/components/Latest.astro` |
| 열어 둔 사이 새 측정 주가 나옴 | 「새 답변이 나왔어요」와 「새 답변으로 보기」 | `src/components/Latest.astro` |
| GenRank API에서 새 주를 받지 못함 | 모든 화면 맨 위에 실패한 날짜와 지금 보이는 측정 주 | `src/layouts/Base.astro` |
| 입체 지형이 늦거나 뜨지 않음 | 안내와 「다시 불러오기」, 그동안은 그림 | `src/client/main.ts` |
| 위치를 찾지 못하거나 권한이 없음 | 까닭과 함께 「가까운 곳을 직접 고르세요」 | `src/client/here.ts` |

느린 응답, 새 자료, 오류를 알리는 코드입니다.

[`src/components/Latest.astro`](src/components/Latest.astro)

```ts
    const slow = setTimeout(() => say(`새 답변이 있는지 확인하는 중이에요. 지금은 ${dots(mine)} 측정 주의 답변이에요.`), PATIENCE);
      if (week > mine) say(`${dots(week)} 측정 주의 새 답변이 나왔어요.`, ['새 답변으로 보기', () => location.reload()]);
      say(`새 답변이 있는지 확인하지 못했어요. ${dots(mine)} 측정 주의 답변을 보여 드려요.`, ['다시 확인하기', () => void check()]);
```

빈 결과와 API 실패는 미리 만드는 HTML에 들어갑니다.

[`src/components/Course.astro`](src/components/Course.astro)

```astro
            : <dd class="none">걷는 시간을 적은 답이 없어요</dd>}
            <p class="zero"><b><a href={rankOf(v.mountain)?.url ?? sourceLink}>{named}편 중 0편</a></b>
```

[`src/layouts/Base.astro`](src/layouts/Base.astro)

```astro
    {(refreshFailed || genrank.stale) && <p class="sample" role="note">{refreshFailed && checkedOn ? `${checkedOn.replaceAll('-', '.')}에 GenRank.com의 새 답변을 받지 못해`
```

이 글에 옮긴 코드는 `test/readme.test.ts`가 실제 파일과 같은지 확인합니다.

측정 주마다 답변을 몇 편 받았는지는 [계산 방법](https://haegeoreum.vercel.app/kijun/#jaryo)에 적습니다.

## 계산하는 방법

1. 등산로(OpenStreetMap)를 약 100m마다 끊어 지점마다 고도를 읽습니다.
2. 지점마다 둘레 45km의 능선 높이를 방위 2° 간격으로 재어 둡니다. 지구 곡률과 대기 굴절을 넣습니다.
3. 그날의 태양 자리를 NOAA 식으로 구하고, 능선보다 낮으면 그늘로 봅니다.
4. 걷는 시간은 관리 기관 안내에 맞춥니다. 내려오는 시간이 따로 안내되지 않은 곳은 DIN 33466보다 짧게 잡지 않고, 안내가 아예 없는 곳은 DIN 33466으로 계산합니다.
5. 산림청의 「일몰 2시간 전 하산하기!」와 그 철의 입산 마감을 모두 지키는 가장 늦은 시각을 고릅니다.

GenRank 답변에서 산, 시간, 거리를 읽는 일은 `src/lib/genrank/extract.ts`의 규칙이 합니다. 언어 모델을 부르지 않으므로 같은 답변에서는 늘 같은 결과가 나옵니다. 다른 길을 말한 시간은 쓰지 않습니다. 왕복인지 편도인지 알 수 없는 시간은 공식 오르막 시간과 맞을 때만 「공식 오르막 시간과 비슷한 답」으로 따로 보여 줍니다.

AI가 말한 시간이 어느 코스의 것인지는 `src/lib/told.ts`가 가립니다. 시간을 적은 문장이나 바로 곁 문장에 들머리나 코스 이름이 있어야 하고, 다른 길 이름이 섞이면 버립니다. 그 시간만 믿고 나섰을 때 실제로 몇 시에 내려오는지도 여기서 계산합니다. 저장해 둔 모든 측정 주의 답변을 쓰며, 인용마다 그 답변의 측정 주를 적습니다.

## 한계

- 날씨와 눈 깊이는 들어 있지 않습니다. 통제는 확인한 날의 공지만 날짜와 함께 적습니다. 나서기 전에 관리 기관 공지를 확인하세요.
- 고도 자료의 한 칸이 약 30m라 좁은 골짜기와 나무 그늘은 담기지 않습니다. 그늘 시각은 10분 단위로 이르게 적습니다.
- 입산 마감은 2026년 12월 24일에 확인했고, 겨울과 나머지 철을 나누어 씁니다. 출처는 `data/official.json`에 코스마다 적었습니다.

## 폴더

| 자리 | 내용 |
| --- | --- |
| `src/lib/plan.ts`, `sun.ts`, `terrain.ts` | 출발 시각, 태양, 그늘 |
| `src/lib/here.ts` | 산에서 돌아설 시각 |
| `src/lib/dusk.ts` | AI 말대로 걸었을 때 해가 지는 순간 서 있는 자리 |
| `src/lib/pace.ts` | 다녀온 산행으로 재는 내 걸음 |
| `src/lib/genrank/` | API 호출, 응답 검사, 답변 읽기 |
| `src/client/` | 입체 지형(WebGL2)과 화면 동작 |
| `scripts/` | 자료 받기, 지형 만들기, 공유 그림, 시연 영상, 글꼴 줄이기, 휴대폰 화면 점검 |
| `data/` | 코스, 관리 기관 안내, 지형, GenRank 측정 주 |

지형을 다시 만들 때만 `npm run terrain`을 씁니다. OpenStreetMap 원본이 `.cache/`에 있어야 합니다.

## 자료와 라이선스

- AI 답변과 순위: [GenRank.com](https://www.genrank.com/)
- 등산로: © [OpenStreetMap](https://www.openstreetmap.org/copyright) 기여자, ODbL
- 고도: [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)
- 글꼴: [Wanted Sans](https://github.com/wanteddev/wanted-sans), SIL OFL 1.1 (`public/fonts/OFL.txt`)
