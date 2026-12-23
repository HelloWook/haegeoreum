# 해거름

AI가 추천한 산에서 해 지기 전에 내려오려면 **늦어도 몇 시에 나서야 하는지** 알려 주는 웹사이트입니다.

AI에게 갈 만한 산을 물으면 이름과 걷는 시간은 말해 줘도 몇 시까지 출발해야 하는지는 좀처럼 말해 주지 않습니다. 해거름은 [GenRank.com](https://www.genrank.com/)이 매주 모으는 AI 답변에서 산과 걷는 시간을 읽습니다. 그리고 실제 지형, 그날의 태양, 관리 기관의 입산 마감을 겹쳐 출발 시각을 계산합니다.

![함백산에서 늦어도 11시 25분에는 나서야 한다고 알려 주는 첫 화면](docs/first.png)

## 할 수 있는 일

- 산 21곳, 산길 24개를 담았습니다. 산과 가는 날을 고르면 늦어도 나서야 하는 시각이 나옵니다. 걸음과 눈길 여부를 바꾸면 다시 계산합니다. 해발 1,000m가 넘는 산은 12월부터 2월까지 눈길로 시작합니다.
- 같은 산길을 두고 AI마다 다르게 말한 시간을 한 줄에 놓고, 그 말만 믿고 나섰을 때 실제로 몇 시에 내려오는지 보여 줍니다.
- 하루를 옆으로 밀면 산 그늘이 입체 지형 위를 옮겨 갑니다.
- 일어날 시각, 돌아설 시각, 내려올 시각을 달력에 알람으로 넣습니다.
- 가족에게 「하산 약속」을 보냅니다. 몇 시까지 연락이 없으면 전화해 달라는 글과 계획 링크가 들어갑니다.
- 「늦잠 잤다면」 표에서 질문별로 AI가 많이 말한 산을, 지금 나서도 되는 산부터 봅니다.
- 한 번 연 산은 신호가 없는 곳에서도 열립니다. 열어 본 적 없는 쪽은 안내 화면이 대신 뜹니다.

## 실행

Node.js 22.18 이상이 필요합니다.

```sh
npm ci
npm run dev        # http://localhost:4321
npm test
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

응답은 측정 주마다 `data/genrank/weeks/`에 저장합니다. 이미 받은 주는 다시 부르지 않습니다. GitHub Actions(`.github/workflows/refresh.yml`)가 월요일 오전 7시에 새 주를 확인해 커밋합니다. 화면에는 자료마다 측정 주와 GenRank 원문 링크가 붙습니다.

## 계산하는 방법

1. 등산로(OpenStreetMap)를 약 100m마다 끊어 지점마다 고도를 읽습니다.
2. 지점마다 둘레 45km의 능선 높이를 방위 2° 간격으로 재어 둡니다. 지구 곡률과 대기 굴절을 넣습니다.
3. 그날의 태양 자리를 NOAA 식으로 구하고, 능선보다 낮으면 그늘로 봅니다.
4. 걷는 시간은 관리 기관 안내에 맞춥니다. 내려오는 시간이 따로 안내되지 않은 곳은 DIN 33466보다 짧게 잡지 않고, 안내가 아예 없는 곳은 DIN 33466으로 계산합니다.
5. 산림청의 「일몰 2시간 전 하산하기!」와 그 철의 입산 마감을 모두 지키는 가장 늦은 시각을 고릅니다.

GenRank 답변에서 산, 시간, 거리를 읽는 일은 `src/lib/genrank/extract.ts`의 규칙이 합니다. 언어 모델을 부르지 않으므로 같은 답변에서는 늘 같은 결과가 나옵니다. 왕복인지 편도인지 알 수 없거나 다른 길을 말한 시간은 계산에 쓰지 않습니다.

AI가 말한 시간이 어느 코스의 것인지는 `src/lib/told.ts`가 가립니다. 시간을 적은 문장이나 바로 곁 문장에 들머리나 코스 이름이 있어야 하고, 다른 길 이름이 섞이면 버립니다. 그 시간만 믿고 나섰을 때 실제로 몇 시에 내려오는지도 여기서 계산합니다. 저장해 둔 모든 측정 주의 답변을 쓰며, 인용마다 그 답변의 측정 주를 적습니다.

## 한계

- 날씨와 눈 깊이는 들어 있지 않습니다. 통제는 확인한 날의 공지만 날짜와 함께 적습니다. 나서기 전에 관리 기관 공지를 확인하세요.
- 고도 자료의 한 칸이 약 30m라 좁은 골짜기와 나무 그늘은 담기지 않습니다. 그늘 시각은 10분 단위로 이르게 적습니다.
- 입산 마감은 2026년 12월 24일에 확인했고, 겨울과 나머지 철을 나누어 씁니다. 출처는 `data/official.json`에 코스마다 적었습니다.

## 폴더

| 자리 | 내용 |
| --- | --- |
| `src/lib/plan.ts`, `sun.ts`, `terrain.ts` | 출발 시각, 태양, 그늘 |
| `src/lib/genrank/` | API 호출, 응답 검사, 답변 읽기 |
| `src/client/` | 입체 지형(WebGL2)과 화면 동작 |
| `scripts/` | 자료 받기, 지형 만들기, 공유 그림, 시연 영상, 글꼴 줄이기 |
| `data/` | 코스, 관리 기관 안내, 지형, GenRank 측정 주 |

지형을 다시 만들 때만 `npm run terrain`을 씁니다. OpenStreetMap 원본이 `.cache/`에 있어야 합니다.

## 자료와 라이선스

- AI 답변과 순위: [GenRank.com](https://www.genrank.com/)
- 등산로: © [OpenStreetMap](https://www.openstreetmap.org/copyright) 기여자, ODbL
- 고도: [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)
- 글꼴: [Wanted Sans](https://github.com/wanteddev/wanted-sans), SIL OFL 1.1 (`public/fonts/OFL.txt`)
