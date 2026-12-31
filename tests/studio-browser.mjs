import { chromium, expect } from '@playwright/test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { studio } from '../scripts/studio.mjs';
import { save, load } from '../scripts/sites/build.mjs';
const dir = await mkdtemp(path.join(tmpdir(), 'ag-browser-'));
await save(await load('niche-explorer'), undefined, dir);
const releases = [];
const server = studio(dir, async (s, dry) => {
  releases.push([s.slug, dry]);
  return 'Simulated release';
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage({ viewport: { width: 1320, height: 850 } });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const f = page.frameLocator('iframe');
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const heading = (name) => f.getByRole('heading', { name, exact: true });
  await page.goto(origin);
  await expect(heading('Niche Explorer')).toBeVisible();
  await f.getByRole('button', { name: 'Audio' }).click();
  await expect(f.locator('.card:visible')).toHaveCount(2);
  await f.getByRole('searchbox').fill('vinyl');
  await expect(f.locator('.card:visible')).toHaveCount(1);
  await f.locator('.card:visible').click();
  await expect(heading('Vinyl console finder')).toBeVisible();
  await btn('Pages').click();
  await btn('New site ↗').first().click();
  await btn('Create site').click();
  await expect(heading('Vinyl console finder')).toBeVisible();
  await expect(page.locator('[name=motif]')).toHaveValue('Records');
  await expect(f.locator('.product:visible')).toHaveCount(30);
  await expect(f.getByText('A weekend in Marfa')).toHaveCount(0);
  await f.locator('#model').evaluate((el) => {
    window.steps = [];
    document.addEventListener('appgardn:finder', (e) => window.steps.push(e.detail.step));
    document.addEventListener('click', (e) => {
      if (e.target.closest('.product a')) e.preventDefault();
    });
  });
  const steps = () => f.locator('#model').evaluate(() => window.steps);
  await f.locator('#model').selectOption({ label: 'Audio-Technica AT-LP120XUSB' });
  await expect(f.locator('#excluded')).toContainText('Cube · width short by 0.05');
  await f.locator('.product:visible a').first().click();
  assert.deepEqual(await steps(), ['match', 'matched_click']);
  await f.getByRole('button', { name: 'Reset' }).click();
  await f.getByLabel('Deck width').fill('18');
  await f.getByLabel('Depth needed').fill('15');
  await f.getByLabel('Wall width').fill('48');
  await f.getByLabel('LPs to store').fill('150');
  await expect(f.locator('.product:visible')).toHaveCount(13);
  await f.locator('#verified').check();
  await expect(f.locator('.product:visible')).toHaveCount(0);
  await f.locator('#verified').uncheck();
  await f.getByLabel('Extra width').fill('32');
  await f.getByLabel('Extra width').blur();
  await expect(f.locator('#none-fit')).toBeVisible();
  assert.equal((await steps()).at(-1), 'no_match');
  await f.getByRole('button', { name: 'Reset' }).click();
  await expect(f.locator('.product:visible')).toHaveCount(30);
  await btn('Pages').click();
  await btn('＋ Add page').click();
  await page.getByLabel('Page title').fill('A narrow shelf');
  await page.getByLabel('Category').fill('Shelving');
  await page.getByLabel('Short description').fill('Compare shallow shelves.');
  await page.getByLabel('Page text').fill('## Dimensions\n\nCheck the available space.');
  await btn('Add page').click();
  await expect(heading('Dimensions')).toBeVisible();
  await btn('Import pages from JSON').click();
  await page
    .getByLabel('Pages as JSON')
    .fill(
      JSON.stringify([
        { title: 'More shelves', category: 'Audio', summary: 'More options for records.' },
      ]),
    );
  await btn('Add to draft').click();
  await expect(f.locator('.card')).toHaveCount(8);
  await btn('Mobile preview').click();
  await btn('Save').click();
  await expect(page.locator('#saved')).toHaveText('Saved locally');
  await page.reload();
  await expect(f.locator('.card')).toHaveCount(8);
  await btn('Launch').click();
  await page.getByRole('combobox', { name: 'Destination' }).selectOption('garden');
  await btn('Run deployment check').click();
  await expect(page.locator('#report')).toHaveText('Simulated release');
  await btn('Publish ↗').click();
  assert.deepEqual(releases, [['vinyl-console-finder', true]]);
  await btn('Publish to Cloudflare').click();
  await expect(page.locator('dialog')).not.toBeVisible();
  assert.deepEqual(releases, [
    ['vinyl-console-finder', true],
    ['vinyl-console-finder', false],
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + '/draft/vinyl-console-finder/');
  await expect(page.locator('.product')).toHaveCount(30);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('.card').first().click();
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Measure with the lid open');
  await page.goto(origin);
  await page.locator('#new').click();
  await page.getByLabel('Site name', { exact: true }).last().fill('Sunday walks');
  await btn('Create site').click();
  await expect(heading('Sunday walks')).toBeVisible();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(await f.locator('html').evaluate((el) => el.scrollWidth <= el.clientWidth));
  assert.equal((await fetch(origin + '/api/publish', { method: 'POST' })).status, 403);
  await page.goto(origin + '/experiments.html');
  await page.locator('a[href="/demand.html?site=vinyl-console-finder"]').click();
  await expect(page.locator('#board')).toBeVisible();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await btn('Get data').click();
  await page.locator('#collect summary').first().click();
  await page.locator('#topic').fill('bike rack');
  await btn('Prepare phrases ↓').click();
  await expect(page.locator('#batch textarea')).toHaveValue(/bike rack for small spaces/);
  await btn('Preview cost and cache').click();
  await expect(page.locator('#estimate')).toContainText('$0.09');
  await page.locator('#batch textarea').fill('other topic');
  await expect(page.locator('#purchase')).toBeHidden();
  await btn('Affiliate options').click();
  await expect(page.locator('#earnings')).toContainText('$12.00');
  await page.locator('#cut').fill('6');
  await expect(page.locator('#earnings')).toContainText('$24.00');
  await btn('Find gaps').click();
  await page.locator('#leadEditor summary').click();
  for (const [k, v] of Object.entries({
    name: 'Desk fit',
    query: 'desk stand',
    url: 'https://example.org/',
    note: 'Measure monitor clearance.',
  }))
    await page.locator('#lead [name=' + k + ']').fill(v);
  await btn('Save idea').click();
  await expect(page.locator('#leads')).toContainText('Desk fit');
  await page.reload();
  await expect(page.locator('#leads')).toContainText('Desk fit');
  await page.locator('#keywordsForm').locator('..').locator('summary').click();
  await page.locator('#files').setInputFiles({
    name: 'volume.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ result: [{ keyword: 'small stand', search_volume: 880 }] })),
  });
  await expect(page.locator('[name=words]')).toHaveValue('small stand,880');
  await page.locator('#keywordsForm [name=source]').fill('Test import');
  await btn('Save keywords').click();
  await expect(page.locator('#keywords tr')).toHaveCount(1);
  await expect(page.locator('#keywords button')).toHaveText('small stand');
  await expect(page.locator('#keywords td').nth(1)).toHaveText('880');
  await page.locator('#keywords button').click();
  await expect(page.locator('.evidence')).toContainText('No grouping data');
  await page.locator('#keywords button').click();
  await page.locator('#plan [name=hypothesis]').fill('Test hypothesis');
  await btn('Save targets').click();
  await expect
    .poll(
      async () =>
        (await (await fetch(origin + '/api/demand/vinyl-console-finder')).json()).plan.hypothesis,
    )
    .toBe('Test hypothesis');
  await btn('Start local session →').click();
  await f.locator('#model').selectOption({ index: 1 });
  await expect(page.locator('#signals')).toContainText('Engaged');
  await f
    .locator('.product:visible a')
    .first()
    .evaluate((el) => {
      el.addEventListener('click', (e) => e.preventDefault());
      el.click();
      el.click();
    });
  await expect(page.locator('#signals')).toContainText('Converted');
  await page.getByLabel('Session notes').fill('private pilot');
  await btn('Save session').click();
  await expect(page.locator('#runner')).not.toBeVisible();
  await page.reload();
  await expect(page.locator('#pilot b')).toHaveText(['1', '1', '1']);
  await page.getByText('Record traffic', { exact: true }).click();
  for (const [name, v] of Object.entries({
    source: 'Organic January',
    visits: 100,
    actions: 25,
    clicks: 10,
  }))
    await page.locator('#trafficForm [name=' + name + ']').fill(String(v));
  await btn('Save snapshot').click();
  await expect(page.locator('#advice')).toContainText('Consider expanding');
  await page.locator('#decision select').selectOption('Iterate');
  await page.locator('#decision textarea').fill('Check inventory');
  await btn('Record decision').click();
  await expect(page.locator('#outcome')).toContainText('Iterate');
  await page.goto(origin + '/demand.html?site=niche-explorer');
  await expect(page.locator('#pilot b')).toHaveText(['0', '0', '0']);
  await btn('Start local session →').click();
  await f.getByRole('button', { name: 'Audio' }).click();
  await expect(page.locator('#signals')).toContainText('Engaged');
  await btn('Discard').click();
  const idea = {
    title: 'Panel planner',
    slug: 'panel-planner',
    category: 'Home',
    source: 'Sample',
    origin: 'New idea',
    summary: 'Measure two panels and check fit.',
    test: 'Count plans saved.',
    keywords: [
      ['panel fit', 120],
      ['pair fit', null],
    ],
    rank: 1,
  };
  await writeFile(
    path.join(dir, '.ideas.json'),
    JSON.stringify({ date: '30 Dec 2026', ideas: [idea, { ...idea, rank: null, title: 'Spare idea' }] }),
  );
  await page.setViewportSize({ width: 390, height: 810 });
  await page.goto(origin + '/experiments.html');
  await page.getByText('Niche ideas', { exact: true }).click();
  await expect(page.locator('article')).toHaveCount(1);
  await btn('All ideas · 2').click();
  await expect(page.locator('article')).toHaveCount(2);
  await page.getByRole('searchbox').fill('planner');
  await expect(page.locator('article')).toHaveCount(1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByText('Open in Studio ↗').click();
  await expect(page.locator('#fields select[name=template]')).toHaveValue('blank');
  await page.setViewportSize({ width: 1320, height: 850 });
  await btn('Create site').click();
  await expect(page.locator('.toast')).toContainText('Created Panel planner');
  const { plan } = await (await page.request.get(origin + '/api/demand/panel-planner')).json();
  assert.deepEqual(plan.keywords, idea.keywords);
  assert.equal(plan.hypothesis, idea.test);
  await page.reload();
  await expect(heading(idea.title)).toBeVisible();
  await expect(page.locator('dialog')).not.toBeVisible();
  assert.deepEqual(errors, []);
  console.log(
    'PASS Studio: filter, search, spin-off, editing, persistence, preview, mobile and simulated publishing',
  );
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
  await rm(dir, { recursive: true, force: true });
}
