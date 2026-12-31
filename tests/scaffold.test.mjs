import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
test('scaffolding uses identity consistently, refuses overwrite and rejects traversal', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'appgardn-scaffold-'));
  try {
    await cp(path.join(root, 'scripts'), path.join(dir, 'scripts'), { recursive: true });
    await cp(path.join(root, 'templates'), path.join(dir, 'templates'), { recursive: true });
    const run = (...args) => spawnSync(process.execPath, [path.join(dir, 'scripts/new-app.mjs'), ...args], { encoding: 'utf8' });
    const created = run('sk', 'habits');
    assert.equal(created.status, 0, created.stderr);
    const appDir = path.join(dir, 'apps/sk-habits');
    const manifest = JSON.parse(await readFile(path.join(appDir, 'appgardn.json'), 'utf8'));
    assert.equal(manifest.app, 'habits');
    assert.equal(manifest.namespace, 'sk');
    assert.equal(JSON.parse(await readFile(path.join(appDir, 'wrangler.jsonc'), 'utf8')).name, 'sk-habits');
    assert.ok((await readFile(path.join(appDir, 'src/main.tsx'), 'utf8')).includes('<h1>habits</h1>'));
    const before = await readFile(path.join(appDir, 'appgardn.json'), 'utf8');
    assert.notEqual(run('sk', 'habits').status, 0);
    assert.equal(await readFile(path.join(appDir, 'appgardn.json'), 'utf8'), before);
    assert.notEqual(run('../outside', 'habits').status, 0);
    assert.notEqual(run('sk', '../outside').status, 0);
    assert.notEqual(run('a'.repeat(39), 'b'.repeat(39)).status, 0);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
