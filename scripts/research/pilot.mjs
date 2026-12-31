import { mkdir, readFile, writeFile, rename, access, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { keyFor, store } from './cache.mjs';

const actor = 'apify~website-content-crawler';
export function pilotInput(urls) {
  return crawlerInput(urls, 3);
}
function crawlerInput(urls, count) {
  if (!Number.isInteger(count) || count < 1 || count > 11) throw Error('Batch size must be 1 to 11.');
  if (!Array.isArray(urls) || urls.length !== count || new Set(urls).size !== count)
    throw Error('Choose ' + count + ' distinct public product URLs.');
  const input = {
    startUrls: urls.map((url) => {
      const u = new URL(url);
      if (
        u.protocol !== 'https:' ||
        u.username ||
        u.password ||
        u.search ||
        u.hash ||
        !u.hostname.includes('.') ||
        /^(localhost|127\.|0\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)
      )
        throw Error('Use public HTTPS pages without credentials, queries or fragments.');
      return { url: u.href };
    }),
    crawlerType: 'playwright:adaptive',
    maxCrawlDepth: 0,
    maxCrawlPages: count,
    maxResults: count,
    maxConcurrency: 1,
    maxRequestRetries: 0,
    respectRobotsTxtFile: true,
    useSitemaps: false,
    htmlTransformer: 'none',
    saveHtmlAsFile: true,
    saveMarkdown: true,
    summarize: false,
  };
  if (new Set(input.startUrls.map((x) => x.url)).size !== count) throw Error('Choose distinct URLs.');
  return input;
}
const exists = async (file) =>
  access(file).then(
    () => true,
    (e) => {
      if (e.code === 'ENOENT') return false;
      throw e;
    },
  );
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const save = async (file, bytes) => {
  const tmp = file + '.' + process.pid + '.tmp';
  await writeFile(tmp, bytes, { mode: 0o600 });
  await rename(tmp, file);
};
export async function pilot(
  input,
  {
    token = process.env.APIFY_TOKEN || process.env.APIFY_API_TOKEN,
    run = false,
    count = 3,
    dir = join(store, '..', 'apify'),
    request = fetch,
    wait = sleep,
  } = {},
) {
  // Rebuild from public URLs so custom actor code or a larger job cannot slip into a pilot.
  const payload = crawlerInput(
    input.startUrls.map((x) => x.url),
    count,
  );
  const timeout = Math.max(180, count * 60);
  const key = keyFor(actor, { urls: payload.startUrls.map((x) => x.url).sort() });
  const path = join(dir, key),
    file = (name) => join(path, name);
  const result = async () => ({ path, ...(await json(file('summary.json'))) });
  if (await exists(file('summary.json'))) return { ...(await result()), cached: true };
  if (!run)
    return {
      path,
      actor,
      payload,
      status: (await exists(file('submitted.json'))) ? 'Resume existing run' : 'Preview only',
    };
  if (!token) throw Error('Set APIFY_TOKEN to start or retrieve a pilot.');
  async function api(route, name, body) {
    const res = await request('https://api.apify.com/v2/' + route, {
      headers: { authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(45000),
    });
    const bytes = Buffer.from(await res.arrayBuffer());
    if (!res.ok) {
      const type = (() => {
        try {
          return JSON.parse(bytes).error?.type;
        } catch {
          return '';
        }
      })();
      throw Error(
        'Apify ' + name + ' HTTP ' + res.status + ' ' + String(type || '').replace(/[^a-z_-]/gi, ''),
      );
    }
    await save(file(name), bytes);
    if (name.endsWith('.json')) return JSON.parse(bytes);
  }
  await mkdir(dir, { recursive: true, mode: 0o700 });
  if (!(await exists(file('submitted.json')))) {
    // Atomic claim before POST. An ambiguous response must never trigger a second bill.
    if (await exists(path))
      throw Error(
        'Unresolved pilot. Check Apify run history and restore submitted.json before retrying.',
      );
    for (const other of await readdir(dir)) {
      if (!/^[a-f0-9]{64}$/.test(other)) continue;
      const inputFile = join(dir, other, 'input.json');
      if (!(await exists(inputFile))) continue;
      const previous = await json(inputFile);
      if (previous.startUrls.some((x) => payload.startUrls.some((y) => x.url === y.url)))
        throw Error(
          'A page is already in another pilot. Review ' + other + ' before scheduling a new set.',
        );
    }
    await mkdir(path, { mode: 0o700 });
    await save(file('input.json'), JSON.stringify(payload, null, 2));
    await api('acts/' + actor + '/runs?timeout=' + timeout, 'submitted.json', payload);
  }
  const {
    data: { id },
  } = await json(file('submitted.json'));
  if (!/^[a-zA-Z0-9]+$/.test(id)) throw Error('Missing run ID.');
  let info;
  for (let n = 0; n < Math.ceil(timeout / 20) + 3; n++) {
    info = (await api('actor-runs/' + id + '?waitForFinish=20', 'run.json')).data;
    if (['SUCCEEDED', 'FAILED', 'TIMED-OUT', 'ABORTED'].includes(info.status)) break;
    await wait(1000);
  }
  if (!['SUCCEEDED', 'FAILED', 'TIMED-OUT', 'ABORTED'].includes(info.status))
    throw Error('Still running. Repeat to retrieve this same run.');
  const rows = await api(
    'datasets/' + encodeURIComponent(info.defaultDatasetId) + '/items?format=json&clean=false',
    'dataset.json',
  );
  const pages = [];
  for (const [i, row] of rows.entries()) {
    const item = {
      url: row.url,
      status: row.crawl?.httpStatusCode ?? null,
      markdownChars: row.markdown?.length || 0,
      html: null,
    };
    if (row.htmlUrl) {
      const u = new URL(row.htmlUrl);
      const prefix = '/v2/key-value-stores/' + info.defaultKeyValueStoreId + '/records/';
      if (u.origin !== 'https://api.apify.com' || !u.pathname.startsWith(prefix))
        throw Error('Unexpected HTML store. Inspect dataset.json before continuing.');
      item.html = 'page-' + (i + 1) + '.html';
      if (!(await exists(file(item.html)))) await api(u.pathname.slice(4), item.html);
    }
    pages.push(item);
  }
  const summary = {
    id,
    status: info.status,
    started: info.startedAt,
    finished: info.finishedAt,
    costUSD: info.usageTotalUsd ?? null,
    pages,
    missing: payload.startUrls.filter((x) => !pages.some((p) => p.url === x.url)),
  };
  await save(file('summary.json'), JSON.stringify(summary, null, 2));
  return result();
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [input, ...flags] = process.argv.slice(2);
  try {
    console.log(
      JSON.stringify(
        await pilot(await json(input), {
          run: flags.includes('--run'),
          count: Number(flags.find((s) => s.startsWith('--count='))?.slice(8) ?? 3),
        }),
        null,
        2,
      ),
    );
  } catch (e) {
    console.error(e.message, e.cause?.code || '');
    process.exitCode = 1;
  }
}
