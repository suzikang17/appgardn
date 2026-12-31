import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { blank, address, validate } from '../studio/model.mjs';
import { files } from '../studio/render.mjs';
import { config, build, load, save, assets } from '../scripts/sites/build.mjs';
import { resolveAccount } from '../scripts/sites/account.mjs';
const sample = await load('niche-explorer');
test('routes, canonicals, structured data and sitemap agree across destinations', () => {
  for (const [target, slug, url] of [
    ['garden', 'original', 'https://sk.appgardn.com/original/'],
    ['garden', 'renamed', 'https://sk.appgardn.com/renamed/'],
    ['workers', 'foo', 'https://ag-sk-foo.appgardn.workers.dev/'],
    ['domain', 'foo', 'https://guide.example.org/'],
  ]) {
    const site = { ...sample, target, slug, domain: 'guide.example.org' };
    const pages = files(site, assets);
    assert.equal(address(site).url, url);
    for (const name of ['', ...site.pages.map((p) => p.slug)]) {
      const html = pages.get((name || 'index') + '.html');
      assert.ok(html.includes('rel="canonical" href="' + url + name + '"'));
      assert.ok(pages.get('sitemap.xml').includes('<loc>' + url + name + '</loc>'));
      const schema = JSON.parse(html.match(/application\/ld\+json">(.+?)<\/script>/)[1]);
      assert.equal(schema.url, url + name);
      assert.ok(!html.includes('noindex'));
      for (const [, href] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
        assert.ok(href.startsWith(address(site).base));
        const key = href.slice(address(site).base.length).split('#')[0] || 'index.html';
        assert.ok(pages.has(key) || pages.has(key + '.html'), key);
      }
    }
    assert.ok(pages.get('404.html').includes('noindex'));
    assert.equal(config(site).workers_dev, target !== 'domain');
    if (target === 'domain') assert.equal(config(site).routes[0].pattern, site.domain);
  }
});
test('landing pages, safe rendering, forbidden hosts, names and URL collisions', () => {
  const s = blank('Rare & unusual', '</script><script>alert(1)</script>');
  const home = files(s, assets).get('index.html');
  assert.ok(!home.includes('</script><script>'));
  assert.ok(!home.includes('class="filters"'));
  assert.throws(() => validate({ ...s, link: 'javascript:alert(1)' }));
  assert.throws(() => validate({ ...s, target: 'domain', domain: 'abc.example/path' }));
  for (const slug of ['../escape', '/', 'x', 'UPPER']) assert.throws(() => validate({ ...s, slug }));
  for (const slug of ['index', '404', sample.pages[1].slug])
    assert.throws(() => validate({ ...s, pages: [{ ...sample.pages[0], slug }, sample.pages[1]] }));
  assert.throws(() => validate(blank('New page'), true));
  assert.ok(files(s, assets, '/preview/').get('index.html').includes('noindex'));
});
test('saving refuses duplicates and stale writes, rebuilding removes old pages', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'ag-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  await save(sample, undefined, dir);
  await assert.rejects(save(sample, undefined, dir));
  const next = { ...sample, pages: [] };
  await save(next, sample, dir);
  await assert.rejects(save(sample, sample, dir));
  assert.deepEqual(await load(next.slug, dir), next);
  await build(sample, dir);
  const dest = await build(next, dir);
  assert.ok(!(await readdir(path.join(dest, 'dist'))).includes(sample.pages[0].slug + '.html'));
});
test('account selection fails closed on a subdomain mismatch', async () => {
  const a = 'a'.repeat(32),
    b = 'b'.repeat(32);
  const read = async (args) =>
    args[0] === 'whoami' ? { accounts: [{ id: a }, { id: b }] } : { token: 'fixture' };
  const request = async (url) =>
    Response.json({ result: { subdomain: url.includes(b) ? 'appgardn' : 'other' } });
  assert.equal(await resolveAccount('appgardn', read, request, ''), b);
  await assert.rejects(resolveAccount('appgardn', read, request, a));
});
import { generate } from '../scripts/sites/generate.mjs';
test('finder preset generates its own portable site and rejects source content', async () => {
  const s = await generate(blank('Vinyl console finder'), 'vinyl');
  await assert.rejects(generate(sample, 'vinyl'));
  assert.equal(new Set(s.finder.products.map((p) => p.url)).size, 30);
  const bad = structuredClone(s);
  bad.finder.products[0].topWidth = 999;
  assert.throws(() => files(bad, assets), /usable dimensions/);
  const larger = structuredClone(s);
  larger.finder.products = Array.from({ length: 150 }, (_, i) => ({
    ...s.finder.products[i % 30],
    name: 'Test ' + i,
  }));
  assert.equal(
    files(larger, assets)
      .get('index.html')
      .match(/class="product"/g).length,
    150,
  );
  for (const slug of ['vinyl-console-finder', 'renamed', 'standalone']) {
    const site = { ...s, slug, target: slug === 'standalone' ? 'workers' : 'garden' };
    const page = files(site, assets).get('index.html');
    assert.ok(!page.includes('Marfa') && !page.includes('idea library'));
    assert.ok(page.includes(address(site).base + 'fit.js'));
    assert.equal(s.finder.products.length, 30);
  }
});
test('AI guide only receives the brief and cannot set the destination or leak HTML', async () => {
  const s = blank('Paper shapes', 'Help me choose a fold');
  const draft = await generate(
    s,
    'guide',
    async (url, opts) => {
      assert.deepEqual(JSON.parse(JSON.parse(opts.body).input), { title: s.name, brief: s.description });
      const guide = {
        ...sample,
        slug: 'wrong',
        target: 'domain',
        question: 'Choose a goal',
        description: '<script>alert(1)</script>',
      };
      return Response.json({
        status: 'completed',
        output: [{ content: [{ type: 'output_text', text: JSON.stringify(guide) }] }],
      });
    },
    'fixture',
  );
  assert.equal(draft.slug, s.slug);
  assert.equal(draft.target, s.target);
  assert.ok(!files(draft, assets).get('index.html').includes('<script>alert(1)'));
  await assert.rejects(
    generate(s, 'guide', () => {}, ''),
    /OPENAI_API_KEY/,
  );
});
