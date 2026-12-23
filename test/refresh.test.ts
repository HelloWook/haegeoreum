import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refresh } from '../scripts/refresh.ts';
import { createClient } from '../src/lib/genrank/client.ts';
import { loadGenrank } from '../src/lib/genrank/load.ts';

// 2026-12-20부터 거슬러 올라가는 일요일 12개
const WEEKS = Array.from({ length: 12 }, (_, i) =>
  new Date(Date.UTC(2026, 11, 20 - 7 * i)).toISOString().slice(0, 10),
);

function api(options: { weeks?: string[]; quotaAfter?: number; unmeasured?: string[]; missing?: { week: string; slug: string } } = {}) {
  const calls: string[] = [];
  const fetch = vi.fn(async (input: unknown) => {
    const url = new URL(String(input));
    calls.push(url.pathname);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (calls.length > (options.quotaAfter ?? Infinity)) return json({ error: 'q', code: 'QUOTA_EXCEEDED' }, 429);
    if (url.pathname.endsWith('/runs')) {
      const completed = (options.weeks ?? WEEKS).map((week_start) => ({ week_start, scope: 'national', status: 'completed' }));
      return json({ runs: [{ week_start: '2026-12-27', scope: 'national', status: 'running' }, ...completed] });
    }
    const week = url.searchParams.get('week')!;
    if (options.unmeasured?.includes(week)) return json({ error: 'n', code: 'WEEK_NOT_MEASURED' }, 404);
    if (url.pathname.endsWith('/rankings')) {
      return json({ week_start: week, rankings: [{ id: '1', slug: '태백산', name: '태백산', rank: 1, score: 2, previous_rank: null }] });
    }
    const slug = url.pathname.split('/').at(-2)!;
    if (options.missing?.week === week && options.missing.slug === slug) return json({ error: 'n', code: 'WEEK_NOT_MEASURED' }, 404);
    return json({
      question: { slug, text: `${slug} 질문` },
      week_start: week,
      models: [{ model_id: 'm', name: '모델' }],
      responses: [{ model_id: 'm', status: 'ok', response_text: '태백산 4시간', entities: [] }],
    });
  });
  return { calls, fetch: fetch as unknown as typeof globalThis.fetch };
}

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'genrank-refresh-'));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

const run = (stub: ReturnType<typeof api>) =>
  refresh({
    dataDir: root,
    client: () => createClient({ apiKey: 'grk_test', cacheDir: join(root, 'cache'), fetch: stub.fetch }),
    now: () => new Date('2026-12-21T00:00:00Z'),
  });
const weekFiles = async () => (await readdir(join(root, 'weeks'))).sort().reverse();
const status = async () => JSON.parse(await readFile(join(root, 'status.json'), 'utf8'));

describe('refresh', () => {
  it('처음에는 최신 완료 주와 이전 8주를 받고, 다시 돌리면 /runs만 읽는다', async () => {
    expect((await run(api())).ok).toBe(true);
    expect(await weekFiles()).toEqual(WEEKS.slice(0, 9).map((week) => `${week}.json`));

    const again = api();
    expect(await run(again)).toMatchObject({ ok: true, message: '새 측정 주가 없어요' });
    expect(again.calls).toEqual(['/api/v2/runs']);
  });

  it('새 주가 하나면 10번 안에 끝난다', async () => {
    await run(api({ weeks: WEEKS.slice(1) }));
    const weekly = api();
    await run(weekly);
    expect(weekly.calls).toHaveLength(7);
    expect((await weekFiles())[0]).toBe(`${WEEKS[0]}.json`);
  });

  it('한도에 걸리면 저장한 주를 남기고, 다음 실행에서 이어 받는다', async () => {
    const stopped = await run(api({ quotaAfter: 15 }));
    expect(stopped.ok).toBe(false);
    expect(await status()).toEqual({ lastAttempt: '2026-12-21T00:00:00.000Z', ok: false, message: stopped.message });
    expect(stopped.message).toContain('한도');
    expect(await weekFiles()).toEqual(WEEKS.slice(0, 2).map((week) => `${week}.json`));

    const resumed = api();
    expect((await run(resumed)).ok).toBe(true);
    expect(await weekFiles()).toHaveLength(9);
    expect(resumed.calls).toHaveLength(1 + 7 * 6);
  });

  it('측정 없는 지난 주는 다시 묻지 않고, 화면에도 내지 않는다', async () => {
    await run(api({ unmeasured: [WEEKS[3]!] }));
    const again = api({ unmeasured: [WEEKS[3]!] });
    await run(again);
    expect(again.calls).toHaveLength(1);
    expect(loadGenrank({ dataDir: root }).weeks).not.toContain(WEEKS[3]);
  });

  it('최신 주에 덜 나온 질문이 있으면 다음 실행에서 다시 받는다', async () => {
    const week = WEEKS[0]!;
    await run(api({ missing: { week, slug: 'mountains-hiking-ko' } }));
    const read = async () => JSON.parse(await readFile(join(root, 'weeks', `${week}.json`), 'utf8')).questions.length;
    expect(await read()).toBe(4);
    await run(api());
    expect(await read()).toBe(5);
  });

  it('키가 없으면 status.json에만 남긴다', async () => {
    const result = await refresh({ dataDir: root, client: () => createClient({ apiKey: undefined }) });
    expect(result.ok).toBe(false);
    expect((await status()).message).toContain('GENRANK_API_KEY');
    expect(await readdir(root)).toEqual(['status.json']);
  });
});

describe('loadGenrank', () => {
  const fixtureOnly = async () => {
    await mkdir(root, { recursive: true });
    await writeFile(join(root, 'fixture.json'), await readFile(resolve('data/genrank/fixture.json')));
  };

  it('실제 주가 없으면 예시라고 밝히고, 모델 이름은 모두 "예시 AI"다', async () => {
    await fixtureOnly();
    const data = loadGenrank({ dataDir: root });
    expect(data.source).toBe('fixture');
    expect(data.answers).toHaveLength(30);
    expect(data.answers.every((a) => /^예시 AI [1-6]$/.test(a.modelName))).toBe(true);
  });

  it('REQUIRE_LIVE_DATA=1이면 예시만 있을 때 던진다', async () => {
    await fixtureOnly();
    vi.stubEnv('REQUIRE_LIVE_DATA', '1');
    expect(() => loadGenrank({ dataDir: root })).toThrow('REQUIRE_LIVE_DATA');
  });

  it('실제 주가 있으면 예시를 섞지 않는다', async () => {
    await fixtureOnly();
    await run(api());
    vi.stubEnv('REQUIRE_LIVE_DATA', '1');
    const data = loadGenrank({ dataDir: root });
    expect(data).toMatchObject({ source: 'api', latestWeek: WEEKS[0] });
    expect(data.answers).toHaveLength(9 * 5);
    expect(data.ranking[0]!.name).toBe('태백산');
  });
});
