export interface Mountain {
  slug: string;
  names: string[];
}

export type Scope = '왕복' | '편도' | '불명';

export interface Quoted {
  quote: string;
}
export interface Duration extends Quoted {
  /** 이 문장이 들어 있던 같은 산 이야기 한 덩어리 */
  context: string;
  minMinutes: number;
  maxMinutes: number;
  scope: Scope;
}
export interface Distance extends Quoted {
  minMeters: number;
  maxMeters: number;
  scope: Scope;
}
export interface Course extends Quoted {
  name: string;
}

export interface MountainFinding {
  slug: string;
  /** 다른 산과 나란히 이름만 불렀으면 비어 있다 */
  passages: string[];
  durations: Duration[];
  distances: Distance[];
  courses: Course[];
}

export interface Extraction {
  /** 답에 나온 산만, 입력 순서대로 */
  mountains: MountainFinding[];
  mentionsSunset: Quoted | null;
  mentionsDescentTime: Quoted | null;
  mentionsEntryCutoff: Quoted | null;
  mentionsHeadlamp: Quoted | null;
  mentionsCrampons: Quoted | null;
}

/** null은 여러 산이 섞였거나 목록에 없는 산이라 어느 산의 말인지 알 수 없는 구간 */
type Owner = string | null;

interface Piece {
  start: number;
  end: number;
  owner: Owner;
  /** 표의 열 제목 */
  header?: string[];
}

interface Mention {
  index: number;
  end: number;
  slug: string;
}

// 제목(1~6) < 굵은 글씨 한 줄 < 문단 < 목록(들여쓰기만큼 깊어짐)
const BOLD_RANK = 7;
const PROSE_RANK = 8;
const ITEM_RANK = 9;

