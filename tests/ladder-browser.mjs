import { chromium, expect } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { studio } from '../scripts/studio.mjs';
import { save, load, assets } from '../scripts/sites/build.mjs';
import { files } from '../studio/render.mjs';
import { galleryAssets } from './gallery-assets.mjs';
const dir = await mkdtemp(path.join(tmpdir(), 'ag-ladder-'));
const site = await load('swedish-ladder-finder');
await save(site, undefined, dir);
const local = studio(dir);
const listen = async (s) => {
  await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve));
  return 'http://127.0.0.1:' + s.address().port;
};
const origin = await listen(local);
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1280, height: 910 } });
page.setDefaultTimeout(6000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const noOverflow = async () =>
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'Responsive at ' + page.url(),
  );
const click = (sel) => page.locator(sel).click();
const shot = async (name) => {
  if (process.env.AG_CAPTURE)
    await page.screenshot({ path: path.join(process.env.AG_CAPTURE, name + '.png') });
};
const close = (s) => {
  s.closeAllConnections();
  s.close();
};
try {
  for (const prefix of ['/' + site.slug + '/', '/exercise-catalog/', '/']) {
    const built = files(
      {
        ...site,
        slug: prefix === '/' ? site.slug : prefix.slice(1, -1),
        target: prefix === '/' ? 'workers' : 'garden',
      },
      galleryAssets(site, assets),
    );
    const server = createServer((req, res) => {
      const name = req.url.slice(prefix.length) || 'index.html',
        key = name.includes('.') ? name : name + '.html';
      if (!req.url.startsWith(prefix) || !built.has(key)) {
        res.writeHead(404);
        return res.end();
      }
      res.setHeader(
        'content-type',
        key.endsWith('.js')
          ? 'text/javascript'
          : key.endsWith('.css')
            ? 'text/css'
            : key.endsWith('.webp')
              ? 'image/webp'
              : key.endsWith('.svg')
                ? 'image/svg+xml'
                : 'text/html; charset=utf-8',
      );
      res.end(built.get(key));
    });
    try {
      const start = (await listen(server)) + prefix;
      await page.goto(start);
      await expect(page.locator('.ladder-item:visible')).toHaveCount(14);
      await expect(page.locator('#measure')).toBeVisible();
      await noOverflow();
      if (prefix === '/') await shot('finder');
      await expect(page.locator('#model-list')).toHaveClass('gallery');
      await expect(page.locator('.materials')).toHaveCount(14);
      if (prefix === '/') {
        await page.evaluate(() => document.querySelector('#shortlist').scrollIntoView());
        await shot('gallery');
        await page.setViewportSize({ width: 375, height: 812 });
        await noOverflow();
        await page.evaluate(() => document.querySelector('#shortlist').scrollIntoView());
        await shot('gallery-mobile');
        await page.setViewportSize({ width: 1280, height: 910 });
      }
      await click('[data-layout=specs]');
      await expect(page.locator('.ladder-item .ceiling').first()).toBeVisible();
      await click('[data-layout=gallery]');
      await click('#owner-only');
      await expect(page.locator('.ladder-item:visible')).toHaveCount(3);
      await click('#owner-only');
      const journal = await page.request.get(await page.locator('#journal a').evaluate((a) => a.href));
      assert.equal((await journal.body()).subarray(0, 5).toString(), '%PDF-');
      await click('#measure > summary');
      await page.evaluate(() => {
        window.events = [];
        document.addEventListener('appgardn:demand', (e) => window.events.push(e.detail.step));
        document.addEventListener('click', (e) => {
          if (e.target.closest('a.listing')) e.preventDefault();
        });
      });
      await click('#example');
      const model = (name) => page.locator('.ladder-item').filter({ hasText: name });
      await expect(page.locator('.product-photo img')).toHaveCount(14);
      await model('Synergee').locator('.product-photo').click();
      await expect(page.locator('#photo-name')).toHaveText('Synergee Swedish Ladder');
      await expect(page.locator('#photo-viewer img')).toHaveJSProperty('complete', true);
      await page.keyboard.press('Escape');
      await expect(page.locator('#photo-viewer')).toBeHidden();
      await model('Rogue').locator('.read-feedback').click();
      await expect(model('Rogue').locator('.feedback')).toContainText('8 of 12 reviews read');
      await model('Rogue').locator('summary').click();
      await expect(model('BenchK 700')).toBeHidden();
      await expect(model('BenchK 221W')).toContainText('Meets the measurements');
      await expect(model('BenchK 221W')).toContainText('45.875″');
      await expect(model('BenchK 221W')).toContainText('94.5″');
      await expect(model('BenchK 221W')).not.toContainText('confirm series');
      await expect(page.locator('.room')).toHaveJSProperty('naturalWidth', 1536);
      await expect(model('Synergee')).toContainText('minimum ceiling unknown');
      await model('Synergee').locator('.listing').click();
      assert.deepEqual(await page.evaluate(() => window.events), []);
      await page.fill('[name=width]', '39');
      await click('.check-space');
      await click('#excluded');
      await expect(model('BenchK 700')).toContainText('98.5″');
      await expect(model('BenchK 221W')).toContainText('Pull-up bar needs 45.875″ width');
      await model('Synergee').locator('summary').click();
      await expect(model('Synergee').locator('textarea')).toHaveValue(/39″/);
      await expect(model('Synergee')).toContainText('24-inch stud spacing');
      await model('Synergee').locator('summary').click();
      await model('BenchK 700').locator('.listing').click();
      assert.ok(!(await page.evaluate(() => window.events)).includes('converted'));
      await model('Synergee').locator('.listing').click();
      assert.ok((await page.evaluate(() => window.events)).includes('converted'));
      await page.fill('[name=ceiling]', '98.5');
      await click('.check-space');
      await expect(model('BenchK 700')).toContainText('Meets the measurements');
      await click('[data-unit=cm]');
      await expect(page.locator('[name=width]')).toHaveValue('99.06');
      await page.fill('[name=ceiling]', '240');
      await page.fill('[name=width]', '116.4');
      await click('.check-space');
      await expect(model('BenchK 221W')).toContainText('Meets the measurements');
      await expect(model('BenchK 221W')).toContainText('240 cm');
      await click('#published-only');
      await expect(page.locator('.ladder-item:visible')).toHaveCount(1);
      await click('#published-only');
      await click('[data-unit=in]');
      await expect(model('BenchK 221W')).toBeVisible();
      await expect(model('BenchK 221W')).toContainText('Meets the measurements');
      await click('[type=reset]');
      await page.fill('[name=ceiling]', '98.5');
      await page.fill('[name=depth]', '20');
      await click('.check-space');
      await expect(model('The Beam Store 78 × 28')).toBeHidden();
      await page.fill('[name=depth]', '21');
      await click('.check-space');
      await expect(model('The Beam Store 78 × 28')).toBeVisible();
      await page.fill('[name=width]', '52');
      await page.fill('[name=depth]', '59');
      await page.selectOption('[name=mount]', 'Freestanding');
      await click('.check-space');
      await expect(page.locator('#found')).toHaveText('0 of 14 candidates');
      await page.fill('[name=depth]', '60');
      await click('.check-space');
      await expect(page.locator('#found')).toHaveText('1 of 14 candidates');
      await click('[type=reset]');
      await page.evaluate(() =>
        Promise.all(
          [...document.querySelectorAll('.product-photo img')].map((img) => {
            img.loading = 'eager';
            return img.decode();
          }),
        ),
      );
      await page.fill('[name=depth]', '18');
      await page.fill('[name=ceiling]', '86');
      await page.fill('[name=width]', '40');
      await click('.check-space');
      await expect(model('Synergee')).toBeHidden();
      await expect(model('GMWD')).toBeHidden();
      await expect(model('VitaBarre')).toContainText('optional backer board needs 47.5');
      await page.fill('[name=depth]', '19');
      await click('.check-space');
      await expect(model('Synergee')).toContainText('total depth unknown');
      await click('[type=reset]');
      if (prefix === '/') {
        await page.locator('#shortlist').scrollIntoViewIfNeeded();
        await page.evaluate(() => document.querySelector('#shortlist').scrollIntoView());
        await shot('specs');
      }
      await page.selectOption('#sort-ladders', 'price');
      await expect(page.locator('.ladder-item').first()).toContainText('Synergee');
      await page.fill('[name=budget]', '200');
      await click('.check-space');
      await expect(model('MoveStrong')).toContainText('price unknown');
      await expect(model('BenchK 700')).toBeHidden();
      await click('[type=reset]');
      await model('Synergee').locator('input').check();
      await model('BenchK 700').locator('input').check();
      await expect(page.locator('#compare-panel table')).toContainText('98.5″');
      await page.setViewportSize({ width: 375, height: 812 });
      await noOverflow();
      await click('[type=reset]');
      await page.evaluate(() => scrollTo(0, 0));
      if (prefix === '/') {
        await shot('phone');
        await page.locator('.installation summary').first().click();
        await noOverflow();
        await page.evaluate(() => document.querySelector('#shortlist').scrollIntoView());
        await shot('mobile-specs');
      }
      await page.locator('#library .card').filter({ hasText: '8-foot' }).click();
      await page.reload();
      await expect(page.locator('article h1')).toContainText('8-foot');
      assert.ok(page.url().startsWith(start));
      await noOverflow();
      await click('article a[href$="#finder"]');
      await expect(page.locator('#measure')).toBeVisible();
      await page.setViewportSize({ width: 1280, height: 910 });
    } finally {
      close(server);
    }
  }
  await page.goto(origin + '/draft/' + site.slug + '/');
  await expect(page.locator('.room')).toHaveJSProperty('naturalWidth', 1536);
  await expect(page.locator('.caution')).toHaveCount(2);
  await expect(page.locator('.card')).toHaveCount(4);
  await page.goto(origin + '/?site=' + site.slug);
  await expect(page.frameLocator('iframe').locator('#measure')).toBeVisible();
  await page.getByRole('button', { name: 'Pages', exact: true }).click();
  await click('#catalog');
  await expect(page.locator('dialog textarea')).toContainText('BenchK 700');
  await page.goto(origin + '/discover.html');
  await page.fill('#search', 'ceramic repair');
  await click('#expand');
  await page.fill('#title', 'Ceramic Repair Guide');
  await page.fill('#gap', 'Choose repair methods for ceramic shapes.');
  await page.fill('#hypothesis', 'Visitors who compare methods will open a guide.');
  await click('#save');
  await expect(page.locator('#opportunity')).toContainText('Choose repair methods');
  await click('#missingVolume');
  await expect(page.locator('#batch [name=input]')).toHaveValue(/ceramic repair/);
  await click('#batch button[type=submit], #batch button:not([type])');
  await expect(page.locator('#estimate')).toContainText('new API calls');
  if (process.env.AG_LOCAL_ORIGIN) {
    const url = process.env.AG_LOCAL_ORIGIN;
    await page.goto(url + '/draft/' + site.slug + '/');
    await expect(page.locator('.room')).toHaveJSProperty('naturalWidth', 1536);
    await expect(page.locator('.ladder-item:visible')).toHaveCount(14);
    await page.goto(url + '/discover.html?site=' + site.slug);
    await expect(page.locator('#analysis')).toContainText('12 rankings checked');
    await expect(page.locator('#analysis')).toContainText('135 distinct');
    await click('#results summary');
    await expect(page.locator('#rivals')).toContainText('Linking domains · page 0 / site 57');
    await click('#results summary');
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot('discovery');
    await page.setViewportSize({ width: 375, height: 812 });
    await noOverflow();
    await page.goto(url + '/demand.html?site=' + site.slug + '#lab');
    await expect(page.locator('#opportunity')).toContainText('All 12');
    await noOverflow();
    await page.goto(url + '/discover.html?study=minimalist-home-gym');
    await expect(page.locator('#analysis')).toContainText('21 rankings checked');
    await expect(page.locator('#keywords tr')).toHaveCount(21);
    await expect(page.locator('#keywords')).toContainText('Grouped with “home gym setup”');
    await noOverflow();
  }
  if (process.env.AG_OFFLINE) {
    await page.goto(pathToFileURL(path.resolve(process.env.AG_OFFLINE)).href);
    await expect(page.locator('#journal a')).toHaveAttribute(
      'href',
      /^data:application\/pdf;base64,JVBER/,
    );
    await click('#measure > summary');
    await click('#example');
    await expect(page.locator('#found')).toContainText('candidates');
    await page.locator('#library .card').filter({ hasText: '8-foot' }).click();
    await page.reload();
    await expect(page.locator('article:visible h1')).toContainText('8-foot');
    await click('article:visible a[href="#finder"]');
    await expect(page.locator('#measure')).toBeVisible();
    await noOverflow();
  }
  assert.deepEqual(errors, []);
  console.log(
    'PASS ladder · 3 URL bases, room checks, exclusions, comparison, guide refresh, editor and local discovery',
  );
} finally {
  await browser.close();
  close(local);
  await rm(dir, { recursive: true, force: true });
}
