import { clickWorker } from '../../sites/scandinavian-fit/clicks.mjs';
import { readFile, mkdir, writeFile, readdir, rename, mkdtemp, rm } from 'node:fs/promises';
import { lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { validate, address, validSlug } from '../../studio/model.mjs';
import { resolveAccount } from './account.mjs';
import { checkDomain, redirectModule } from './domains.mjs';
import { recordLaunch } from './history.mjs';
import { files } from '../../studio/render.mjs';
export const root = fileURLToPath(new URL('../../', import.meta.url));
export const dataDir = path.join(root, 'sites');
const scandinavianDir = path.join(dataDir, 'scandinavian-fit');
const studioDir = path.join(root, 'studio');
const siteAssets = [
  'nordic.room.webp',
  'nordic.office.webp',
  'nordic.bedroom.webp',
  'nordic.studio.webp',
  'nordic.css',
  'nordic.js',
  ...(await readdir(scandinavianDir)).filter((name) => /^nordic\.item-[a-z0-9-]+\.webp$/.test(name)),
];
export const assets = Object.fromEntries(
  await Promise.all(
    [
      'ladder.journal.pdf',
      ...siteAssets,
      ...(await readdir(studioDir))
        .filter((file) => /^(?:ladder(?:\.[a-z0-9-]+)?|nordic\.(?:rogue|benchk|review-item-[a-z0-9-]+))\.webp$/.test(file))
        .sort(),
      'style.css',
      'explore.js',
      'fit.css',
      'fit.js',
      'signals.js',
      'ladder.js',
      'ladder.css',
    ].map(async (name) => [
      name,
      await readFile(
        path.join(siteAssets.includes(name) ? scandinavianDir : studioDir, name),
        /\.(webp|pdf)$/.test(name) ? null : 'utf8',
      ),
    ]),
  ),
);
export function sitePath(slug, dir = dataDir) {
  if (!validSlug(slug)) throw Error('Invalid site slug.');
  const flat = path.join(dir, slug + '.json');
  const folder = path.join(dir, slug);
  const nested = path.join(folder, 'site.json');
  if (!lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) return flat;
  const entry = lstatSync(nested, { throwIfNoEntry: false });
  if (!entry) return flat;
  if (!entry.isFile()) throw Error('Expected a regular site.json file.');
  if (lstatSync(flat, { throwIfNoEntry: false })) throw Error('Duplicate site definition for ' + slug);
  return nested;
}
export async function load(slug, dir = dataDir) {
  const site = validate(JSON.parse(await readFile(sitePath(slug, dir), 'utf8')));
  if (site.slug !== slug) throw Error('Site slug and filename must match.');
  return site;
}
export async function list(dir = dataDir) {
  await mkdir(dir, { recursive: true });
  const slugs = new Set();
  for (const item of await readdir(dir, { withFileTypes: true })) {
    if (item.isFile() && item.name.endsWith('.json')) slugs.add(item.name.slice(0, -5));
    if (
      item.isDirectory() &&
      validSlug(item.name) &&
      lstatSync(path.join(dir, item.name, 'site.json'), { throwIfNoEntry: false })
    )
      slugs.add(item.name);
  }
  return Promise.all(
    [...slugs].sort().map(async (slug) => {
      try {
        return await load(slug, dir);
      } catch (e) {
        return { slug, error: e.message };
      }
    }),
  );
}
export async function save(s, previous, dir = dataDir) {
  validate(s);
  const dest = sitePath(s.slug, dir);
  const body = JSON.stringify(s, null, 2) + '\n';
  await mkdir(dir, { recursive: true });
  if (previous === undefined) {
    try {
      await writeFile(dest, body, { flag: 'wx' });
    } catch (e) {
      if (e.code === 'EEXIST') throw Error('That site already exists. Choose another slug.');
      throw e;
    }
  } else {
    if (JSON.stringify(await load(s.slug, dir)) !== JSON.stringify(previous))
      throw Error('This site changed on disk. Reload before saving.');
    const temp = dest + '.' + crypto.randomUUID();
    await writeFile(temp, body, { flag: 'wx' });
    await rename(temp, dest);
  }
}
export function config(s) {
  const { worker, upstream } = address(s);
  const legacy = s.target === 'domain' && s.redirectWorkers === true;
  const www = s.target === 'domain' && s.redirectWww === true;
  const clicks = !!s.nordic && s.target === 'domain' && s.domain === 'scandinavian.fit';
  const redirect = legacy || www || clicks;
  return {
    name: worker,
    compatibility_date: '2026-12-01',
    workers_dev: s.target !== 'domain' || legacy,
    ...(redirect
      ? {
          main: clicks ? 'catalog.mjs' : 'redirect.mjs',
          ...(clicks
            ? { analytics_engine_datasets: [
                { binding: 'CATALOG', dataset: 'scandinavian_fit_clicks' },
                { binding: 'TRAFFIC', dataset: 'scandinavian_fit_traffic' },
              ] }
            : {}),
          vars: {
            ...(legacy ? { LEGACY_HOST: new URL(upstream).hostname } : {}),
            ...(www ? { WWW_HOST: 'www.' + s.domain } : {}),
            PRIMARY_HOST: s.domain,
          },
        }
      : {}),
    ...(s.target === 'domain'
      ? {
          routes: [s.domain, ...(www ? ['www.' + s.domain] : [])].map((pattern) => ({
            pattern,
            custom_domain: true,
          })),
        }
      : {}),
    assets: {
      ...(redirect ? { binding: 'ASSETS', run_worker_first: true } : {}),
      directory: './dist',
      html_handling: 'drop-trailing-slash',
      not_found_handling: '404-page',
    },
  };
}
export async function build(s, dir = path.join(root, 'dist', 'sites')) {
  validate(s);
  const dest = path.join(dir, s.slug);
  await mkdir(dir, { recursive: true });
  const stage = await mkdtemp(path.join(dir, '.stage-'));
  try {
    await mkdir(path.join(stage, 'dist'));
    for (const [name, body] of files(s, assets)) await writeFile(path.join(stage, 'dist', name), body);
    if (config(s).main === 'catalog.mjs') await writeFile(path.join(stage, 'catalog.mjs'), clickWorker(s));
    if (config(s).main) await writeFile(path.join(stage, 'redirect.mjs'), redirectModule);
    await writeFile(path.join(stage, 'wrangler.json'), JSON.stringify(config(s), null, 2) + '\n');
    await rm(dest, { force: true, recursive: true });
    await rename(stage, dest);
  } finally {
    await rm(stage, { force: true, recursive: true });
  }
  return dest;
}
export async function deploy(s, dry = true, run = promisify(execFile), resolve = resolveAccount) {
  validate(s, true);
  const account = dry ? {} : { CLOUDFLARE_ACCOUNT_ID: await resolve(s.account) };
  if (!dry && s.target === 'domain') await checkDomain(s, account.CLOUDFLARE_ACCOUNT_ID);
  const dest = await build(s);
  const { url, upstream, worker } = address(s);
  const args = [
    path.join(root, 'node_modules/wrangler/bin/wrangler.js'),
    'deploy',
    '--config',
    path.join(dest, 'wrangler.json'),
  ];
  if (dry) args.push('--dry-run', '--outdir', path.join(dest, 'check'));
  let result;
  try {
    result = await run(process.execPath, args, {
      cwd: dest,
      timeout: 120000,
      env: {
        ...process.env,
        ...account,
        CI: 'true',
        WRANGLER_SEND_METRICS: 'false',
        WRANGLER_LOG_PATH: path.join(root, '.wrangler', 'logs'),
      },
    });
  } catch (e) {
    const log = (e.stderr || e.message).replace(/\x1b\[[0-9;]*m/g, '');
    console.error(log);
    throw Error(
      'Wrangler failed. See the terminal for details. Check npm ci, npx wrangler login and the selected account.',
    );
  }
  if (dry) return 'Cloudflare dry run passed. Nothing was uploaded.';
  if (s.target !== 'domain' && !result.stdout.includes(upstream)) {
    const actual = result.stdout.match(/https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev/i)?.[0];
    return (
      'Uploaded ' +
      worker +
      ', but the expected URL was not confirmed. ' +
      (actual ? 'Wrangler returned ' + actual + '. ' : '') +
      'Check your Workers subdomain and republish before sharing.'
    );
  }
  try {
    await recordLaunch(s, assets, result.stdout);
  } catch {
    return (
      'Uploaded to ' +
      upstream +
      ' but local launch history could not be saved. Check Cloudflare before retrying.'
    );
  }
  if (s.target === 'garden')
    return (
      'Uploaded to ' +
      upstream +
      '. Register that origin at appgardn.com under ' +
      s.namespace +
      ' / ' +
      s.slug +
      ' in default mode. Then check ' +
      url
    );
  return 'Deployed to ' + url + ' — check the site before sharing.';
}
