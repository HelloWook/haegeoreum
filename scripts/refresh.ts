import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createClient, GenrankError, parseStoredWeek } from '../src/lib/genrank/client.ts';
import type { Client } from '../src/lib/genrank/client.ts';
import { CATEGORY_KEY, QUESTION_SLUGS } from '../src/lib/genrank/types.ts';
import type { StoredWeek } from '../src/lib/genrank/types.ts';

const BACKFILL_WEEKS = 8;

export interface Status {
  lastAttempt: string;
  ok: boolean;
  message: string;
}

export interface RefreshOptions {
  dataDir: string;
  /** 키가 없으면 여기서 던지는 오류도 status.json에 남깁니다. */
  client: () => Client;
  now?: () => Date;
}

async function writeAtomic(file: string, value: unknown) {
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`);
  await rename(temp, file);
}

/** 최신 주는 질문이 다 차지 않았으면 덜 받은 것으로 보고 다시 받는다. */
async function isStored(file: string, latest: boolean) {
  try {
    const { questions } = parseStoredWeek(JSON.parse(await readFile(file, 'utf8')));
    return !latest || questions.length === QUESTION_SLUGS.length;
  } catch {
    return false;
  }
}

async function unlessNotMeasured<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof GenrankError && error.code === 'WEEK_NOT_MEASURED') return null;
    throw error;
  }
}

async function fetchWeek(client: Client, week: string, now: Date): Promise<StoredWeek> {
  const stale: string[] = [];
  const take = <T>(fetched: { data: T; stale: string | null }) => {
    if (fetched.stale) stale.push(fetched.stale);
    return fetched.data;
  };
  const checkWeek = (got: string) => {
    if (got !== week) throw new GenrankError('BAD_RESPONSE', `${week} 주를 요청했는데 ${got} 주가 왔어요.`);
  };

  const ranking = await unlessNotMeasured(client.ranking(CATEGORY_KEY, week));
  const rows = ranking ? take(ranking) : null;
  if (rows) checkWeek(rows.week_start);

  const questions: StoredWeek['questions'] = [];
  for (const slug of QUESTION_SLUGS) {
    const fetched = await unlessNotMeasured(client.questionResults(slug, week));
    if (!fetched) continue;
    const result = take(fetched);
    checkWeek(result.week_start);
    questions.push(result);
  }

  return {
    week_start: week,
    fetched_at: now.toISOString(),
    stale: stale.sort()[0] ?? null,
    ranking: rows?.rankings ?? [],
    questions,
  };
}

export async function refresh(options: RefreshOptions): Promise<Status> {
  const now = options.now ?? (() => new Date());
  const weeksDir = join(options.dataDir, 'weeks');
  const written: string[] = [];
  let ok = true;
  let message: string;

  try {
    for (const name of await readdir(weeksDir).catch(() => [])) {
      if (name.endsWith('.tmp')) await rm(join(weeksDir, name), { force: true });
    }
    const client = options.client();
    // 진행 중인 주가 섞여도 완료 주 9개가 남도록 하나 더 요청합니다.
    const runs = await client.runs(BACKFILL_WEEKS + 2);
    const completed = [
      ...new Set(
        runs.data.filter((run) => run.scope === 'national' && run.status === 'completed').map((run) => run.week_start),
      ),
    ]
      .sort()
      .reverse()
      .slice(0, BACKFILL_WEEKS + 1);
    if (completed.length === 0) throw new GenrankError('NO_RUN', '완료된 측정 주가 없어요.');

    const missing: string[] = [];
    for (const week of completed) {
      if (!(await isStored(join(weeksDir, `${week}.json`), week === completed[0]))) missing.push(week);
    }

    for (const week of missing) {
      const stored = await fetchWeek(client, week, now());
      // 최신 주가 비어 있으면 다음 실행에서 다시 받고, 지난 주는 빈 파일로 남겨 다시 묻지 않습니다.
      if (week === completed[0] && stored.questions.length === 0) continue;
      await writeAtomic(join(weeksDir, `${week}.json`), stored);
      written.push(week);
    }

    message = written.length ? `${written.length}개 주를 저장했어요: ${written.join(', ')}` : '새 측정 주가 없어요';
    if (runs.stale) message += ` (측정 상태는 ${runs.stale}에 계산된 값이에요)`;
  } catch (error) {
    ok = false;
    message = error instanceof Error ? error.message : String(error);
    if (written.length) message += ` (이번에 저장한 주: ${written.join(', ')})`;
  }

  const status: Status = { lastAttempt: now().toISOString(), ok, message };
  await writeAtomic(join(options.dataDir, 'status.json'), status);
  return status;
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '..');
  try {
    process.loadEnvFile(join(root, '.env'));
  } catch {
    // .env는 없어도 됩니다.
  }
  const status = await refresh({
    dataDir: join(root, 'data/genrank'),
    client: () => createClient({ apiKey: process.env.GENRANK_API_KEY, cacheDir: join(root, '.cache/genrank') }),
  });
  console.log(status.message);
  if (!status.ok) process.exitCode = 1;
}
