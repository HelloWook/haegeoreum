/// <reference types="node" />
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LANGUAGE } from './types.ts';
import type {
  EntityRef,
  QuestionResult,
  Ranking,
  RankingRow,
  Run,
  StoredWeek,
} from './types.ts';

const BASE_URL = 'https://www.genrank.com/api/v2';
const MAX_RETRIES = 3;
const MAX_WAIT_SECONDS = 90;

export class GenrankError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'GenrankError';
    this.code = code;
  }
}

export interface ClientOptions {
  apiKey: string | undefined;
  cacheDir?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<unknown>;
}

export interface Fetched<T> {
  data: T;
  stale: string | null;
}

export type Client = ReturnType<typeof createClient>;

export function createClient(options: ClientOptions) {
  if (typeof window !== 'undefined') throw new Error('GenRank 클라이언트는 서버에서만 씁니다.');
  const apiKey = options.apiKey?.trim();
  if (!apiKey) {
    throw new GenrankError('NO_API_KEY', 'GENRANK_API_KEY가 없어요. 환경 변수에 키를 넣고 다시 실행하세요.');
  }
  const doFetch = options.fetch ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise((done) => setTimeout(done, ms)));
  const cacheDir = options.cacheDir ?? '.cache/genrank';
  const timeoutMs = options.timeoutMs ?? 20_000;
  const redact = (text: string) => text.split(apiKey).join('***');

  async function readCache(file: string): Promise<{ etag: string; body: unknown } | null> {
    try {
      const cached: unknown = JSON.parse(await readFile(file, 'utf8'));
      const entry = record(cached, 'cache');
      return { etag: text(entry.etag, 'etag'), body: entry.body };
    } catch {
      return null;
    }
  }

  async function get<T>(path: string, params: Record<string, string>, parse: (body: unknown) => T): Promise<Fetched<T>> {
    const url = `${BASE_URL}${path}?${new URLSearchParams({ language: LANGUAGE, ...params })}`;
    const cacheFile = join(cacheDir, `${createHash('sha256').update(url).digest('hex')}.json`);
    const cached = await readCache(cacheFile);

    for (let attempt = 0; ; attempt++) {
      let response: Response;
      let raw: string;
      try {
        response = await doFetch(url, {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            ...(cached && { 'If-None-Match': cached.etag }),
          },
          signal: AbortSignal.timeout(timeoutMs),
        });
        raw = response.status === 304 ? '' : await response.text();
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new GenrankError('NETWORK', redact(`GenRank에 연결하지 못했어요 (${path}): ${reason}`));
      }
      const stale = response.headers.get('X-GenRank-Stale');

      if (response.status === 304 && cached) return { data: parse(cached.body), stale };

      if (response.ok) {
        const body = json(raw);
        const data = parse(body);
        const etag = response.headers.get('ETag');
        if (etag) {
          await mkdir(cacheDir, { recursive: true });
          const temp = `${cacheFile}.${process.pid}.tmp`;
          await writeFile(temp, JSON.stringify({ etag, body }));
          await rename(temp, cacheFile);
        }
        return { data, stale };
      }

      const failure = errorBody(raw);
      const code = failure.code ?? `HTTP_${response.status}`;
      const retryAfter = Number(response.headers.get('Retry-After') ?? failure.retryAfter ?? NaN);

      if (code === 'QUOTA_EXCEEDED') {
        const when = Number.isFinite(retryAfter) ? ` 약 ${Math.ceil(retryAfter / 3600)}시간 뒤에 한도가 풀려요.` : '';
        throw new GenrankError(
          code,
          `GenRank 하루 또는 한 달 호출 한도를 다 썼어요.${when} 지금까지 저장한 주는 그대로 두고 다음 실행에서 이어 받습니다.`,
        );
      }
      if ((code === 'RATE_LIMITED' || response.status === 503) && attempt < MAX_RETRIES) {
        const wait = Number.isFinite(retryAfter) ? Math.max(retryAfter, 1) : 30;
        if (wait <= MAX_WAIT_SECONDS) {
          await sleep(wait * 1000);
          continue;
        }
      }
      throw new GenrankError(code, redact(`GenRank 요청 실패 (${response.status} ${code}, ${path}): ${failure.message}`));
    }
  }

  return {
    runs: (weeks: number) => get('/runs', { weeks: String(weeks) }, parseRuns),
    ranking: (key: string, week: string) =>
      get(`/categories/${encodeURIComponent(key)}/rankings`, { week, limit: '100' }, parseRanking),
    questionResults: (slug: string, week: string) =>
      get(`/questions/${encodeURIComponent(slug)}/results`, { week }, parseQuestionResult),
  };
}

