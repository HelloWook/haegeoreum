# 해거름

AI가 추천한 산에 그 AI의 말만 믿고 가면 **해 질 때 산속 어디에 서 있게 되는지**, 그 자리에 눈높이로 미리 서 보는 웹사이트입니다. AI에게 산을 추천받은 사람이 가기 전날 밤, 알람을 맞추기 전에 엽니다. <https://haegeoreum.vercel.app>

지리산을 물었더니 한 AI는 4~5시간 걸린다고 했습니다. 그 말을 왕복으로 알고 나서면 해가 지는 17:29에 높이 1290m 산속에 있고, 내려갈 길이 2.8km 남습니다(2027년 1월 3일, 눈길). 해거름은 그 자리의 풍경을 실제 고도와 태양 위치로 그립니다. 불을 켜고 끝까지 내려가 볼 수도 있고, 일찍 나섰다면 볕이 들었을 같은 자리와 견줄 수도 있습니다.

![지리산 산속에서 해가 진 순간의 눈높이 풍경. 붉은 산길이 2.8km 남아 있다](docs/first.png)

![휴대폰 화면 다섯. 해 질 때 서 있는 자리, 불을 켜고 내려가는 밤길, 일찍 나섰을 때의 같은 자리, 산속에서 해가 지는 산길 목록, 산에서 돌아설 시각](docs/phone.png)

## 실행

Node.js 22.18 이상이 필요합니다. 키가 없어도 저장해 둔 답변으로 모든 화면이 열립니다.

```sh
npm ci
npm run dev      # http://localhost:4321
npm test
npm run build    # dist/ 에 정적 파일
```

새 답변을 받을 때만 키를 씁니다.

```sh
cp .env.example .env    # GENRANK_API_KEY=발급받은 키
npm run refresh         # data/genrank/weeks/<측정 주>.json
```

## 사용한 GenRank.com API

| 경로 | 쓰는 곳 |
| --- | --- |
| `GET /runs` | 완료된 새 측정 주 확인 |
| `GET /questions/{slug}/results` | 산을 묻는 질문 5개의 AI 답변 원문. 산 이름과 걷는 시간을 읽음 |
| `GET /categories/places-travel-mountains/rankings` | 산 및 등산로 순위 |

첫 화면의 「4~5시간」과 서 있는 자리는 답변 원문에서 읽은 시간으로 계산합니다. `src/lib/genrank/extract.ts`가 시간을 읽고, `told.ts`가 어느 산길의 시간인지 가리고, `dusk.ts`가 해 질 때의 자리를 찾습니다.

키는 서버에서만 읽고 브라우저로 보내지 않습니다. 응답은 측정 주마다 저장하고, 이미 받은 주는 다시 부르지 않습니다. GitHub Actions(`.github/workflows/refresh.yml`)가 **매주 월·화 07:00에 새 주를 받아 커밋하고 다시 배포**합니다.

## 비었거나 늦거나 실패했을 때

