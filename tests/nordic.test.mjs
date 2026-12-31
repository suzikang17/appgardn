import test from 'node:test';
import assert from 'node:assert/strict';
import { files } from '../studio/render.mjs';
import { validate, address } from '../studio/model.mjs';
import { assets, load, config, list, save, sitePath } from '../scripts/sites/build.mjs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkDomain, redirectModule } from '../scripts/sites/domains.mjs';
import { parsePages } from '../studio/search-report.mjs';
import { galleryAssets } from './gallery-assets.mjs';
const site = await load('scandinavian-fit');
test('Studio discovers a site folder and saves changes to the same file', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'appgardn-folder-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const folder = join(dir, site.slug);
  await mkdir(folder);
  const file = join(folder, 'site.json');
  await writeFile(file, JSON.stringify(site));
  assert.equal(sitePath(site.slug, dir), file);
  assert.deepEqual(await list(dir), [site]);
  await assert.rejects(save(site, undefined, dir), /already exists/);
  const edit = { ...site, description: 'Updated description' };
  await save(edit, site, dir);
  assert.deepEqual(await load(site.slug, dir), edit);
  await assert.rejects(save(site, site, dir), /changed on disk/);
  await writeFile(join(dir, site.slug + '.json'), JSON.stringify(site));
  await assert.rejects(load(site.slug, dir), /Duplicate site/);
});
test('a clean checkout serves the catalog without local media or a misleading photo credit', async () => {
  const clean = Object.fromEntries(
    Object.entries(assets).filter(
      ([name]) => !name.endsWith('.webp') || /^nordic\.(room|bedroom|office|studio)\.webp$/.test(name),
    ),
  );
  const original = await load('swedish-ladder-finder');
  const source = structuredClone(original);
  const standalone = files(original, clean);
  assert.match(standalone.get('index.html'), /Room illustration/);
  assert.doesNotMatch(standalone.get('index.html'), /class="product-photo"|Seller image ↗/);
  assert.ok(standalone.get('ladder.webp').equals(clean['nordic.room.webp']));
  assert.deepEqual(original, source);
  const draft = files(site, clean, '/preview/example/');
  assert.equal(draft.get('swedish-ladders.html').match(/class="ladder-item"/g).length, 14);
  assert.doesNotMatch(draft.get('swedish-ladders.html'), /class="product-photo"/);
  assert.doesNotMatch(draft.get('wooden-gymnastic-rings.html'), /Seller photo/);
  assert.deepEqual(files(site, clean), files(site, galleryAssets(site, assets)));
});
test('public site ships the illustration and journal, no preview-only seller assets or their file paths', () => {
  const media = galleryAssets(site, assets);
  const production = files(site, media),
    draft = files(site, media, '/preview/example/');
  for (const p of [...site.nordic.products, ...site.ladder.products]) {
    if (p.photo) {
      assert.ok(draft.has(p.photo));
      assert.ok(!production.has(p.photo));
      for (const [filename, body] of production)
        if (filename.endsWith('.html')) assert.equal(body.includes(p.photo), false);
    }
  }
  assert.ok(production.has('nordic.room.webp'));
  assert.ok(production.has('ladder.journal.pdf'));
  assert.ok(!files({ ...site, ladder: undefined, nordic: undefined }, assets).has('nordic.room.webp'));
  assert.ok(draft.get('index.html').includes('noindex'));
  for (const [name, html] of production) {
    if (!name.endsWith('.html') || name === '404.html') continue;
    assert.ok(!html.includes('noindex'));
    for (const [, link] of html.matchAll(/(?:href|src)="\/([^"?#]*)/g))
      assert.ok(
        production.has(!link ? 'index.html' : link.includes('.') ? link : link + '.html'),
        name + ' → ' + link,
      );
  }
  assert.equal(
    (production.get('sitemap.xml').match(/<loc>/g) || []).length,
    site.pages.length + 1 + 3 + site.ladder.products.length + site.nordic.products.length,
  );
});
test('catalog and navigation fail safely before a broken release', () => {
  const bad = structuredClone(site);
  bad.nordic.products[0].url = 'javascript:bad()';
  assert.throws(() => validate(bad));
  assert.throws(
    () => validate({ ...site, pages: site.pages.filter((p) => p.slug !== 'movement') }),
    /movement/,
  );
});
test('www is preflighted independently and redirects preserve deep links', async () => {
  const cf = config(site),
    worker = address(site).worker;
  assert.equal(cf.workers_dev, false);
  assert.deepEqual(
    cf.routes.map((x) => x.pattern),
    [site.domain, 'www.' + site.domain],
  );
  const route = (await import('data:text/javascript,' + encodeURIComponent(redirectModule))).default;
  const result = await route.fetch(new Request('https://www.' + site.domain + '/movement?tag=test'), cf.vars);
  assert.equal(result.status, 301);
  assert.equal(result.headers.get('location'), 'https://' + site.domain + '/movement?tag=test');
  const inventory = async () => ({
    zones: [{ name: site.domain, status: 'active' }],
    domains: [{ hostname: site.domain, service: worker }],
  });
  await assert.rejects(
    checkDomain(site, 'id', inventory, async (host) => host.startsWith('www.')),
    /already resolves/,
  );
  const claimed = async () => ({
    ...(await inventory()),
    domains: [{ hostname: 'www.' + site.domain, service: 'another-worker' }],
  });
  await assert.rejects(
    checkDomain(site, 'id', claimed, async () => false),
    /another Worker/,
  );
  const connected = await inventory();
  connected.domains.push({ hostname: 'www.' + site.domain, service: worker });
  assert.match(
    await checkDomain(
      site,
      'id',
      async () => connected,
      async () => true,
    ),
    /Connected/,
  );
});
test('Search Console combines page variants, ignores other properties, omits queries and orders by clicks', () => {
  const csv =
    'Top pages,Clicks,Impressions,CTR\n"https://site.example/app/move?x=1,2",2,8,25%\nhttps://site.example/app/move,2,12,16.7%\nhttps://site.example/app/rings,3,24,12.5%\nhttps://site.example/another,80,350,22.9%\nhttps://other.example/app/move,12,100,12%';
  assert.deepEqual(parsePages(csv, 'https://site.example/app/'), {
    rows: [
      { path: '/app/move', clicks: 4, impressions: 20 },
      { path: '/app/rings', clicks: 3, impressions: 24 },
    ],
    skipped: 2,
  });
  assert.throws(() => parsePages(csv, 'https://empty.example/'), /No pages/);
  assert.throws(() => parsePages(csv.replace('2,8,', '-1,8,'), 'https://site.example/'), /totals/);
});

test('public product photos require a dedicated approved asset and never expose local filenames', () => {
  const name = 'nordic.item-benchk-700.webp';
  const result = files(site, { ...assets, [name]: assets['nordic.room.webp'] });
  assert.ok(result.has(name));
  assert.match(result.get('item-benchk-700.html'), /nordic\.item-benchk-700\.webp/);
  assert.doesNotMatch(result.get('item-benchk-700.html'), /ladder\.benchk-700\.webp/);
});
test('the production click counter accepts only known identifiers and respects opt-outs', async () => {
  const { clickWorker } = await import('../sites/scandinavian-fit/clicks.mjs');
  const module = clickWorker(site).replace(
    "'./redirect.mjs'",
    JSON.stringify('data:text/javascript,' + encodeURIComponent(redirectModule)),
  );
  const worker = (await import('data:text/javascript,' + encodeURIComponent(module))).default;
  const records = [];
  const env = { ...config(site).vars, CATALOG: { writeDataPoint: (record) => records.push(record) } };
  const origin = 'https://' + site.domain;
  const send = async (body, headers = {}) =>
    worker.fetch(
      new Request(origin + '/catalog-click', {
        method: 'POST',
        headers: { Origin: origin, 'Content-Length': String(body.length), ...headers },
        body,
      }),
      env,
    );
  const key = 'item-benchk-700|swedish-ladders';
  assert.equal((await send(key)).status, 204);
  for (const headers of [{ Origin: 'https://example.com' }, { 'Sec-GPC': '1' }, { DNT: '1' }])
    assert.equal((await send(key, headers)).status, 400);
  assert.equal((await send('unlisted|swedish-ladders')).status, 400);
  assert.equal((await send(key + '|96')).status, 400);
  assert.deepEqual(records, [
    { indexes: ['item-benchk-700'], blobs: ['item-benchk-700', 'peakpilates.com', 'swedish-ladders'] },
  ]);
  assert.equal(config({ ...site, target: 'garden' }).analytics_engine_datasets, undefined);
});

test('review photos stay in drafts and approved photos take priority on every surface', () => {
  const sample = 'nordic.review-item-benchk-700.webp';
  const approved = 'nordic.item-benchk-700.webp';
  const media = { ...assets, [sample]: assets['nordic.room.webp'] };
  const draft = files(site, media, '/review/');
  assert.ok(draft.has(sample));
  const withApproval = files(site, { ...media, [approved]: media[sample] }, '/review/');
  assert.ok(!withApproval.has(sample));
  for (const path of ['index', 'equipment']) {
    assert.ok(!draft.get(path + '.html').includes(sample));
    assert.ok(!withApproval.get(path + '.html').includes(approved));
  }
  for (const path of ['swedish-ladders', 'item-benchk-700']) {
    assert.ok(draft.get(path + '.html').includes('/review/' + sample), path);
    assert.ok(withApproval.get(path + '.html').includes('/review/' + approved), path);
  }
  for (const [name, body] of files(site, media)) {
    assert.ok(!name.includes('nordic.review-'));
    if (typeof body === 'string') assert.ok(!body.includes(sample));
  }
});

test('traffic counts views and relevant tool use, with no raw referrers or dimensions', async () => {
  const { clickWorker } = await import('../sites/scandinavian-fit/clicks.mjs');
  const source = clickWorker(site).replace(
    "'./redirect.mjs'",
    JSON.stringify('data:text/javascript,' + encodeURIComponent(redirectModule)),
  );
  const worker = (await import('data:text/javascript,' + encodeURIComponent(source))).default;
  const records = [];
  const env = { ...config(site).vars, TRAFFIC: { writeDataPoint: (record) => records.push(record) } };
  const origin = 'https://' + site.domain;
  const send = async (body, headers = {}) =>
    (await worker.fetch(new Request(origin + '/catalog-traffic', {
      method: 'POST', headers: { Origin: origin, 'Content-Length': String(body.length), ...headers }, body,
    }), env)).status;
  assert.equal(await send('home|view|search'), 204);
  assert.equal(await send('swedish-ladders|room_check|internal'), 204);
  assert.equal(await send('home-gym-budget|budget_use|unknown'), 204);
  assert.equal(await send('journal|journal_download|referral'), 204);
  for (const body of ['home|view|https://example.org', 'home|room_check|search', 'home|view|search|96',
    'missing|view|search', 'home|other|internal']) assert.equal(await send(body), 400);
  assert.equal(await send('home|view|search', { 'Sec-GPC': '1' }), 400);
  assert.equal(records.length, 4);
  assert.deepEqual(records[1], { indexes: ['swedish-ladders'], blobs: ['swedish-ladders','room_check','internal'] });
});
