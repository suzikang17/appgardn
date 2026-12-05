import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { validateManifest, rootUrlViolations } from './namespace.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
let errors = 0;
const apps = await readdir(path.join(root, 'apps'), { withFileTypes: true }).catch(error => {
  if (error.code === 'ENOENT') return [];
  throw error;
});
for (const app of apps.filter(entry => entry.isDirectory())) {
  const dir = path.join(root, 'apps', app.name);
  try {
    const manifest = validateManifest(JSON.parse(await readFile(path.join(dir, 'appgardn.json'), 'utf8')));
    if (app.name !== `${manifest.namespace}-${manifest.app}`) throw new Error('Folder must match namespace-app');
    // The starter config is deliberately small and shared by reference.
    const config = await readFile(path.join(dir, 'vite.config.ts'), 'utf8');
    if (!config.includes('base: basePath(manifest, process.env.APPGARDN_BASE_PATH)')) {
      throw new Error('Vite base must be derived from the app manifest');
    }
    async function inspect(folder) {
      for (const entry of await readdir(folder, { withFileTypes: true })) {
        const file = path.join(folder, entry.name);
        if (entry.isDirectory()) await inspect(file);
        else if (/\.(?:[cm]?[jt]sx?|css|html)$/.test(entry.name)) {
          for (const violation of rootUrlViolations(await readFile(file, 'utf8'))) {
            console.error(`${path.relative(root, file)}:${violation.line}: origin-root URL ${violation.text}; use appUrl() or imported assets`);
            errors++;
          }
        }
      }
    }
    await inspect(path.join(dir, 'src'));
    const entryHtml = (await readFile(path.join(dir, 'index.html'), 'utf8'))
      .replace('<script type="module" src="/src/main.tsx"></script>', '');
    for (const violation of rootUrlViolations(entryHtml)) {
      console.error(`${app.name}/index.html:${violation.line}: origin-root URL ${violation.text}`);
      errors++;
    }
    try { await inspect(path.join(dir, 'public')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  } catch (error) { console.error(`${app.name}: ${error.message}`); errors++; }
}
if (errors) process.exitCode = 1;
else console.log(`Namespace checks passed (${apps.length} app directories).`);
