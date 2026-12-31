import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, address } from '../studio/model.mjs';
import { config, assets } from '../scripts/sites/build.mjs';
import { experiment, recordLaunch } from '../scripts/sites/history.mjs';
import { checkDomain, redirectModule } from '../scripts/sites/domains.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const site = {
  ...blank('Vinyl finder', 'Console finder'),
  target: 'domain',
  domain: 'vinyl.example.com',
  redirectWorkers: true,
};
const inventory = async () => ({ zones: [{ name: 'example.com', status: 'active' }], domains: [] });
test('checks zone boundary, DNS and existing Worker before attaching a hostname', async () => {
  assert.match(await checkDomain(site, 'id', inventory, async () => false), /Active zone/);
  await assert.rejects(
    checkDomain({ ...site, domain: 'badexample.com' }, 'id', inventory),
    /Add this domain/,
  );
  await assert.rejects(
    checkDomain(site, 'id', inventory, async () => true),
    /already resolves/,
  );
  const assigned = (service) => async () => ({
    ...(await inventory()),
    domains: [{ hostname: site.domain, service }],
  });
  await assert.rejects(checkDomain(site, 'id', assigned('another')), /another Worker/);
  assert.match(await checkDomain(site, 'id', assigned(address(site).worker)), /Connected/);
});
test('optional workers.dev move preserves path and query, primary hostname serves assets', async () => {
  const cf = config(site),
    worker = (await import('data:text/javascript,' + encodeURIComponent(redirectModule))).default;
  assert.equal(cf.workers_dev, true);
  const env = { ...cf.vars, ASSETS: { fetch: () => new Response('ok') } };
  const r = await worker.fetch(new Request(address(site).upstream + '/turntable-clearance?q=shelf'), env);
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), 'https://vinyl.example.com/turntable-clearance?q=shelf');
  assert.equal(await (await worker.fetch(new Request('https://vinyl.example.com/'), env)).text(), 'ok');
});
test('a draft address change keeps the previous public address on the dashboard', async (t) => {
  const folder = await mkdtemp(path.join(tmpdir(), 'appgardn-history-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const first = { ...site, target: 'workers' };
  assert.equal((await experiment(first, assets, folder)).last, null);
  await recordLaunch(first, assets, '', folder);
  const next = await experiment(site, assets, folder);
  assert.equal(next.changed, true);
  assert.equal(next.last.url, address(first).url);
  assert.equal(next.url, address(site).url);
});
