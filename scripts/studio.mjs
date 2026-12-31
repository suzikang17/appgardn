import { scan, saveExperiment } from './research/discover.mjs';
import { pilotInput } from './research/pilot.mjs';
import { blank } from '../studio/model.mjs';
import { collect, records } from './research/lab.mjs';
import { readPlan, changePlan, persist } from './sites/demand.mjs';
import { domainInventory } from './sites/account.mjs';
import { checkDomain } from './sites/domains.mjs';
import { experiment } from './sites/history.mjs';
import { generate } from './sites/generate.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { files } from '../studio/render.mjs';
import { address, validate } from '../studio/model.mjs';
import { assets, root, dataDir, save, load, list, deploy, build, sitePath } from './sites/build.mjs';
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.xml': 'application/xml',
};
const ui = [
  'discover.html',
  'discover.mjs',
  'discover.css',
  'ideas.html',
  'ideas.js',
  'ideas.css',
  'lab.mjs',
  'lab.css',
  'demand.html',
  'demand.css',
  'demand.mjs',
  'demand-model.mjs',
  'market.mjs',
  'market-view.mjs',
  'experiments.html',
  'experiments.css',
  'experiments.mjs',
  'search-report.mjs',
  'index.html',
  'studio.css',
  'studio.mjs',
  'model.mjs',
  'art.mjs',
  'render.mjs',
  'finder.mjs',
  'ladder.mjs',
];
export function studio(dir = dataDir, release = deploy, creator = generate) {
  const plans = dir === dataDir ? path.join(root, '.appgardn/demand') : path.join(dir, '.demand');
  const researchDir = dir === dataDir ? undefined : path.join(dir, '.research');
  const previews = new Map();
  let busy = false;
  return createServer(async (req, res) => {
    const host = '127.0.0.1:' + res.socket.localPort;
    function send(status, body, file = '') {
      res.writeHead(status, {
        'Content-Type': (mime[path.extname(file)] || 'application/json') + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy':
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
      });
      res.end(file ? body : JSON.stringify(body));
    }
    try {
      if (req.headers.host !== host) return send(403, { error: 'Open the local Studio URL.' });
      const route = new URL(req.url, 'http://' + host).pathname;
      if (req.method === 'GET') {
        if (route === '/api/discover') {
          const sites = await Promise.all(
            (await list(dir))
              .filter((s) => !s.error)
              .map(async (site) => {
                const { rev, opportunity, hypothesis } = await readPlan(site, plans);
                return { slug: site.slug, name: site.name, rev, opportunity, hypothesis };
              }),
          );
          const studies =
            dir === dataDir
              ? JSON.parse(await readFile(path.join(root, 'research/shortlists.json'), 'utf8'))
              : [];
          return send(200, { sites, studies, rows: scan(await records(researchDir)) });
        }
        if (route === '/api/ideas') {
          const file =
            dir === dataDir ? path.join(root, '.appgardn/ideas/board.json') : path.join(dir, '.ideas.json');
          try {
            return send(200, JSON.parse(await readFile(file, 'utf8')));
          } catch (e) {
            if (e.code === 'ENOENT') return send(200, { ideas: [] });
            throw e;
          }
        }
        if (route.startsWith('/api/demand/')) {
          const s = await load(route.slice('/api/demand/'.length), dir);
          return send(200, {
            name: s.name,
            finder: !!s.finder,
            ladder: !!s.ladder,
            pages: s.pages.length,
            cta: !!(s.cta && s.link),
            plan: await readPlan(s, plans),
          });
        }
        const draft = route.match(/^\/draft\/([a-z0-9-]+)\/([a-z0-9.-]*)$/);
        if (draft) {
          const s = await load(draft[1], dir);
          const snapshot = files(s, assets, '/draft/' + s.slug + '/');
          const name = draft[2] || 'index.html',
            key = name.includes('.') ? name : name + '.html';
          if (!snapshot.has(key)) return send(404, snapshot.get('404.html'), '404.html');
          return send(200, snapshot.get(key), key);
        }
        if (route === '/api/experiments')
          return send(
            200,
            await Promise.all(
              (await list(dir))
                .filter((s) => !s.error)
                .map(async (s) => {
                  const plan = await readPlan(s, plans);
                  return {
                    ...(await experiment(s, assets)),
                    pilot: {
                      sessions: plan.sessions.length,
                      visits: plan.reports.at(-1)?.visits,
                      decision: plan.decisions.at(-1)?.choice,
                    },
                  };
                }),
            ),
          );
        if (route === '/api/sites') return send(200, await list(dir));
        const file = route === '/' ? 'index.html' : route.slice(1);
        if (
          file === 'sites/scandinavian-fit/nordic.mjs' ||
          file === 'sites/scandinavian-fit/collection.mjs' ||
          file === 'studio/ladder.mjs'
        )
          return send(200, await readFile(path.join(root, file)), file);
        if (ui.includes(file)) return send(200, await readFile(path.join(root, 'studio', file)), file);
        const match = route.match(/^\/preview\/([a-f0-9-]+)\/([a-z0-9.-]*)$/);
        if (match) {
          const snapshot = previews.get(match[1]);
          if (!snapshot) return send(404, 'Preview expired. Refresh the editor.', 'error.txt');
          const name = match[2] || 'index.html';
          const key = name.includes('.') ? name : name + '.html';
          if (!snapshot.has(key)) return send(404, snapshot.get('404.html'), '404.html');
          return send(200, snapshot.get(key), key);
        }
      }
      if (
        req.method !== 'POST' ||
        req.headers.origin !== 'http://' + host ||
        req.headers['content-type'] !== 'application/json'
      )
        return send(403, { error: 'Open Studio locally.' });
      let body = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 4000000) throw Error('Draft exceeds the 4 MB editor limit.');
      }
      const payload = JSON.parse(body);
      if (route === '/api/pilot-input') return send(200, pilotInput(payload.sources));
      if (route === '/api/discover') {
        if (busy) throw Error('Save in progress. Try again shortly.');
        busy = true;
        try {
          const { slug, name, terms, gap, hypothesis, sources, rev } = payload;
          const site = slug ? await load(slug, dir) : blank(name.trim());
          validate(site);
          const archive = await records(researchDir);
          if (!slug) {
            if (
              !Array.isArray(terms) ||
              !terms.length ||
              terms.length > 60 ||
              terms.some((t) => typeof t !== 'string' || t.length > 80 || !t.trim()) ||
              !hypothesis.trim() ||
              hypothesis.length > 1000 ||
              !gap.trim() ||
              gap.length > 1000
            )
              throw Error('Enter valid keywords and a test.');
            if (sources?.length) pilotInput(sources);
            if ((await readPlan(site, plans)).rev)
              throw Error('This experiment already has research. Choose a new name.');
            await save(site, undefined, dir);
          }
          const plan = await saveExperiment(site, plans, archive, {
            terms,
            gap,
            hypothesis,
            sources,
            rev,
          });
          return send(200, { slug: site.slug, rev: plan.rev });
        } finally {
          busy = false;
        }
      }
      if (route === '/api/research') {
        if (busy) throw Error('Save in progress. Try again shortly.');
        busy = true;
        try {
          const site = await load(payload.slug, dir);
          const previous = await readPlan(site, plans);
          if (payload.rev !== previous.rev)
            throw Error('Another tab changed this test. Reload before continuing.');
          const result = await collect(
            previous,
            payload,
            dir === dataDir ? undefined : path.join(dir, '.research'),
            dir === dataDir
              ? undefined
              : async () => {
                  throw Error('Paid calls disabled in tests.');
                },
          );
          if (result.plan) await persist(site, plans, result.plan);
          return send(200, result);
        } finally {
          busy = false;
        }
      }
      if (route === '/api/demand') {
        if (busy) throw Error('Save in progress. Try again shortly.');
        busy = true;
        try {
          return send(200, await changePlan(await load(payload.slug, dir), plans, payload));
        } finally {
          busy = false;
        }
      }
      const { site, previous, id, confirm, kind } = payload;
      if (route === '/api/zones') {
        validate({ ...site, target: 'workers', domain: '' });
        const { zones } = await domainInventory(site.account);
        return send(200, { zones: zones.filter((z) => z.name !== 'appgardn.com') });
      }
      validate(site);
      if (route === '/api/domain') return send(200, { message: await checkDomain(site) });
      if (route === '/api/preview') {
        const key = previews.has(id) ? id : crypto.randomUUID();
        const prefix = '/preview/' + key + '/';
        previews.delete(key);
        previews.set(key, files(site, assets, prefix));
        while (previews.size > 8) previews.delete(previews.keys().next().value);
        return send(200, { id: key, url: prefix });
      }
      if (busy) throw Error('Another save or release is in progress. Try again shortly.');
      busy = true;
      try {
        if (route === '/api/generate') {
          if (kind === 'guide' && confirm !== 'generate-guide') throw Error('Confirm API usage first.');
          if ((await list(dir)).some((s) => s.slug === site.slug))
            throw Error('That site already exists. Use another slug.');
          const draft = await creator(site, kind);
          await save(draft, undefined, dir);
          return send(200, { site: draft });
        }
        if (route === '/api/save') {
          await save(site, previous, dir);
          return send(200, { message: 'Saved to sites/' + path.relative(dir, sitePath(site.slug, dir)) });
        }
        if (['/api/build', '/api/check', '/api/publish'].includes(route)) {
          if (JSON.stringify(await load(site.slug, dir)) !== JSON.stringify(site))
            throw Error('Save the latest edits first.');
          if (route === '/api/build') {
            await build(site);
            return send(200, { message: 'Built dist/sites/' + site.slug + '/dist/' });
          }
          const live = route === '/api/publish';
          if (live && confirm !== address(site).url) throw Error('Confirm the exact publishing address.');
          return send(200, { message: await release(site, !live) });
        }
        return send(404, { error: 'Unknown action.' });
      } finally {
        busy = false;
      }
    } catch (e) {
      send(400, { error: e.message });
    }
  });
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = studio();
  server.on('error', (error) => {
    console.error(
      error.code === 'EADDRINUSE' ? 'This port is in use. Set PORT to another number.' : error.message,
    );
    process.exitCode = 1;
  });
  server.listen(Number(process.env.PORT || 4317), '127.0.0.1', () =>
    console.log('Appgardn Studio  http://127.0.0.1:' + server.address().port + '/'),
  );
}