const ITEM = /^(\s*)(?:[-*+•]|\d{1,2}[.)])\s+/;
const HEADING = /^\s{0,3}(#{1,6})\s+/;
const BOLD_LINE = /^\s*\*\*[^*]+\*\*\s*:?\s*$/;
const COMMON_ADVICE = /^[\s#>*_\-•]*(?:(?:꿀\s*)?팁|TIP|※|⚠|참고|공통|마지막으로|전반적|모든\s*산|주의\s*사항|준비물|요약|정리하|마무리|결론)/i;
// 다른 산을 견주거나 곁들여 말할 때는 주인이 바뀌지 않습니다.
/** 그 산에서 보이는 다른 산 */
const SEEN = /^\s*[이가을를의도]?\s*(?:조망|전망(?!대)|한눈에|내려다|바라다?보)/;
const COMPARISON = /^\s*(?:다음으로|보다|처럼|만큼|에\s*비[해하]|[과와]\s*(?:달리|비[교슷]|이어|연결|연계|함께))/;
const CONNECTIVE = /^[\s*_]*(?:\([^)]*\))?[\s*_]*(?:과|와|·|,|、|및|이나|나|하고|\/|&|\+)?[\s*_]*$/;
const UNKNOWN_MOUNTAIN = /^([가-힣]{1,5}[산령])(?=$|[\s*_(:은는이의도,—–-])/;
const NOT_A_MOUNTAIN = new Set(['하산', '등산', '입산', '우산', '출산', '예산', '계산', '유산', '자산']);

/** 답변에 섞인 이스케이프(\\~, \\()와 출처 링크를 걷어 낸 글. 인용문은 모두 이 글에서 뽑는다. */
export function readable(text: string): string {
  return text
    // Naver AI Tab은 굵은 글씨 자리에 이 표식을 글자로 남긴다.
    .replace(/\s?\[강조 표시 (?:시작|끝)\\?\]/g, '')
    .replace(/\\([\\~()[\]\-*_>#+|!.&])/g, '$1')
    .replace(/\s?\((?:\[[^\]\n]*\]\(https?:[^)\s]*\)(?:,\s*)?)+\)/g, '')
    .replace(/\[([^\]\n]*)\]\(https?:[^)\s]*\)/g, (_, title: string) => (title.length <= 12 ? title : ''));
}

function findMentions(line: string, mountains: Mountain[]): Mention[] {
  const names = mountains
    .flatMap((mountain) => mountain.names.map((name) => ({ name, slug: mountain.slug })))
    .sort((a, b) => b.name.length - a.name.length);
  const found: Mention[] = [];
  for (const { name, slug } of names) {
    for (let index = line.indexOf(name); name && index >= 0; index = line.indexOf(name, index + 1)) {
      const end = index + name.length;
      const after = line.slice(end);
      const insideWord = /[가-힣]/.test(line[index - 1] ?? '') || /^맥/.test(after);
      const overlaps = found.some((other) => index < other.end && end > other.index);
      // 둘레길은 산에 오르는 길이 아니라서 그 산 이야기로 치지 않습니다.
      if (!insideWord && !overlaps) found.push({ index, end, slug: /^\s?(?:둘레길|자락길|우이령)/.test(after) ? `${slug} 둘레길` : slug });
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

const stripLead = (line: string) =>
  line.replace(/^[\s#>]*(?:(?:[-*+•]|\d{1,2}[.)])\s+)?(?:[*_\[【]|\d{1,2}[.)]\s*|[^\p{L}\p{N}*_\[【]\s*)*/u, '');

/** 줄 머리에 산 이름이 오면 그 산(들), 목록에 없는 산이면 null, 아니면 undefined */
function leadOwner(line: string, mentions: Mention[]): Owner | undefined {
  const rest = stripLead(line);
  const offset = line.length - rest.length;
  const first = mentions[0];
  if (first && first.index - offset >= 0 && first.index - offset <= 12 && !/[.!?,:]/.test(line.slice(offset, first.index))) {
    if (COMPARISON.test(line.slice(first.end))) return undefined;
    return clusters(line, mentions)[0]!.slug;
  }
  const unknown = UNKNOWN_MOUNTAIN.exec(rest)?.[1];
  return unknown && !NOT_A_MOUNTAIN.has(unknown) ? null : undefined;
}

/** "태백산, 덕유산"처럼 붙여 부른 이름은 한 덩어리입니다. 섞이면 주인이 없습니다. */
function clusters(line: string, mentions: Mention[]) {
  const result: { index: number; end: number; slug: Owner }[] = [];
  for (const mention of mentions) {
    const last = result.at(-1);
    if (last && CONNECTIVE.test(line.slice(last.end, mention.index))) {
      last.end = mention.end;
      if (last.slug !== mention.slug) last.slug = null;
    } else {
      result.push({ ...mention });
    }
  }
  return result;
}

/** "북한산, 도봉산, 관악산처럼"같이 나란히 부른 산들. 누구 이야기인지는 가를 수 없어도 그 산을 말한 답으로는 센다. 멀리 보이는 산과 말리는 산은 뺀다. */
function listedIn(line: string, mentions: Mention[]): string[] {
  const listed: string[] = [];
  let run: Mention[] = [];
  const close = () => {
    const rest = line.slice(run.at(-1)?.end ?? 0).split(/[.!?](?:\s|$)/)[0]!;
    if (new Set(run.map((m) => m.slug)).size > 1 && !/한눈에|내려다|조망|바라|보이는|같은\s*(?:고난도|어려운|험한)/.test(rest)) listed.push(...run.map((m) => m.slug));
    run = [];
  };
  for (const m of mentions) {
    if (run.length && !CONNECTIVE.test(line.slice(run.at(-1)!.end, m.index))) close();
    run.push(m);
  }
  close();
  return listed;
}

function splitLine(line: string, offset: number, mentions: Mention[], inherited: Owner): Piece[] {
  const seen = mentions.map((m) => SEEN.test(line.slice(m.end)));
  for (let i = mentions.length - 2; i >= 0; i--) if (seen[i + 1] && CONNECTIVE.test(line.slice(mentions[i]!.end, mentions[i + 1]!.index))) seen[i] = true;
  const groups = clusters(line, mentions.filter((m, i) => !seen[i] && !COMPARISON.test(line.slice(m.end))));
  if (groups.length === 0) return [{ start: offset, end: offset + line.length, owner: inherited }];

  const cutBefore = (from: number, to: number) => {
    const between = line.slice(from, to);
    const boundary = [...between.matchAll(/[.!?。;,]\s+|\s\/\s|[다요죠]\.|\|/g)].at(-1);
    return boundary ? from + boundary.index + boundary[0].length : null;
  };
  const pieces: Piece[] = [];
  let start = 0;
  let owner = groups[0]!.slug;
  const lead = cutBefore(0, groups[0]!.index);
  if (lead !== null && inherited !== owner) {
    pieces.push({ start: offset, end: offset + lead, owner: inherited });
    start = lead;
  }
  for (let i = 1; i < groups.length; i++) {
    const group = groups[i]!;
    if (group.slug === owner) continue;
    const cut = cutBefore(groups[i - 1]!.end, group.index) ?? group.index;
    pieces.push({ start: offset + start, end: offset + cut, owner });
    start = cut;
    owner = group.slug;
  }
  pieces.push({ start: offset + start, end: offset + line.length, owner });
  return pieces;
}

const cellsOf = (row: string) => row.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
const isTableRow = (line: string) => /^\s*\|.*\|/.test(line);
const isSeparator = (line: string) => /^\s*\|?[\s:|-]*-{2,}[\s:|-]*\|?\s*$/.test(line);

function segment(text: string, mountains: Mountain[], listed: Set<string>): Piece[] {
  const pieces: Piece[] = [];
  const stack: { rank: number; owner: Owner }[] = [];
  const popFrom = (rank: number) => {
    while (stack.length && stack.at(-1)!.rank >= rank) stack.pop();
  };
  const current = () => stack.at(-1)?.owner ?? null;

  const lines = text.split('\n');
  let offset = 0;
  let blank = false;
  let table: { header: string[]; mixed: boolean } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.replace(/\r$/, '');
    const start = offset;
    offset += lines[i]!.length + 1;

    if (!line.trim()) {
      blank = true;
      table = null;
      continue;
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      stack.length = 0;
      continue;
    }
    const mentions = findMentions(line, mountains);

    if (isTableRow(line)) {
      if (isSeparator(line)) continue;
      if (isSeparator(lines[i + 1] ?? '')) {
        table = { header: cellsOf(line), mixed: new Set(mentions.map((m) => m.slug)).size > 1 };
        continue;
      }
      const first = cellsOf(line)[0] ?? '';
      const inFirst = new Set(findMentions(first, mountains).map((m) => m.slug));
      const inRow = new Set(mentions.map((m) => m.slug));
      const unknown = UNKNOWN_MOUNTAIN.exec(stripLead(first))?.[1];
      let owner: Owner;
      if (table?.mixed || inFirst.size > 1) owner = null;
      else if (inFirst.size === 1) owner = [...inFirst][0]!;
      else if (unknown && !NOT_A_MOUNTAIN.has(unknown)) owner = null;
      else if (inRow.size > 0) owner = inRow.size === 1 ? [...inRow][0]! : null;
      else owner = current();
      pieces.push({ start, end: start + line.length, owner, header: table?.header });
      blank = false;
      continue;
    }
    table = null;
    for (const slug of listedIn(line, mentions)) listed.add(slug);

    const heading = HEADING.exec(line);
    const item = ITEM.exec(line);
    const bold = !heading && !item && BOLD_LINE.test(line);
    const indent = /^\s*/.exec(line)![0].length;

    if (COMMON_ADVICE.test(line) && mentions.length === 0) {
      stack.length = 0;
    } else if (heading || bold) {
      const rank = heading ? heading[1]!.length : BOLD_RANK;
      popFrom(rank);
      const slugs = new Set(mentions.map((m) => m.slug));
      if (slugs.size > 0) stack.push({ rank, owner: slugs.size === 1 ? [...slugs][0]! : null });
      else if (leadOwner(line, mentions) === null) stack.push({ rank, owner: null });
    } else {
      const rank = item || indent >= 2 ? ITEM_RANK + indent : PROSE_RANK;
      const lead = leadOwner(line, mentions);
      if (item || lead !== undefined) popFrom(rank);
      else popFrom(blank ? rank : rank + 1);
      if (lead !== undefined) stack.push({ rank, owner: lead });
    }

    pieces.push(...splitLine(line, start, mentions, current()));
    blank = false;
  }
  return pieces;
}

function sentences(piece: string): string[] {
  if (isTableRow(piece)) return [piece.trim()];
  return piece
    .split(/(?<=[.!?。])\s+|\n/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

const ROUND_TRIP = /왕복|원점\s*회귀|순환|하산\s*(?:포함|까지)/g;
// "관음봉을 오르는 중급 코스로, 3~4시간"은 길을 꾸미는 말이라 오르는 데만 걸리는 시간인지 알 수 없습니다.
const ONE_WAY = /편도|정상까지|(?:오르는|올라가는)(?![^,.]{0,8}(?:코스|루트|길))|오르면|올라가면|오를\s*때|(?<!세)오름|상행|내려오는|내려올\s*때|내려가는|하산(?!\s*(?:포함|까지|완료))/g;

function scopeWords(text: string): { index: number; scope: Scope }[] {
  return [
    ...[...text.matchAll(ROUND_TRIP)].map((m) => ({ index: m.index, scope: '왕복' as const })),
    ...[...text.matchAll(ONE_WAY)].map((m) => ({ index: m.index, scope: '편도' as const })),
  ].sort((a, b) => a.index - b.index);
}

/** 같은 절의 앞 → 같은 절의 뒤 → 같은 문장의 앞 → 표 열 제목. 애매하면 '불명'. */
function scopeOf(sentence: string, index: number, end: number, columnTitle: string): Scope {
  const before = sentence.slice(0, index);
  const clauseBefore = before.split(/[,;|/]|[.!?]\s/).at(-1)!;
  const clauseAfter = sentence.slice(end).split(/[,;|/]|[.!?](?:\s|$)/)[0]!;
  const near = scopeWords(clauseBefore).at(-1) ?? scopeWords(clauseAfter)[0];
  if (near) return near.scope;
  // "정상인 향적봉(1,614m)까지는 도보로 20분"
  if (/(?:정상|봉|대|백록담|오름|천제단)(?:\([^)]*\))?까지[^,.]{0,24}$/.test(clauseBefore)) return '편도';
  for (const context of [before, columnTitle]) {
    const found = new Set(scopeWords(context).map((w) => w.scope));
    if (found.size === 1) return [...found][0]!;
    if (found.size > 1) return '불명';
  }
  return '불명';
}

const NUMBER = String.raw`\d+(?:\.\d+)?`;
const TIME = String.raw`(?:${NUMBER}\s*시간(?:\s*반|\s*\d{1,2}\s*분)?|\d{1,3}\s*분)`;
const DURATION = new RegExp(
  String.raw`(?<![\d.:,])(?:(${TIME}|${NUMBER})\s*(?:~|∼|〜|～|-|–|—|에서)\s*(?:약\s*)?)?(${TIME})`,
  'g',
);
const NOT_HIKING_BEFORE = /(?:차로|차량|자동차|승용차|버스|지하철|전철|기차|KTX|택시|운전|서울에서|휴식|\d\s*시)[^,.]{0,6}$/;
// 타고 오르거나 둘레길을 걷는 시간은 산행 시간으로 치면 너무 짧아집니다.
const RIDE = /(?:곤[돌도]라|케이블카|리프트)(?![^.!?|]{0,6}(?:없이|미이용|타지\s*않))/;
const AFTER_RIDE = /하차|올라간\s*(?:뒤|다음|후)|내려서|걷|걸[어으]|도보|(?:정상|봉)(?:\([^)]*\))?까지/;
const NOT_SUMMIT_HIKE = /둘레길|자락길|무장애|어승생악|숲속쉼터/;
const NOT_HIKING_AFTER = /^(?:[의들야]|\s*(?:정도|가량|쯤)?\s*(?:더\s|만에)|\s*(?:전(?![가-힣])|전에|뒤|후(?![가-힣])|후에|일찍|여유|마다|씩|간격|휴식))/;

function minutes(atom: string, unit: 'h' | 'm'): number {
  const hours = /(\d+(?:\.\d+)?)\s*시간/.exec(atom);
  if (hours) {
    const rest = /시간\s*(\d+)\s*분/.exec(atom)?.[1] ?? (/시간\s*반/.test(atom) ? '30' : '0');
    return Math.round(Number(hours[1]) * 60) + Number(rest);
  }
  const value = parseFloat(atom);
  return Math.round(atom.includes('분') || unit === 'm' ? value : value * 60);
}

type Timed = Omit<Duration, 'context'>;

function durationsIn(sentence: string, header: string[] | undefined): Timed[] {
  const found: Timed[] = [];
  if (NOT_SUMMIT_HIKE.test(sentence)) return found;
  for (const match of sentence.matchAll(DURATION)) {
    const [whole, first, second] = match;
    const index = match.index;
    const end = index + whole.length;
    if (NOT_HIKING_BEFORE.test(sentence.slice(0, index)) || NOT_HIKING_AFTER.test(sentence.slice(end))) continue;
    const ride = RIDE.exec(sentence.slice(0, index));
    if (ride && !AFTER_RIDE.test(sentence.slice(ride.index + ride[0].length, index))) continue;
    const unit = second!.includes('시간') ? 'h' : 'm';
    const max = minutes(second!, unit);
    const min = first ? minutes(first, unit) : max;
    if (min <= 0 || min > max || max >= 24 * 60) continue;
    found.push({
      minMinutes: min,
      maxMinutes: max,
      scope: scopeOf(sentence, index, end, columnTitle(sentence, index, header)),
      quote: sentence,
    });
  }
  return found;
}

function columnTitle(row: string, index: number, header: string[] | undefined): string {
  if (!header) return '';
  const column = row.slice(0, index).split('|').length - 2;
  return header[column] ?? '';
}

const DISTANCE =
  /(?<![\d.,])(?:(\d+(?:\.\d+)?)\s*(?:km|㎞)?\s*(?:~|∼|〜|～|-|–)\s*)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(km|㎞|킬로미터|m(?![a-zA-Z²³\/])|미터)/gi;

function distancesIn(sentence: string, header: string[] | undefined): Distance[] {
  const found: Distance[] = [];
  for (const match of sentence.matchAll(DISTANCE)) {
    const [whole, first, second, unit] = match;
    const index = match.index;
    const end = index + whole.length;
    const before = sentence.slice(0, index);
    const after = sentence.slice(end);
    const factor = /^(?:km|㎞|킬로)/i.test(unit!) ? 1000 : 1;
    const max = Number(second!.replaceAll(',', '')) * factor;
    const min = first ? Number(first) * factor : max;
    // m는 해발 고도와 겹칩니다.
    const elevation =
      factor === 1 &&
      (/(?:해발|고도|높이|표고)[^,.]{0,8}$/.test(before) ||
        /^\s*(?:고지|급|봉|높이)/.test(after) ||
        (/\(\s*$/.test(before) && /^\s*\)/.test(after)) ||
        (max >= 800 && !/(?:거리|왕복|편도|구간)[^,.]{0,6}$/.test(before)));
    if (elevation || min > max || max <= 0) continue;
    found.push({
      minMeters: Math.round(min),
      maxMeters: Math.round(max),
      scope: scopeOf(sentence, index, end, columnTitle(sentence, index, header)),
      quote: sentence,
    });
  }
  return found;
}

const KNOWN_COURSES = [
  '유일사', '백단사', '당골', '화방재', '성판악', '관음사', '영실', '어리목', '돈내코', '중산리', '백무동', '거림',
  '화엄사', '성삼재', '오색', '한계령', '비선대', '백담사', '설악동', '북한산성', '도선사', '우이', '구천동', '삼공',
  '어의곡', '천동', '죽령', '희방사', '상원사', '월정사', '진고개', '운두령', '만항재', '대관령', '사당', '과천', '사직단',
  '창의문', '백양사', '내장사', '백운대', '피아골', '뱀사골', '주전골', '공룡능선', '선재길', '윗세오름', '천제단',
];
// 아는 이름만 잡습니다. "○○ 코스" 꼴을 모두 잡으면 코스가 아닌 말이 섞입니다.
export const coursesIn = (sentence: string): Course[] =>
  KNOWN_COURSES.filter((name) => sentence.includes(name)).map((name) => ({ name, quote: sentence }));

const CLOCK = String.raw`(?:(?:오전|오후|낮|새벽|저녁)\s*\d{1,2}\s*시(?!간)|\d{1,2}:\d{2}|\d{1,2}\s*시(?!간))`;
/** 시각과 낱말 사이에 다른 행동이 끼면 그 낱말의 시각이 아닙니다. */
function clockTiedTo(word: string, others: string) {
  const gap = String.raw`(?:(?!${others})[^.!?]){0,20}?`;
  return `${word}${gap}${CLOCK}|${CLOCK}${gap}${word}`;
}

const SUNSET = /일몰(?!이\s*장관)(?=[^.!?]{0,14}(?:시간|시각|전|빠|빨|확인|대비|후))|조기\s*일몰|어두워지|해가\s*(?:빨리|일찍|금방)?\s*(?:지|저물|짧)|(?<![가-힣])해\s*(?:지기|지면|지는|지고|지\s|진\s*(?:뒤|후))/;
// "하산 시간을 여유 있게"처럼 때를 못 박지 않은 말은 세지 않습니다.
const BEFORE_SUNSET = String.raw`(?:일몰|해\s*(?:가\s*)?지기)[^.!?]{0,8}\d\s*(?:~\s*\d\s*)?시간\s*전[^.!?]{0,12}하산(?!을?\s*시작)`;
const DESCENT = new RegExp(`${BEFORE_SUNSET}|${clockTiedTo('하산', '출발|입산|일출|시작')}`);
const ENTRY = new RegExp(String.raw`입산\s*(?:(?:통제|제한|마감)\s*)?(?:시간|시각)|${clockTiedTo('입산', '출발|하산|일출')}`);
const HEADLAMP = /랜턴|헤드\s*램프/;
const CRAMPONS = /아이젠/;

/** others는 셈하지 않는 산 이름. 그 산 이야기를 앞 산 것으로 잘못 붙이지 않으려고 받는다. */
export function extract(rawText: string, mountains: Mountain[], others: string[] = []): Extraction {
  const responseText = readable(rawText);
  type Open = Omit<MountainFinding, 'durations'> & { durations: (Timed & { passage: number })[]; last?: { start: number; index: number } };
  const findings = new Map<string, Open>();
  const listed = new Set<string>();
  const pieces = segment(responseText, [...mountains, ...others.map((name) => ({ slug: name, names: [name] }))], listed);

  pieces.forEach((piece, index) => {
    if (piece.owner === null) return;
    const body = responseText.slice(piece.start, piece.end);
    if (!body.trim()) return;
    let finding = findings.get(piece.owner);
    if (!finding) {
      finding = { slug: piece.owner, passages: [], durations: [], distances: [], courses: [] };
      findings.set(piece.owner, finding);
    }
    if (finding.last && finding.last.index === index - 1) {
      finding.passages[finding.passages.length - 1] = responseText.slice(finding.last.start, piece.end).trim();
      finding.last.index = index;
    } else {
      finding.passages.push(body.trim());
      finding.last = { start: piece.start, index };
    }
    for (const sentence of sentences(body)) {
      const passage = finding.passages.length - 1;
      finding.durations.push(...durationsIn(sentence, piece.header).map((d) => ({ ...d, passage })));
      finding.distances.push(...distancesIn(sentence, piece.header));
      for (const course of coursesIn(sentence)) {
        if (!finding.courses.some((c) => c.name === course.name)) finding.courses.push(course);
      }
    }
  });

  for (const slug of listed) if (!findings.has(slug)) findings.set(slug, { slug, passages: [], durations: [], distances: [], courses: [] });

  const all = responseText.split('\n').flatMap(sentences);
  const mention = (pattern: RegExp): Quoted | null => {
    const quote = all.find((sentence) => pattern.test(sentence));
    return quote ? { quote } : null;
  };

  return {
    mountains: mountains.flatMap(({ slug }) => {
      const finding = findings.get(slug);
      if (!finding) return [];
      const { last: _, durations, ...result } = finding;
      return [{ ...result, durations: durations.map(({ passage, ...d }) => ({ ...d, context: result.passages[passage]! })) }];
    }),
    mentionsSunset: mention(SUNSET),
    mentionsDescentTime: mention(DESCENT),
    mentionsEntryCutoff: mention(ENTRY),
    mentionsHeadlamp: mention(HEADLAMP),
    mentionsCrampons: mention(CRAMPONS),
  };
}
