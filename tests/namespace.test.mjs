import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transpileModule } from 'typescript';
import { basePath, validateManifest, rootUrlViolations } from '../scripts/namespace.mjs';
const manifest = { namespace: 'sk', app: 'habits', framework: 'react-vite', proxyMode: 'default' };
test('manifest produces portable paths and rejects ambiguous overrides', () => {
  assert.equal(basePath(manifest), '/habits/');
  assert.equal(basePath(manifest, '/'), '/');
  assert.throws(() => basePath(manifest, '/other/'));
  for (const app of ['../escape', 'Bad', 'a/b', '-app', 'app--name', '', null]) {
    assert.throws(() => validateManifest({ ...manifest, app }));
  }
  assert.throws(() => validateManifest({ ...manifest, namespace: 'api' }));
  assert.throws(() => validateManifest({ ...manifest, proxyMode: 'basepath' }));
});
test('scanner catches common namespace escapes while permitting explicit external links', () => {
  for (const source of [`fetch('/api/items')`, '<a href="/details">', '<img src={"/logo.png"}/>', 'background:url(/image.png)', `navigator.serviceWorker.register('/sw.js')`, `location.href = '/login'`]) {
    assert.ok(rootUrlViolations(source).length > 0, source);
  }
  assert.equal(rootUrlViolations(`fetch(appUrl('api/items')); <a href="https://example.com">`).length, 0);
});
test('URL helper stays inside the app and works after a standalone rebuild', async () => {
  const source = await readFile(new URL('../templates/react-vite/src/urls.ts', import.meta.url), 'utf8');
  for (const base of ['/habits/', '/renamed/', '/']) {
    const js = transpileModule(source.replaceAll('import.meta.env.BASE_URL', JSON.stringify(base)), { compilerOptions: { module: 99, target: 9 } }).outputText;
    const { appUrl, storageKey } = await import(`data:text/javascript,${encodeURIComponent(js)}`);
    assert.equal(appUrl('details?view=all#top'), `${base}details?view=all#top`);
    assert.equal(appUrl(), base);
    assert.ok(storageKey('draft').startsWith(base));
    for (const invalid of ['/api', '//evil.test', 'https://evil.test', '\\evil.test']) assert.throws(() => appUrl(invalid));
    if (base !== '/') {
      for (const invalid of ['../escape', '%2e%2e/escape']) assert.throws(() => appUrl(invalid));
    }
  }
});
