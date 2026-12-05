import { chromium } from '@playwright/test';
import { build } from 'vite';
import { createServer } from 'node:http';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('../', import.meta.url));
const workerSource = await readFile(path.join(root, 'src/worker.js'), 'utf8');
const worker = (await import(`data:text/javascript,${encodeURIComponent(workerSource)}`)).default;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
async function listen(handler) {
  const server = createServer(handler);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}
async function close(server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
await mkdir(path.join(root, '.namespace-smoke'), { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const apps = (await readdir(path.join(root, 'apps'), { withFileTypes: true })).filter(x => x.isDirectory());
  for (const app of apps) {
    const scratch = await mkdtemp(path.join(root, '.namespace-smoke', 'app-'));
    try {
      await cp(path.join(root, 'apps', app.name), scratch, { recursive: true, filter: file => !['node_modules', 'dist'].includes(path.basename(file)) });
      const manifest = JSON.parse(await readFile(path.join(scratch, 'appgardn.json'), 'utf8'));
      for (const variant of [manifest.app, 'renamed-smoke', null]) {
        const next = { ...manifest, app: variant ?? manifest.app };
        await writeFile(path.join(scratch, 'appgardn.json'), JSON.stringify(next));
        const prefix = variant ? `/${variant}/` : '/';
        // Run the real generated Vite config; standalone override is restored after build.
        const previous = process.env.APPGARDN_BASE_PATH;
        try {
          if (variant === null) process.env.APPGARDN_BASE_PATH = '/';
          else delete process.env.APPGARDN_BASE_PATH;
          await build({ root: scratch, configFile: path.join(scratch, 'vite.config.ts'), logLevel: 'error' });
        } finally {
          if (previous === undefined) delete process.env.APPGARDN_BASE_PATH;
          else process.env.APPGARDN_BASE_PATH = previous;
        }
        const upstream = await listen(async (req, res) => {
          try {
            const pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname);
            const file = path.resolve(scratch, 'dist', '.' + pathname);
            if (!file.startsWith(path.join(scratch, 'dist') + path.sep)) throw new Error('Use SPA index');
            const body = await readFile(file);
            res.setHeader('Content-Type', mime[path.extname(file)] ?? 'application/octet-stream');
            res.end(body);
          } catch {
            res.setHeader('Content-Type', 'text/html');
            res.end(await readFile(path.join(scratch, 'dist/index.html')));
          }
        });
        let gateway;
        const context = await browser.newContext();
        try {
          const routeReads = [];
          if (variant) gateway = await listen(async (req, res) => {
            try {
              const response = await worker.fetch(new Request(`http://${req.headers.host}${req.url}`), {
                ROUTES: { get: async key => { routeReads.push(key); return key === `127/${variant}` ? upstream.origin : null; } },
              });
              res.writeHead(response.status, Object.fromEntries(response.headers));
              res.end(Buffer.from(await response.arrayBuffer()));
            } catch (error) { res.statusCode = 500; res.end(String(error)); }
          });
          const origin = gateway?.origin ?? upstream.origin;
          const page = await context.newPage();
          const errors = [];
          page.on('pageerror', error => errors.push(error.message));
          page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
          await page.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.origin === origin && !url.pathname.startsWith(prefix)) errors.push(`Escaped prefix: ${url.pathname}`);
            await route.continue();
          });
          const { default: smoke } = await import(pathToFileURL(path.join(scratch, 'smoke.mjs')).href);
          await smoke({ page, origin, prefix });
          assert.deepEqual(errors, []);
          if (variant) assert.ok(routeReads.every(key => key === `127/${variant}` || key === `127/${variant}:mode`), `Unexpected fallback reads: ${routeReads}`);
          console.log(`PASS ${app.name} at ${prefix}: app smoke flow and namespace isolation`);
        } finally {
          await context.close();
          if (gateway) await close(gateway.server);
          await close(upstream.server);
        }
      }
    } finally { await rm(scratch, { recursive: true, force: true }); }
  }
} finally { await browser.close(); }
