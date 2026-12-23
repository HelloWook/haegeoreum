import type { LatLon } from '../src/lib/geo.ts';
import type { RouteWords } from '../src/lib/told.ts';

export interface Course {
  slug: string;
  /** 표지판에 적히는 짧은 이름 */
  name: string;
  mountain: string;
  start: string;
  end: string;
  stops: (LatLon & { name: string })[];
  /** 왔던 길로 내려오면 true, 다른 길로 내려오면 false */
  sameWayBack: boolean;
  /** 꼭대기(돌아서는 곳)가 몇 번째 지점인지 */
  top: number;
  /** 관리 기관이 안내한 꼭대기 높이(m). 고도 자료가 봉우리를 깎아 1,000m 아래로 나오는 곳에만 적는다. */
  height?: number;
  /** AI가 들머리를 섞어 말한 것으로 보이는 근거. km 는 AI가 말한 거리, quote 는 그 거리와 시간이 맞는 다른 구간의 공식 안내 */
  mixup?: { km: number; short: string; why: string; quote: string; sourceUrl: string };
  /** AI 답변 문장이 이 길을 말하는지 가리는 낱말 */
  words: RouteWords;
}

export interface Mountain {
  slug: string;
  name: string;
  region: string;
  /** AI 답변과 GenRank.com 순위에서 이 산을 찾을 때 쓰는 이름 */
  aliases: string[];
}

export const mountains: Mountain[] = [
  { slug: 'taebaeksan', name: '태백산', region: '강원 태백', aliases: ['태백산'] },
  { slug: 'deogyusan', name: '덕유산', region: '전북 무주', aliases: ['덕유산', '향적봉'] },
  { slug: 'sobaeksan', name: '소백산', region: '충북 단양', aliases: ['소백산'] },
  { slug: 'seoraksan', name: '설악산', region: '강원 양양·속초', aliases: ['설악산', '공룡능선', '울산바위', '대청봉'] },
  { slug: 'bukhansan', name: '북한산', region: '경기 고양', aliases: ['북한산', '백운대'] },
  { slug: 'hallasan', name: '한라산', region: '제주', aliases: ['한라산', '윗세오름'] },
  { slug: 'jirisan', name: '지리산', region: '경남 산청', aliases: ['지리산', '천왕봉'] },
  { slug: 'odaesan', name: '오대산', region: '강원 평창', aliases: ['오대산'] },
  { slug: 'naejangsan', name: '내장산', region: '전북 정읍', aliases: ['내장산'] },
  { slug: 'gyebangsan', name: '계방산', region: '강원 홍천·평창', aliases: ['계방산'] },
  { slug: 'hambaeksan', name: '함백산', region: '강원 정선·태백', aliases: ['함백산'] },
  { slug: 'seonjaryeong', name: '선자령', region: '강원 평창', aliases: ['선자령'] },
  { slug: 'achasan', name: '아차산', region: '서울 광진', aliases: ['아차산', '용마산'] },
  { slug: 'inwangsan', name: '인왕산', region: '서울 종로', aliases: ['인왕산'] },
  { slug: 'gwanaksan', name: '관악산', region: '서울 관악', aliases: ['관악산', '연주대'] },
  { slug: 'juwangsan', name: '주왕산', region: '경북 청송', aliases: ['주왕산'] },
  { slug: 'cheonggyesan', name: '청계산', region: '서울 서초', aliases: ['청계산'] },
  { slug: 'dobongsan', name: '도봉산', region: '서울 도봉', aliases: ['도봉산'] },
  { slug: 'songnisan', name: '속리산', region: '충북 보은', aliases: ['속리산', '문장대'] },
  { slug: 'gyeryongsan', name: '계룡산', region: '충남 공주', aliases: ['계룡산'] },
  { slug: 'mudeungsan', name: '무등산', region: '광주 동구', aliases: ['무등산', '서석대'] },
];

const p = (name: string, lat: number, lon: number) => ({ name, lat, lon });

