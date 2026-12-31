import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { changePlan, readPlan } from '../scripts/sites/demand.mjs';
import { initial, readKeywords, summary } from '../studio/demand-model.mjs';
test('separate pilots, revisions, invalid counts and distinct traffic cohorts', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'ag-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const site = { slug: 'tester' },
    apply = (rev, action, data) => changePlan(site, dir, { rev, action, data });
  for (let i = 0; i < 5; i++) await apply(i, 'session', { engaged: i < 3, converted: i < 2, note: '' });
  assert.equal(summary(await readPlan(site, dir))[0], 'Try a traffic test');
  assert.deepEqual(await readPlan({ slug: 'other' }, dir), initial({}));
  await assert.rejects(apply(2, 'decision', { choice: 'Pause', note: 'x' }), /Another tab/);
  await assert.rejects(apply(5, 'traffic', { visits: 20, actions: 15, clicks: 16, source: 'a' }));
  for (const [i, [v, a, c, want]] of [
    [99, 30, 12, 'Collect more visits'],
    [100, 24, 14, 'Revise the offer'],
    [100, 25, 9, 'Review the results'],
    [100, 25, 10, 'Consider expanding'],
  ].entries()) {
    const plan = await apply(i + 5, 'traffic', {
      visits: v,
      actions: a,
      clicks: c,
      source: 'Report ' + i,
    });
    assert.equal(summary(plan)[0], want);
  }
  assert.deepEqual(readKeywords('{"result":[{"keyword":"abc","search_volume":null}]}'), [['abc', null]]);
  assert.deepEqual(
    readKeywords(
      '{"tasks":[{"result":[{"items":[{"keyword":"abc","keyword_info":{"search_volume":5}}]}]}]}',
    ),
    [['abc', 5]],
  );
});

import { importMarket, groupMarket } from '../studio/market.mjs';
test('provider groups survive imports and plan revisions without adding close variants', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'ag-market-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const seed = {
    result: [
      { keyword: 'rack', search_volume: 900, competition: 'HIGH', location_code: 2840 },
      { keyword: 'box', search_volume: 900 },
      { keyword: 'missing', search_volume: null },
    ],
  };
  const labs = {
    tasks: [
      {
        result: [
          {
            items: ['rack', 'rack stand'].map((keyword) => ({
              keyword,
              keyword_info: { search_volume: 900 },
              keyword_properties: { core_keyword: keyword === 'rack' ? null : 'rack' },
              search_intent_info: { main_intent: 'transactional' },
            })),
          },
        ],
      },
    ],
  };
  const serp = {
    result: [
      {
        keyword: 'rack stand',
        items: [
          {
            type: 'organic',
            domain: 'google.com',
            breadcrumb: 'https://www.example.org › rack',
            title: 'Stand',
          },
        ],
      },
    ],
  };
  const { keywords, details } = importMarket([labs, seed, serp]);
  assert.equal(keywords.length, 4);
  const s = { slug: 'example' };
  const p = await changePlan(s, dir, {
    rev: 0,
    action: 'keywords',
    data: { keywords, research: details, source: 'Test' },
  });
  const groups = groupMarket(p);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].volume, 900);
  assert.equal(groups[0].members.length, 2);
  assert.equal(groups[0].intent, 'transactional');
  assert.equal(groups[0].primary.ads, 'high');
  assert.equal(groups[0].checked[0].rivals[0].domain, 'example.org');
  assert.equal(groups.at(-1).volume, null);
  const edited = await changePlan(s, dir, {
    rev: 1,
    action: 'keywords',
    data: { keywords: keywords.map(([w, n]) => [w, w === 'rack stand' ? 800 : n]), source: 'Edited' },
  });
  assert.ok(groupMarket(edited).find((g) => g.name === 'rack').mixed);
  assert.throws(
    () => importMarket([seed, { result: [{ keyword: 'b', location_code: 123, search_volume: 5 }] }]),
    /one location/,
  );
});
