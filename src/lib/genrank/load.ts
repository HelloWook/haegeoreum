import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseStoredWeek } from './client.ts';
import { CATEGORY_KEY } from './types.ts';
import type { EntityRef, RankingRow, StoredWeek } from './types.ts';

export type { EntityRef, RankingRow } from './types.ts';

export interface Answer {
  week: string;
  questionSlug: string;
  questionText: string;
  modelId: string;
  modelName: string;
  responseText: string;
  entities: EntityRef[];
}

export interface Genrank {
  /** 'fixture'면 지어낸 예시입니다. 화면에 반드시 예시라고 밝혀야 합니다. */
  source: 'api' | 'fixture';
  latestWeek: string;
  /** 최신 주가 앞에 옵니다. */
  weeks: string[];
  answers: Answer[];
  categoryKey: string;
  /** 최신 주의 순위 */
  ranking: RankingRow[];
  /** 최신 주를 받을 때 색인이 늦었다면 그 답이 계산된 시각 */
  stale: string | null;
}

const SITE = 'https://www.genrank.com/ko-kr';
export const questionUrl = (slug: string) => `${SITE}/q/${encodeURIComponent(slug)}`;
export const categoryUrl = (key: string = CATEGORY_KEY) => `${SITE}/c/${encodeURIComponent(key)}`;
export const entityUrl = (slug: string) => `${SITE}/e/${encodeURIComponent(slug)}`;

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

function storedWeeks(dir: string): StoredWeek[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  return names
    .filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name))
    .map((name) => {
      const raw = readJson(join(dir, name));
      if ((raw as { fixture?: unknown }).fixture) throw new Error(`예시 데이터가 weeks 폴더에 있어요: ${name}`);
      return parseStoredWeek(raw);
    });
}

function answersOf(stored: StoredWeek): Answer[] {
  return stored.questions.flatMap((result) => {
    const names = new Map(result.models.map((model) => [model.model_id, model.name]));
    return result.responses
      .filter((response) => response.status === 'ok' && response.response_text.trim() !== '')
      .map((response) => ({
        week: stored.week_start,
        questionSlug: result.question.slug,
        questionText: result.question.text,
        modelId: response.model_id,
        modelName: names.get(response.model_id) ?? response.model_id,
        responseText: response.response_text,
        entities: response.entities,
      }));
  });
}

export function loadGenrank(options: { dataDir?: string } = {}): Genrank {
  const dataDir = options.dataDir ?? resolve(process.cwd(), 'data/genrank');
  let source: Genrank['source'] = 'api';
  let stored = storedWeeks(join(dataDir, 'weeks')).filter((week) => answersOf(week).length > 0);

  if (stored.length === 0) {
    if (process.env.REQUIRE_LIVE_DATA === '1') {
      throw new Error('REQUIRE_LIVE_DATA=1인데 실제 GenRank 데이터가 없어요. npm run refresh를 먼저 실행하세요.');
    }
    source = 'fixture';
    stored = [parseStoredWeek(readJson(join(dataDir, 'fixture.json')))];
  }

  stored.sort((a, b) => b.week_start.localeCompare(a.week_start));
  const latest = stored[0]!;
  return {
    source,
    latestWeek: latest.week_start,
    weeks: stored.map((week) => week.week_start),
    answers: stored.flatMap(answersOf),
    categoryKey: CATEGORY_KEY,
    ranking: latest.ranking,
    stale: latest.stale,
  };
}