| 때 | 화면에 나오는 말 | 만드는 곳 |
| --- | --- | --- |
| 걷는 시간을 말한 답이 없음 | 「걷는 시간을 적은 답이 없어요」와 읽은 답변 수. [관악산](https://haegeoreum.vercel.app/san/gwanaksan-sadang/)에서 볼 수 있음 | `Course.astro` |
| 새 답변 확인이 늦음 | 「새 답변이 있는지 확인하는 중이에요」 | `Latest.astro` |
| 확인에 실패함 | 「확인하지 못했어요」와 「다시 확인하기」 버튼 | `Latest.astro` |
| API에서 새 주를 받지 못함 | 모든 화면 맨 위에 실패한 날짜와 지금 보이는 측정 주 | `Base.astro` |
| 입체 지형이 뜨지 않음 | 미리 그린 그림 | `Stand.astro` |
| 위치를 찾지 못함 | 까닭과 「가까운 곳을 직접 고르세요」 | `here.ts` |

[`src/components/Latest.astro`](src/components/Latest.astro)

```ts
    const slow = setTimeout(() => say(`새 답변이 있는지 확인하는 중이에요. 지금은 ${dots(mine)} 측정 주의 답변이에요.`), PATIENCE);
      say(`새 답변이 있는지 확인하지 못했어요. ${dots(mine)} 측정 주의 답변을 보여 드려요.`, ['다시 확인하기', () => void check()]);
```

## 데이터에서 찾은 것

10주 동안의 답변 359편에서 어느 산길인지 분명한 걷는 시간을 모두 찾았더니 50번이었습니다. 그 시간만 믿고 나서면 **9번은 산속에서 해가 집니다**. 일몰을 함께 말한 답은 그 가운데 1편뿐입니다(2026년 12월 27일 측정 주까지, 2027년 1월 3일의 해와 눈길). GenRank.com의 순위에는 산이 몇 번 나왔는지만 있어, 답변 원문을 지형과 태양에 겹쳐야 나오는 사실입니다. 첫 화면 아래 「50번 가운데 9번」에서 산마다 그 자리의 풍경과 AI의 말을 봅니다.

## 할 수 있는 일

- 산길 24개와 가는 날, 걸음, 눈길, 나서는 시각을 바꾸면 해 질 때 서 있는 자리와 풍경이 따라 바뀝니다.
- 그 자리를 피하는 출발 시각을 받아 일어날 때, 돌아설 때, 내려올 때의 알람을 달력에 넣습니다.
- 산에서 켜면 휴대폰이 잡은 자리에서 늦어도 언제 돌아설지 다시 계산합니다. 한 번 연 산길은 신호가 없어도 열립니다.
- 다녀와서 내려온 시각을 적으면 다음 산은 내 걸음으로 계산합니다.

## GenRank.com으로 가는 링크

AI의 말과 답변 수 옆마다 그 자료의 쪽으로 가는 `<a href>`와 측정 주를 적습니다. 인용은 질문 `/ko-kr/q/<질문>`, 산마다 센 수는 `/ko-kr/e/<산>`, 모아 센 수는 `/ko-kr/c/places-travel-mountains`로 이어집니다. 하나라도 빠지면 `test/links.test.ts`가 실패합니다.

## 주소와 검색 정보

32쪽이 모두 미리 만든 HTML이고 제목, 설명, 공유 그림이 저마다 다릅니다. `test/seo.test.ts`가 확인합니다.

| 주소 | 제목 | 공유 그림 |
| --- | --- | --- |
| `/` | 해거름 \| AI 말대로 산에 가면 해 질 때 서 있을 자리에 미리 서 보기 | `/og/home.png` |
| `/san/<산길>/` 24쪽 | 지리산 중산리 코스, 해 질 때 어디에 서 있을까요? | `/og/<산길>.png` |
| `/jilmun/<질문>/` 5쪽 | 겨울 눈꽃, AI가 추천한 산에서 해 질 때 서 있을 자리 | `/og/<질문>.png` |
| `/san/`, `/kijun/` | 산 및 등산로 전체, 계산 방법 | 저마다 한 장 |

[`src/layouts/Base.astro`](src/layouts/Base.astro)

```astro
    <title>{title}</title>
    <meta name="description" content={description} />
    <link rel="canonical" href={canonical} />
    <meta property="og:image" content={imageUrl} />
```

## 화면

- 첫 화면의 절반이 그 자리의 풍경입니다. 하늘빛은 그 시각의 태양 높이를 따르고, 글자색도 대비에 맞춰 바뀝니다.
- 색은 『사회과부도』의 등고 채색에서 가져왔습니다. 땅에는 지도처럼 등고선을 긋고, 붉은색은 산길에만 씁니다.
- 그라데이션 바탕, 떠 있는 카드, 이모지는 쓰지 않습니다. `test/design.test.ts`가 확인합니다.
- `npm run phone`이 32쪽을 320~430px 너비 넷으로 열어 잽니다. 옆으로 넘친 쪽 0, 가장 작은 누르는 자리 26px, 글자 13px, 대비 4.62:1입니다.

## 계산과 한계

등산로를 100m마다 끊어 고도와 둘레 45km의 능선을 재고, 그날의 태양과 견줍니다. 걷는 시간은 관리 기관 안내에 맞추고, 안내가 없으면 DIN 33466으로 계산합니다. 자리마다 119 신고에 쓰는 국가지점번호도 적습니다. 자세한 기준은 [계산 방법](https://haegeoreum.vercel.app/kijun/)에 있습니다.

고도 한 칸이 약 30m라 작은 굴곡은 실제와 다르고, 나무와 건물, 날씨는 그리지 않습니다. 나서기 전에 관리 기관 공지를 확인하세요.

## 자료와 라이선스

AI 답변과 순위 [GenRank.com](https://www.genrank.com/), 등산로 © [OpenStreetMap](https://www.openstreetmap.org/copyright) 기여자(ODbL), 고도 [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), 글꼴 [Wanted Sans](https://github.com/wanteddev/wanted-sans)(OFL 1.1). 관리 기관 안내의 출처는 `data/official.json`에 적었습니다.
