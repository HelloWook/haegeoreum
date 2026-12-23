export const CATEGORY_KEY = 'places-travel-mountains';
export const LANGUAGE = 'ko';
export const QUESTION_SLUGS = [
  'mountains-hiking-ko',
  'mountain-trails-beginners-ko',
  'travel-mountains-best-general', // 단풍
  'travel-mountains-best-general-2', // 겨울 눈꽃
  'hiking-destinations-breathtaking-ko',
] as const;

// 필드 이름은 API 그대로 둡니다. 저장 파일도 같은 파서로 다시 읽습니다.
export interface Run {
  week_start: string;
  scope: string;
  status: string;
}

export interface EntityRef {
  id: string;
  slug: string;
  name: string;
  rank: number | null;
}

export interface RankingRow {
  id: string;
  slug: string;
  name: string;
  rank: number;
  score: number;
  previous_rank: number | null;
}

export interface Model {
  model_id: string;
  name: string;
}

export interface ModelResponse {
  model_id: string;
  status: 'ok' | 'empty' | 'failed';
  response_text: string;
  entities: EntityRef[];
}

export interface QuestionResult {
  question: { slug: string; text: string };
  week_start: string;
  models: Model[];
  responses: ModelResponse[];
}

export interface Ranking {
  week_start: string;
  rankings: RankingRow[];
}

export interface StoredWeek {
  week_start: string;
  fetched_at: string;
  /** X-GenRank-Stale: 색인이 늦어 이전에 계산한 답을 받은 경우 그 시각 */
  stale: string | null;
  ranking: RankingRow[];
  questions: QuestionResult[];
}
