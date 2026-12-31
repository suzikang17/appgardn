import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pilotInput, pilot } from '../scripts/research/pilot.mjs';
import { prepare } from '../scripts/research/lab.mjs';
import { scan, select, saveExperiment } from '../scripts/research/discover.mjs';
import { load, assets } from '../scripts/sites/build.mjs';
import { files } from '../studio/render.mjs';
import { validate, blank } from '../studio/model.mjs';
import { galleryAssets } from './gallery-assets.mjs';

async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'ag-pilot-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
const urls = ['https://example.com/a', 'https://example.com/b', 'https://example.org/c'];
test('three-page pilot previews offline, preserves response bytes and resumes without another POST', async (t) => {
  const dir = await temp(t),
    input = pilotInput(urls);
  assert.throws(() => pilotInput([urls[0], urls[0], urls[2]]));
  assert.throws(() => pilotInput(['https://user:pass@domain.tld', ...urls.slice(1)]));
  assert.equal((await pilot(input, { dir })).status, 'Preview only');
  let posts = 0,
    downloads = 0;
  const dataset =
    JSON.stringify(
      urls.map((url, i) => ({
        url,
        markdown: 'page',
        htmlUrl: 'https://api.apify.com/v2/key-value-stores/store1/records/' + i,
        crawl: { httpStatusCode: 200 },
      })),
    ) + '\n';
  const request = async (url, opts) => {
    assert.ok(url.startsWith('https://api.apify.com/v2/'));
    assert.equal(opts.headers.authorization, 'Bearer test-only');
    if (opts.method === 'POST') {
      posts++;
      const sent = JSON.parse(opts.body);
      assert.equal(sent.maxCrawlDepth, 0);
      assert.equal(sent.maxCrawlPages, 3);
      assert.equal(sent.respectRobotsTxtFile, true);
      return Response.json({ data: { id: 'run1' } });
    }
    if (url.includes('actor-runs/'))
      return Response.json({
        data: {
          status: 'SUCCEEDED',
          defaultDatasetId: 'data1',
          defaultKeyValueStoreId: 'store1',
          usageTotalUsd: 0.01,
        },
      });
    if (url.includes('/datasets/')) return new Response(dataset);
    if (++downloads === 1) throw Error('download interrupted');
    return new Response('complete');
  };
  const options = { dir, request, run: true, token: 'test-only' };
  await assert.rejects(pilot({ ...input, maxCrawlDepth: 5 }, options), /download interrupted/);
  const out = await pilot(input, options);
  assert.equal(out.pages.length, 3);
  assert.equal(out.costUSD, 0.01);
  assert.equal(await readFile(join(out.path, 'dataset.json'), 'utf8'), dataset);
  assert.equal(await readFile(join(out.path, 'page-3.html'), 'utf8'), 'complete');
  assert.ok((await pilot(pilotInput([...urls].reverse()), { dir, run: true })).cached);
  await assert.rejects(
    pilot(pilotInput([urls[0], urls[1], 'https://example.net/new']), options),
    /already in another pilot/,
  );
  assert.equal(posts, 1);
});
test('ambiguous actor submission never retries on its own', async (t) => {
  const dir = await temp(t);
  let sent = 0;
  const run = () =>
    pilot(pilotInput(urls), {
      dir,
      run: true,
      token: 'test-only',
      request: async () => {
        sent++;
        throw Error('timeout');
      },
    });
  await assert.rejects(run(), /timeout/);
  await assert.rejects(run(), /Unresolved pilot/);
  assert.equal(sent, 1);
});
const base = { language_code: 'en', location_code: 2840 };
const word = 'best book repair';
const at = '2026-12-30';
const overview = {
  at,
  endpoint: 'dataforseo_labs/google/keyword_overview/live',
  task: { ...base, keywords: [word, 'unreported'] },
  result: [
    {
      items: [
        {
          keyword: word,
          keyword_info: {
            search_volume: 200,
            monthly_searches: Array.from({ length: 24 }, (_, i) => ({
              year: 2024 + Math.floor(i / 12),
              month: (i % 12) + 1,
              search_volume: i >= 12 ? 200 : 100,
            })),
          },
          keyword_properties: { keyword_difficulty: 0 },
        },
      ],
    },
  ],
};
const serp = {
  at,
  endpoint: 'serp/google/organic/task_post',
  task: { ...base, keyword: word, device: 'desktop', depth: 10, priority: 2 },
  result: [
    {
      keyword: word,
      items: [
        { type: 'ai_overview' },
        { type: 'people_also_ask', items: [{ title: 'Is repair worth it?' }] },
        { type: 'popular_products', items: Array(2).fill({ seller: 'Seller A', title: 'Tape' }) },
        {
          type: 'organic',
          title: 'How to repair a book',
          domain: 'example.org',
          rank_group: 1,
          url: 'https://example.org/book?srsltid=x',
        },
      ],
    },
  ],
};
const refs = {
  at,
  endpoint: 'backlinks/bulk_referring_domains/live',
  task: { targets: ['example.org', 'https://example.org/book'] },
  result: [
    {
      items: [
        { target: 'example.org', referring_domains: 80 },
        { target: 'https://example.org/book', referring_domains: 0 },
      ],
    },
  ],
};
test('discovery reuses advanced rankings and overview, distinguishes unknowns and keeps the experiment idempotent', async (t) => {
  const archive = [overview, serp, refs],
    dir = await temp(t);
  assert.equal(prepare('rankings', word, archive).quote.estimate, 0);
  assert.equal(prepare('volume', word + '\nunreported', archive).quote.estimate, 0);
  assert.equal(
    prepare('rankings', word, [{ ...serp, task: { ...serp.task, device: 'mobile' } }]).quote.requests
      .length,
    1,
  );
  const [r] = scan(archive);
  assert.equal(r.growth, 100);
  assert.equal(r.kd, 0);
  assert.equal(r.top[0].page.referring, 0);
  assert.equal(r.top[0].site.referring, 80);
  const { summary } = select(archive, [word, word, 'unreported']);
  assert.equal(summary.checked, 1);
  assert.equal(summary.ai, 1);
  assert.equal(summary.cards, 2);
  assert.equal(summary.distinctPairs, 1);
  assert.deepEqual(summary.missingVolumes, ['unreported']);
  const cfg = {
    terms: [word, 'unreported'],
    gap: 'Find local repair options',
    hypothesis: 'Readers will call a shop',
  };
  const a = await saveExperiment(blank('Book doctor'), dir, archive, cfg);
  const b = await saveExperiment(blank('Book doctor'), dir, archive, cfg);
  assert.equal(a.rev, b.rev);
  assert.equal(b.runs.length, 1);
  assert.equal(b.competitors.length, 1);
  assert.equal(b.keywords[0][1], 200);
  assert.equal(b.research[0].rivals.length, 1);
});
test('ladder catalog renders without JavaScript and stays separate from other Appgardn sites', async () => {
  const s = await load('swedish-ladder-finder'),
    pages = files(s, galleryAssets(s, assets));
  const home = pages.get('index.html');
  assert.equal(home.match(/class="ladder-item"/g).length, 14);
  assert.ok(home.includes('98.5″'));
  assert.equal(home.match(/class="product-photo"/g).length, 14);
  assert.equal(new Set(s.ladder.products.map((p) => p.photo)).size, 14);
  assert.equal(
    s.ladder.products.reduce((n, p) => n + (p.feedback?.sample ?? 0), 0),
    15,
  );
  for (const p of s.ladder.products) {
    assert.ok(pages.get(p.photo).length > 1024);
    assert.ok(!files(blank('Other site'), assets).has(p.photo));
  }
  assert.ok(!pages.has('fit.js'));
  assert.ok(!files(blank('Empty site'), assets).has('ladder.js'));
  assert.ok(!files(blank('Empty site'), assets).has('ladder.journal.pdf'));
  assert.ok(!home.includes('api.apify.com'));
  for (const field of [
    { minimum: 42 },
    { photo: '../escape.webp' },
    { feedback: { sample: 10, listed: 2, summary: 'Invalid count' } },
    { price: -100 },
    { url: 'javascript:alert(1)' },
    { width: null },
  ]) {
    const changed = structuredClone(s);
    Object.assign(changed.ladder.products[0], field);
    assert.throws(() => validate(changed));
  }
  s.ladder.products[0].note = '</script><script>alert(1)</script>';
  assert.ok(!files(s, assets).get('index.html').includes('</script><script>alert'));
});

