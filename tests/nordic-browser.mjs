import { chromium, expect } from '@playwright/test';
import { createServer } from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import { load, assets } from '../scripts/sites/build.mjs';
import { files } from '../studio/render.mjs';
const site = await load('scandinavian-fit');
const listen = async (s) => {
  await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve));
  return 'http://127.0.0.1:' + s.address().port;
};
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1280, height: 910 } });
page.setDefaultTimeout(6000);
await page.addInitScript(() => {
  window.traffic = [];
  document.addEventListener('scandinavian:traffic', (e) => window.traffic.push(e.detail.action));
});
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
  for (const prefix of ['/' + site.slug + '/', '/new-fitness/', '/']) {
    const built = files(
      {
        ...site,
        slug: prefix === '/' ? site.slug : prefix.slice(1, -1),
        target: prefix === '/' ? 'workers' : 'garden',
      },
      assets,
    );
    const server = createServer((req, res) => {
      const name = req.url.split('?')[0].slice(prefix.length) || 'index.html',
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
      await page.setViewportSize({ width: 1280, height: 910 });
      await page.goto(start);
      await expect(page.locator('#home h1')).toContainText(/A home you\s*can move in/);
      await expect(page.locator('img.room')).toHaveJSProperty('complete', true);
      assert.ok(await page.locator('img.room').evaluate((img) => img.naturalWidth > 0));
      if (prefix === '/') await shot('nordic-home');
      await click('#index a:first-child');
      await expect(page.locator('.ladder-item')).toHaveCount(14);
      await expect(page.locator('#measure')).toBeVisible();
      await expect(page.locator('#measure')).toHaveJSProperty('open', false);
      await click('header .find-link');
      await expect(page.locator('#measure form')).toBeVisible();
      await click('#measure > summary');
      await expect(page.locator('#view-mode')).toBeVisible();
      await expect(page.locator('#model-list')).not.toHaveClass('gallery');
      await click('[data-layout="gallery"]');
      await expect(page.locator('#model-list')).toHaveClass('gallery');
      await click('[data-layout="specs"]');
      await expect(page.locator('#model-list .ceiling').first()).toBeVisible();
      await click('[data-layout="gallery"]');
      await click('.model h3 a[href$="item-benchk-700"]');
      await page.reload();
      await expect(page.locator('h1')).toHaveText('BenchK 700');
      await expect(page.locator('[data-retailer]')).toHaveAttribute('href', site.ladder.products[0].url);
      await page.evaluate(() => {
        window.events = [];
        document.addEventListener('scandinavian:catalog', (e) => window.events.push(e.detail));
        document.querySelector('[data-retailer]').addEventListener('click', (e) => e.preventDefault());
      });
      await click('[data-retailer]');
      const events = await page.evaluate(() => window.events);
      assert.equal(events.length, 1);
      assert.equal(events[0].product, 'item-benchk-700');
      await page.goto(start);
      await page.fill('#quick-fit [name=ceiling]', '96');
      await page.fill('#quick-fit [name=width]', '48');
      await click('#quick-fit button');
      await expect(page.locator('#found')).toHaveText('1 model meets your checks');
      await expect(page.locator('.ladder-item:visible')).toHaveCount(1);
      await expect(page.locator('.ladder-item:visible')).toContainText('221W');
      assert.deepEqual(await page.evaluate(() => window.traffic), ['view', 'room_check']);
      await click('#unverified');
      await expect(page.locator('.ladder-item:visible')).toHaveCount(12);
      await click('#excluded');
      await expect(page.locator('.ladder-item:visible')).toHaveCount(14);
      await click('#measure button[type=reset]');
      await expect(page.locator('#found')).toHaveText('All 14 models');
      await page.selectOption('#sort-ladders', 'price');
      await click('header a[href$="equipment"]');
      await click('.directory a[href$="home-gym-budget"]');
      await page.locator('#kit-0').press('ArrowDown');
      await page.selectOption('#kit-0', '2');
      await page.selectOption('#kit-1', '1');
      await page.selectOption('#kit-2', '0');
      await expect(page.locator('#kit output')).toHaveText('$219.94 + €69.90');
      await page.selectOption('#kit-0', '8');
      await expect(page.locator('#kit output')).toContainText('1 to confirm');
      assert.deepEqual(await page.evaluate(() => window.traffic), ['view', 'budget_use']);
      await click('#clear-kit');
      await expect(page.locator('#kit output')).toHaveText('Choose an item');
      await click('header a[href$="equipment"]');
      await click('.equipment a:nth-child(2)');
      await page.reload();
      await expect(page.locator('.gear section')).toHaveCount(3);
      if (prefix === '/') await shot('nordic-rings');
      await page.goto(start + 'wooden-parallettes');
      await expect(page.locator('.gear img')).toHaveCount(0);
      await click('.size-toggle');
      await expect(page.locator('.size').first()).toHaveText('9.4 × 6.3 × 3.9 in');
      await click('.size-toggle');
      await expect(page.locator('.size').first()).toHaveText('24 × 16 × 10 cm');
      await click('header a[href$="movement"]');
      await page.selectOption('#sets', '2');
      await page.selectOption('#amount', '6');
      await expect(page.locator('#readout')).toContainText('12 reps');
      await page.selectOption('#unit', 'side');
      await expect(page.locator('#readout')).toContainText('24 reps');
      await page.selectOption('#unit', 'seconds');
      await expect(page.locator('#readout')).toContainText('12 seconds');
      await page.selectOption('#unit', 'reps');
      await click('#to-cards');
      await expect(page.locator('#pick')).toBeVisible();
      await expect(page.locator('.sheet:visible')).toHaveCount(1);
      await expect(page.locator('.sheet:visible .count')).toHaveText('2 × 6');
      await page.selectOption('#pick', 'wall-press-up');
      await expect(page.locator('.sheet:visible h3')).toHaveText('Wall press-up');
      await page.emulateMedia({ media: 'print' });
      await expect(page.locator('.sheet:visible')).toHaveCount(1);
      await page.emulateMedia({ media: 'screen' });
      const pdf = await page.request.get(start + 'ladder.journal.pdf');
      assert.equal((await pdf.body()).subarray(0, 5).toString(), '%PDF-');
      await page.setViewportSize({ width: 375, height: 800 });
      for (const slug of [
        '',
        ...[...built.keys()]
          .filter((x) => x.endsWith('.html') && !['404.html', 'index.html'].includes(x))
          .map((x) => x.slice(0, -5)),
      ]) {
        const res = await page.goto(start + slug);
        assert.equal(res.status(), 200);
        await expect(page.locator('h1')).toHaveCount(1);
        await noOverflow();
        if (prefix === '/' && ['', 'equipment', 'movement', 'swedish-ladders', 'journal'].includes(slug))
          await shot('mobile-nordic-' + (slug || 'home'));
        const broken = await page.evaluate(
          (prefix) =>
            [...document.querySelectorAll('[href],[src]')]
              .map((el) => el.href || el.src)
              .filter(
                (x) =>
                  typeof x === 'string' &&
                  x.startsWith(location.origin) &&
                  !x.startsWith(location.origin + prefix),
              ),
          prefix,
        );
        assert.deepEqual(broken, []);
      }
      console.log('Passed', prefix);
    } finally {
      close(server);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
