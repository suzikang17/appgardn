import { chromium, expect } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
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
  await expect(f.locator('.card')).toHaveCount(2);
  await btn('Mobile preview').click();
  await btn('Save').click();
  await expect(page.locator('#saved')).toHaveText('Saved locally');
  await page.reload();
  await expect(f.locator('.card')).toHaveCount(2);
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
  await page.locator('#new').click();
  await page.getByLabel('Site name', { exact: true }).last().fill('Sunday walks');
  await btn('Create site').click();
  await expect(heading('Sunday walks')).toBeVisible();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(await f.locator('html').evaluate((el) => el.scrollWidth <= el.clientWidth));
  assert.equal((await fetch(origin + '/api/publish', { method: 'POST' })).status, 403);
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