test('follow-up stays bounded, has no pilot URLs and requires explicit count', async (t) => {
  const dir = await temp(t);
  const next = JSON.parse(
    await readFile(new URL('../experiments/swedish-ladder-finder.remaining.json', import.meta.url)),
  );
  const first = JSON.parse(
    await readFile(new URL('../experiments/swedish-ladder-finder.pilot.json', import.meta.url)),
  );
  const site = await load('swedish-ladder-finder');
  const urls = [...first.startUrls, ...next.startUrls].map((x) => x.url).sort();
  assert.equal(new Set(urls).size, 14);
  assert.deepEqual(urls, site.ladder.products.map((p) => p.url).sort());
  await assert.rejects(pilot(next, { dir }), /3 distinct/);
  await assert.rejects(pilot(next, { dir, count: 12 }), /1 to 11/);
  const args = { count: 11, dir, request: () => assert.fail('Preview called Apify') };
  const result = await pilot({ ...next, maxCrawlDepth: 100, maxResults: 500 }, args);
  assert.equal(result.payload.maxCrawlDepth, 0);
  assert.equal(result.payload.maxCrawlPages, 11);
  assert.equal(result.payload.maxResults, 11);
  assert.equal(result.payload.respectRobotsTxtFile, true);
  assert.equal(result.payload.maxRequestRetries, 0);
  assert.equal(site.ladder.products.filter((p) => p.minimum).length, 2);
  assert.equal(site.ladder.products.filter((p) => p.depth).length, 7);
  assert.ok(!files(blank('Separate Site'), assets).has('ladder.webp'));
  const invalid = structuredClone(site);
  invalid.ladder.products[0].sources[0].url = 'javascript:bad';
  assert.throws(() => validate(invalid));
});
