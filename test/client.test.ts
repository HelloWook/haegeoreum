import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '../src/lib/genrank/client.ts';

const KEY = 'grk_secret_for_test';
const RUNS = { runs: [{ week_start: '2026-12-20', scope: 'national', status: 'completed' }] };
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(status === 304 ? null : JSON.stringify(body), { status, headers });

let cacheDir: string;
beforeEach(async () => {
  cacheDir = await mkdtemp(join(tmpdir(), 'genrank-cache-'));
});
afterEach(() => rm(cacheDir, { recursive: true, force: true }));

function setup(...replies: (Response | Error)[]) {
  const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) => {
    const next = replies.shift()!;
    if (next instanceof Error) throw next;
    return next;
  });
  const sleep = vi.fn(async (_ms: number) => {});
  return { fetch, sleep, client: createClient({ apiKey: KEY, cacheDir, fetch: fetch as typeof globalThis.fetch, sleep }) };
}

describe('createClient', () => {
  it('키가 없으면 만들지 않는다', () => {
    expect(() => createClient({ apiKey: '' })).toThrow('GENRANK_API_KEY');
  });

  it('Bearer 키와 language=ko를 보낸다', async () => {
    const { client, fetch } = setup(reply(RUNS));
    expect((await client.runs(10)).data[0]!.week_start).toBe('2026-12-20');
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe('https://www.genrank.com/api/v2/runs?language=ko&weeks=10');
    expect(init!.headers).toEqual({ Authorization: `Bearer ${KEY}` });
    expect(init!.signal).toBeInstanceOf(AbortSignal);
  });

  it('ETag를 저장해 304면 저장한 답을 쓰고, 키는 저장하지 않는다', async () => {
    const { client, fetch } = setup(reply(RUNS, 200, { ETag: '"a"' }), reply(null, 304));
    const first = await client.runs(10);
    const second = await client.runs(10);
    expect(second.data).toEqual(first.data);
    expect(fetch.mock.calls[1]![1]!.headers).toMatchObject({ 'If-None-Match': '"a"' });
    const { readdir, readFile } = await import('node:fs/promises');
    for (const name of await readdir(cacheDir)) {
      expect(await readFile(join(cacheDir, name), 'utf8')).not.toContain(KEY);
    }
  });

  it('X-GenRank-Stale을 알려 준다', async () => {
    const { client } = setup(reply(RUNS, 200, { 'X-GenRank-Stale': '2026-12-20T00:00:00Z' }));
    expect((await client.runs(10)).stale).toBe('2026-12-20T00:00:00Z');
  });

  it.each([
    [429, 'RATE_LIMITED'],
    [503, 'UNAVAILABLE'],
  ])('%i %s는 Retry-After만큼 기다려 다시 보낸다', async (status, code) => {
    const { client, sleep } = setup(reply({ error: 'x', code }, status, { 'Retry-After': '23' }), reply(RUNS));
    await client.runs(10);
    expect(sleep.mock.calls).toEqual([[23000]]);
  });

  it('계속 막히면 세 번만 다시 보내고 멈춘다', async () => {
    const limited = () => reply({ error: 'x', code: 'RATE_LIMITED' }, 429, { 'Retry-After': '1' });
    const { client, fetch } = setup(limited(), limited(), limited(), limited());
    await expect(client.runs(10)).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('너무 긴 Retry-After는 기다리지 않는다', async () => {
    const { client, sleep } = setup(reply({ error: 'x', code: 'UNAVAILABLE' }, 503, { 'Retry-After': '3600' }));
    await expect(client.runs(10)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(sleep).not.toHaveBeenCalled();
  });

  it('QUOTA_EXCEEDED는 바로 멈추고 한국어로 알린다', async () => {
    const { client, fetch } = setup(reply({ error: 'x', code: 'QUOTA_EXCEEDED' }, 429, { 'Retry-After': '7200' }));
    await expect(client.runs(10)).rejects.toThrow(/한도를 다 썼어요.*약 2시간/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('오류 메시지에 키가 남지 않는다', async () => {
    const { client } = setup(reply({ error: `bad key ${KEY}`, code: 'UNAUTHORIZED' }, 401), new Error(`boom ${KEY}`));
    for (let i = 0; i < 2; i++) {
      const error: Error = await client.runs(10).then(() => expect.fail(), (e) => e);
      expect(error.message).not.toContain(KEY);
      expect(error.message).toContain('***');
    }
  });

  it('모양이 다른 응답은 BAD_RESPONSE', async () => {
    const { client } = setup(reply({ runs: [{ week_start: '../../x', scope: 'national', status: 'completed' }] }));
    await expect(client.runs(10)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
  });
});
