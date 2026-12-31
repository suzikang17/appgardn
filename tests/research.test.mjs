import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fetchOnce, keyFor } from '../scripts/research/cache.mjs';
test('preserve response bytes and reuse reordered requests, even after an interrupted run', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'ag-research-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const raw = '{"cost":0.02, "tasks":[{"id":"sample","status_code":20000,"result":[1]}]}\n';
  const query = { location_code: 2840, keywords: ['a', 'b'] };
  let requests = 0;
  const purchase = () => {
    requests++;
    return new Response(raw);
  };
  await fetchOnce('volume', query, purchase, dir);
  assert.equal(await readFile(path.join(dir, keyFor('volume', query), 'response.json'), 'utf8'), raw);
  assert.ok(
    (await fetchOnce('volume', { keywords: ['b', 'a'], location_code: 2840 }, purchase, dir)).cached,
  );
  await assert.rejects(
    fetchOnce(
      'serp',
      query,
      () => {
        throw Error('timeout');
      },
      dir,
    ),
  );
  await assert.rejects(fetchOnce('serp', query, purchase, dir), /interrupted/);
  assert.equal(requests, 1);
});

import { prepare, collect } from '../scripts/research/lab.mjs';
import { savePrior } from '../scripts/research/cache.mjs';
import { initial } from '../studio/demand-model.mjs';
test('research preview, partial reuse, confirmed batch and offline repeat', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'ag-lab-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const p = initial({});
  let sent = 0;
  const auth = async () => async (endpoint, task) => {
    sent++;
    assert.deepEqual(task.keywords, ['standing desk', 'small desk']);
    return new Response(
      JSON.stringify({
        cost: 0.09,
        tasks: [
          {
            status_code: 20000,
            result: task.keywords.map((keyword) => ({ keyword, search_volume: 400 })),
          },
        ],
      }),
    );
  };
  const req = { mode: 'volume', input: 'Standing desk\nstanding desk\nsmall desk' };
  const { quote } = await collect(p, req, dir, auth);
  assert.equal(sent, 0);
  assert.equal(quote.estimate, 0.09);
  await assert.rejects(
    collect(p, { ...req, input: 'different', token: quote.token }, dir, auth),
    /changed/,
  );
  const result = await collect(p, { ...req, token: quote.token }, dir, auth);
  assert.equal(sent, 1);
  assert.equal(result.plan.keywords.length, 2);
  const sub = { mode: 'volume', input: 'standing desk' };
  const cached = await collect(p, sub, dir);
  assert.equal(cached.quote.estimate, 0);
  const offline = await collect(p, { ...sub, token: cached.quote.token }, dir, () => {
    throw Error('No authentication needed');
  });
  assert.deepEqual(offline.plan.keywords, [['standing desk', 400]]);
  const partial = await collect(p, { mode: 'volume', input: 'standing desk\nother desk' }, dir);
  assert.deepEqual(partial.quote.requests[0].task.keywords, ['other desk']);
  const domains = prepare('domains', 'example.org\nexample.com', []);
  for (const { endpoint, task } of domains.quote.requests)
    await savePrior(
      {
        endpoint,
        task,
        at: '2026-12-30',
        result: [
          {
            items: task.targets.map((target) => ({
              target,
              metrics: { organic: { etv: 20 } },
              referring_domains: 15,
              backlinks: 50,
            })),
          },
        ],
      },
      dir,
    );
  const d = { mode: 'domains', input: 'example.org' };
  const { quote: q } = await collect(p, d, dir);
  assert.equal(q.requests.length, 0);
  const net = await collect(p, { ...d, token: q.token }, dir);
  assert.equal(net.plan.competitors.length, 1);
  assert.equal(net.plan.competitors[0].referring, 15);
  assert.throws(() => prepare('domains', 'https://example.org', []));
  const rank = { mode: 'rankings', input: 'desktop stands' };
  const r = await collect(p, rank, dir);
  await assert.rejects(
    collect(p, { ...rank, token: r.quote.token }, dir, async () => async () => {
      throw Error('timeout');
    }),
  );
  await assert.rejects(collect(p, rank, dir), /interrupted/);
});