function errorBody(raw: string): { code?: string; message: string; retryAfter?: number } {
  try {
    const body = record(JSON.parse(raw), 'error');
    return {
      code: typeof body.code === 'string' ? body.code : undefined,
      message: typeof body.error === 'string' ? body.error : '',
      retryAfter: typeof body.retry_after_seconds === 'number' ? body.retry_after_seconds : undefined,
    };
  } catch {
    return { message: raw.slice(0, 200) };
  }
}

function invalid(what: string): never {
  throw new GenrankError('BAD_RESPONSE', `GenRank 응답 형식이 예상과 달라요: ${what}`);
}

function json(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return invalid('JSON이 아님');
  }
}

function record(value: unknown, what: string): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : invalid(what);
}
const list = (value: unknown, what: string): unknown[] => (Array.isArray(value) ? value : invalid(what));
const text = (value: unknown, what: string): string => (typeof value === 'string' ? value : invalid(what));
const num = (value: unknown, what: string): number => (typeof value === 'number' ? value : invalid(what));

export const WEEK_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
function week(value: unknown): string {
  const result = text(value, 'week_start');
  return WEEK_PATTERN.test(result) ? result : invalid('week_start');
}

export function parseRuns(body: unknown): Run[] {
  return list(record(body, 'runs').runs, 'runs').map((item) => {
    const run = record(item, 'run');
    return { week_start: week(run.week_start), scope: text(run.scope, 'scope'), status: text(run.status, 'status') };
  });
}

function parseRankingRow(item: unknown): RankingRow {
  const row = record(item, 'ranking');
  return {
    id: text(row.id, 'id'),
    slug: text(row.slug, 'slug'),
    name: text(row.name, 'name'),
    rank: num(row.rank, 'rank'),
    score: num(row.score, 'score'),
    previous_rank: typeof row.previous_rank === 'number' ? row.previous_rank : null,
  };
}

export function parseRanking(body: unknown): Ranking {
  const ranking = record(body, 'rankings');
  return {
    week_start: week(ranking.week_start),
    rankings: list(ranking.rankings, 'rankings').map(parseRankingRow),
  };
}

function parseEntity(item: unknown): EntityRef {
  const entity = record(item, 'entity');
  return {
    id: text(entity.id, 'entity.id'),
    slug: text(entity.slug, 'entity.slug'),
    name: text(entity.name, 'entity.name'),
    rank: typeof entity.rank === 'number' ? entity.rank : null,
  };
}

export function parseQuestionResult(body: unknown): QuestionResult {
  const result = record(body, 'results');
  const question = record(result.question, 'question');
  return {
    question: { slug: text(question.slug, 'question.slug'), text: text(question.text, 'question.text') },
    week_start: week(result.week_start),
    models: list(result.models, 'models').map((item) => {
      const model = record(item, 'model');
      return { model_id: text(model.model_id, 'model_id'), name: text(model.name, 'model.name') };
    }),
    responses: list(result.responses, 'responses').map((item) => {
      const response = record(item, 'response');
      const status = response.status;
      if (status !== 'ok' && status !== 'empty' && status !== 'failed') invalid('status');
      return {
        model_id: text(response.model_id, 'model_id'),
        status,
        response_text: status === 'ok' ? text(response.response_text, 'response_text') : '',
        entities: list(response.entities ?? [], 'entities').map(parseEntity),
      };
    }),
  };
}

export function parseStoredWeek(body: unknown): StoredWeek {
  const stored = record(body, 'week file');
  return {
    week_start: week(stored.week_start),
    fetched_at: text(stored.fetched_at, 'fetched_at'),
    stale: typeof stored.stale === 'string' ? stored.stale : null,
    ranking: list(stored.ranking, 'ranking').map(parseRankingRow),
    questions: list(stored.questions, 'questions').map(parseQuestionResult),
  };
}
