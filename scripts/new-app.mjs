import { cp, mkdir, readFile, writeFile, readdir, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { validateManifest } from './namespace.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const [namespace, app, ...extra] = process.argv.slice(2);
const manifest = { namespace, app, framework: 'react-vite', proxyMode: 'default' };
try {
  if (extra.length) throw new Error('Usage: npm run new:app -- <namespace> <app>');
  validateManifest(manifest);
  const target = path.join(root, 'apps', `${namespace}-${app}`);
  try { await access(target); throw new Error(`Already exists: ${target}`); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  await mkdir(path.dirname(target), { recursive: true });
  await cp(path.join(root, 'templates/react-vite'), target, { recursive: true });
  async function replace(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) await replace(file);
      else await writeFile(file, (await readFile(file, 'utf8')).replaceAll('__NAMESPACE__', namespace).replaceAll('__APP__', app));
    }
  }
  await replace(target);
  await writeFile(path.join(target, 'appgardn.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Created apps/${namespace}-${app}\nRun npm install, then npm run dev -w @appgardn/${namespace}-${app}\nGarden URL: https://${namespace}.appgardn.com/${app}/`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