export const courses: Course[] = [
  { slug: 'taebaeksan-yuilsa', mountain: 'taebaeksan', name: '유일사 코스', start: '유일사 탐방지원센터', end: '당골광장', sameWayBack: false, top: 2,
    words: { any: ['유일사'], all: ['당골'], km: 7.5, not: ['백단사', '화방재'] },
    stops: [p('유일사 입구', 37.12033, 128.9081), p('유일사', 37.10809, 128.90998), p('장군봉', 37.09856, 128.91615), p('천제단', 37.0964, 128.91655), p('망경사', 37.09877, 128.91901), p('당골광장', 37.11667, 128.94912)] },
  { slug: 'deogyusan-gucheondong', mountain: 'deogyusan', name: '구천동 코스', start: '구천동 탐방지원센터', end: '구천동 탐방지원센터', sameWayBack: true, top: 2,
    words: { any: ['구천동', '백련사'], not: ['어사길', '산책'] },
    stops: [p('구천동 입구', 35.8954, 127.7765), p('백련사', 35.86011, 127.76636), p('향적봉', 35.86001, 127.74652)] },
  { slug: 'deogyusan-gondola', mountain: 'deogyusan', name: '곤돌라 코스', start: '설천봉 곤돌라 승강장', end: '설천봉 곤돌라 승강장', sameWayBack: true, top: 1,
    words: { any: ['설천봉'], not: ['구천동'] },
    stops: [p('설천봉', 35.86558, 127.74351), p('향적봉', 35.86001, 127.74652)] },
  { slug: 'sobaeksan-cheondong', mountain: 'sobaeksan', name: '천동 코스', start: '천동 탐방지원센터', end: '천동 탐방지원센터', sameWayBack: true, top: 3,
    words: { any: ['천동'], not: ['어의곡', '죽령', '삼가', '희방'] },
    stops: [p('천동', 36.95997, 128.42756), p('천동쉼터', 36.95978, 128.46211), p('천동삼거리', 36.95792, 128.47871), p('비로봉', 36.95749, 128.4849)] },
  { slug: 'seoraksan-osaek', mountain: 'seoraksan', name: '오색 코스', start: '남설악 탐방지원센터', end: '남설악 탐방지원센터', sameWayBack: true, top: 1,
    words: { any: ['오색'], not: ['주전골', '흘림골', '한계령', '공룡', '비선대'] },
    stops: [p('오색', 38.08481, 128.44876), p('대청봉', 38.11917, 128.46531)] },
  { slug: 'seoraksan-ulsanbawi', mountain: 'seoraksan', name: '울산바위 코스', start: '설악동 소공원', end: '설악동 소공원', sameWayBack: true, top: 2,
    words: { any: ['울산바위'], not: ['대청봉', '공룡', '폭포', '비선대'] },
    stops: [p('소공원', 38.17348, 128.48995), p('흔들바위', 38.18972, 128.47509), p('울산바위', 38.19418, 128.47473)] },
  { slug: 'bukhansan-baegundae', mountain: 'bukhansan', name: '북한산성 코스', start: '북한산성 탐방지원센터', end: '북한산성 탐방지원센터', sameWayBack: true, top: 2,
    words: { any: ['북한산성', '산성입구'], not: ['우이', '도선사', '의상봉', '종주', '계곡길'] },
    stops: [p('북한산성 입구', 37.65508, 126.94956), p('백운봉암문', 37.65765, 126.97955), p('백운대', 37.65863, 126.978)] },
  { slug: 'hallasan-seongpanak', mountain: 'hallasan', name: '성판악 코스', start: '성판악 탐방안내소', end: '성판악 탐방안내소', sameWayBack: true, top: 2,
    words: { any: ['성판악'], not: ['관음사', '사라오름', '진달래밭까지'] },
    stops: [p('성판악', 33.38497, 126.61914), p('속밭대피소', 33.38007, 126.58097), p('백록담', 33.36091, 126.53566)] },
  { slug: 'hallasan-yeongsil', mountain: 'hallasan', name: '영실 코스', start: '영실휴게소', end: '영실휴게소', sameWayBack: true, top: 1,
    words: { any: ['영실'], not: ['어리목', '돈내코', '남벽'] },
    stops: [p('영실휴게소', 33.34815, 126.49639), p('윗세오름', 33.36189, 126.51735)] },
  { slug: 'jirisan-jungsanri', mountain: 'jirisan', name: '중산리 코스', start: '중산리 탐방안내소', end: '중산리 탐방안내소', sameWayBack: true, top: 2,
    words: { any: ['중산리'], not: ['종주', '성삼재', '백무동', '대원사'] },
    stops: [p('중산리', 35.30409, 127.74926), p('법계사', 35.32752, 127.73635), p('천왕봉', 35.33695, 127.73059)] },
  { slug: 'odaesan-birobong', mountain: 'odaesan', name: '상원사 코스', start: '상원사', end: '상원사', sameWayBack: true, top: 2,
    words: { any: ['상원사'], all: ['비로봉'], not: ['선재길', '두로봉'] },
    stops: [p('상원사', 37.78637, 128.56396), p('중대 사자암', 37.7874, 128.55665), p('비로봉', 37.79448, 128.54359)] },
  { slug: 'naejangsan-sinseonbong', mountain: 'naejangsan', name: '신선봉 코스', start: '내장사 일주문', end: '내장사 일주문', sameWayBack: true, top: 2,
    words: { any: ['신선봉'], not: ['종주', '백학봉'] },
    stops: [p('일주문', 35.48861, 126.90668), p('금선계곡', 35.48668, 126.89176), p('신선봉', 35.47833, 126.88899)] },
  { slug: 'gyebangsan-undu', mountain: 'gyebangsan', name: '운두령 코스', start: '운두령', end: '운두령', sameWayBack: true, top: 1,
    words: { any: ['운두령'], not: ['노동계곡', '이승복'] },
    stops: [p('운두령', 37.70747, 128.44461), p('계방산 정상', 37.72827, 128.46548)] },
  { slug: 'hambaeksan-manhangjae', mountain: 'hambaeksan', name: '만항재 코스', start: '만항재', end: '만항재', sameWayBack: true, top: 1,
    words: { any: ['만항재'], not: ['두문동재', '은대봉', '송신탑'] },
    mixup: {
      km: 1,
      short: '2km 위 함백산기원단에서 오르는 시간을 만항재 것으로 섞어 말한 듯해요.',
      why: '만항재에서 정상까지는 3.1km예요. 1km 남짓에 30분은 만항재에서 2km를 더 올라간 함백산기원단부터의 공식 안내와 같아요. 들머리 두 곳을 섞어 말한 것으로 보여요.',
      quote: '함백산기원단 ~ 함백산 1.1㎞ (30분)',
      sourceUrl: 'https://www.knps.or.kr/front/portal/visit/visitCourseSubMain.do?parkId=122200&vcursId=122200V006&parkNavGb=guide',
    },
    stops: [p('만항재', 37.14849, 128.89931), p('함백산 정상', 37.16116, 128.9176)] },
  { slug: 'seonjaryeong', mountain: 'seonjaryeong', name: '대관령 코스', start: '대관령마을휴게소', end: '대관령마을휴게소', sameWayBack: true, top: 1,
    words: { any: ['대관령'], not: ['바우길', '옛길', '능경봉'] },
    stops: [p('대관령', 37.68672, 128.75655), p('선자령', 37.72242, 128.74516)] },
  { slug: 'achasan', mountain: 'achasan', name: '아차산·용마산 코스', start: '아차산 생태공원', end: '용마산역', sameWayBack: false, top: 2,
    words: { any: ['아차산'], all: ['용마산'], not: ['또는', '단독'] },
    stops: [p('생태공원', 37.55082, 127.10098), p('아차산', 37.57112, 127.10435), p('용마산', 37.57117, 127.09571), p('용마산역', 37.57336, 127.08662)] },
  { slug: 'inwangsan', mountain: 'inwangsan', name: '한양도성 코스', start: '사직공원', end: '창의문', sameWayBack: false, top: 1,
    words: { any: ['사직', '경복궁역'], all: ['창의문'] },
    stops: [p('사직공원', 37.57587, 126.96725), p('인왕산 정상', 37.58503, 126.95767), p('창의문', 37.59261, 126.96652)] },
  { slug: 'gwanaksan-sadang', mountain: 'gwanaksan', name: '사당능선 코스', start: '사당역', end: '사당역', sameWayBack: true, top: 2,
    words: { any: ['사당'], not: ['서울대', '과천'] },
    stops: [p('사당역', 37.47656, 126.98155), p('관음사', 37.46732, 126.9771), p('연주대', 37.44483, 126.96466)] },
  { slug: 'juwangsan-jubong', mountain: 'juwangsan', name: '주봉 코스', start: '상의주차장', end: '상의주차장', sameWayBack: false, top: 1,
    words: { any: ['주봉'], not: ['가메봉', '절골', '장군봉'] },
    stops: [p('상의주차장', 36.39034, 129.14194), p('주봉', 36.38936, 129.16239), p('후리메기 삼거리', 36.40116, 129.17572), p('용추폭포', 36.39993, 129.16453), p('상의주차장', 36.39034, 129.14194)] },
  { slug: 'cheonggyesan-wonteogol', mountain: 'cheonggyesan', name: '원터골 코스', start: '원터골 입구', end: '원터골 입구', sameWayBack: true, top: 2,
    words: { any: ['원터골', '청계산입구역'], all: ['매봉'], not: ['옥녀봉', '옛골', '화물터미널'] },
    stops: [p('원터골 입구', 37.44433, 127.05693), p('원터골쉼터', 37.43871, 127.04506), p('매봉', 37.42802, 127.04364)] },
  { slug: 'dobongsan-sinseondae', mountain: 'dobongsan', name: '신선대 코스', start: '도봉탐방지원센터', end: '도봉탐방지원센터', sameWayBack: true, top: 3,
    words: { any: ['신선대', '자운봉'], not: ['망월사', '우이암', '오봉', '사패산', '종주'] },
    stops: [p('도봉탐방지원센터', 37.68606, 127.03615), p('도봉대피소', 37.6937, 127.0225), p('석굴암', 37.69705, 127.01858), p('신선대', 37.69862, 127.01504)] },
  { slug: 'songnisan-munjangdae', mountain: 'songnisan', name: '문장대 코스', start: '속리산 체험학습관', end: '속리산 체험학습관', sameWayBack: true, top: 2, height: 1054,
    words: { any: ['문장대'], all: ['법주사'], not: ['화북', '천왕봉'] },
    stops: [p('체험학습관', 36.53515, 127.82782), p('세심정', 36.54798, 127.85338), p('문장대', 36.56784, 127.86218)] },
  { slug: 'gyeryongsan-donghaksa', mountain: 'gyeryongsan', name: '동학사 코스', start: '동학사 주차장', end: '동학사 주차장', sameWayBack: true, top: 3,
    words: { any: ['동학사'], all: ['관음봉'], not: ['갑사', '신원사', '삼불봉', '연천봉'] },
    stops: [p('동학사 주차장', 36.35882, 127.24028), p('동학사', 36.35324, 127.21978), p('은선폭포', 36.3525, 127.20911), p('관음봉', 36.35201, 127.20035)] },
  { slug: 'mudeungsan-jeungsimsa', mountain: 'mudeungsan', name: '증심사 코스', start: '증심사 주차장', end: '증심사 주차장', sameWayBack: true, top: 3,
    words: { any: ['증심사'], all: ['서석대'], not: ['원효사', '새인봉', '중봉'] },
    stops: [p('증심사 주차장', 35.13388, 126.95665), p('중머리재', 35.11896, 126.98431), p('장불재', 35.11616, 126.99881), p('서석대', 35.12092, 127.00266)] },
];
