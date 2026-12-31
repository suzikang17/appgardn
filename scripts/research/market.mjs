import { fetchOnce, savePrior, keyFor } from './cache.mjs';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
const { values: v } = parseArgs({
  options: {
    input: { type: 'string' },
    dir: { type: 'string' },
    run: { type: 'boolean' },
    serp: { type: 'string', multiple: true },
    stage: { type: 'string', default: 'keywords' },
  },
});
if (!v.input || !v.dir)
  throw Error('Supply --input FILE and --dir CACHE. Defaults to a dry run. Add --run to spend credits.');
const [seed] = JSON.parse(await readFile(v.input, 'utf8'));
const { location_code, language_code } = seed;
const keywords = [...new Set(seed.keywords.map((k) => k.toLowerCase().trim()))];
if (
  !location_code ||
  !language_code ||
  !keywords.length ||
  keywords.length > 1000 ||
  keywords.some((k) => !k)
)
  throw Error('Invalid seed.');
await mkdir(v.dir, { recursive: true });
let auth,
  total = 0;
function credential(field) {
  try {
    return execFileSync('op', ['read', 'op://platform/dataforseo api/' + field], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 90000,
    }).trim();
  } catch {
    throw Error('DataForSEO credentials could not be read. Check 1Password CLI authorization.');
  }
}
async function run(name, endpoint, task) {
  const target = path.join(v.dir, name + '.json');
  try {
    await access(target);
    const prior = JSON.parse(await readFile(target, 'utf8'));
    if (keyFor(prior.endpoint, prior.task) !== keyFor(endpoint, task))
      throw Error('Different inputs. Use a new --dir to keep prior exports intact.');
    await savePrior(prior);
    console.log('Cached', name);
    return;
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const get = async () => {
    if (total >= 0.35) throw Error('Stopping before next request after $0.35.');
    if (!auth) {
      const login = process.env.DATAFORSEO_LOGIN || credential('username');
      const password = process.env.DATAFORSEO_PASSWORD || credential('credential');
      auth = 'Basic ' + Buffer.from(login + ':' + password).toString('base64');
    }
    return fetch('https://api.dataforseo.com/v3/' + endpoint, {
      method: 'POST',
      redirect: 'error',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify([task]),
      signal: AbortSignal.timeout(120000),
    });
  };
  const answer = await fetchOnce(endpoint, task, v.run ? get : null);
  if (!answer) {
    console.log('Would run', name);
    return;
  }
  const { cached, record } = answer;
  if (!cached) total += record.cost;
  await writeFile(target, JSON.stringify(record, null, 2), { flag: 'wx', mode: 0o600 });
  console.log(cached ? 'Reused' : 'Retrieved', name, 'USD', cached ? 0 : record.cost);
}
const base = { location_code, language_code };
if (v.stage === 'keywords') {
  await run('volume', 'keywords_data/google_ads/search_volume/live', {
    ...base,
    keywords,
    search_partners: false,
  });
  await run('difficulty', 'dataforseo_labs/google/bulk_keyword_difficulty/live', { ...base, keywords });
} else if (v.stage === 'discovery') {
  await run('suggestions', 'dataforseo_labs/google/keyword_suggestions/live', {
    ...base,
    keyword: keywords[1] ?? keywords[0],
    limit: 100,
    include_seed_keyword: false,
    order_by: ['keyword_info.search_volume,desc'],
  });
} else if (v.stage !== 'serp') throw Error('Expected keywords, discovery or serp stage.');
if ((v.serp?.length ?? 0) > 10) throw Error('Limit to 10 spot checks per run.');
for (const keyword of v.serp ?? []) {
  if (!keywords.includes(keyword)) throw Error('Query must be in the seed file.');
  await run('serp-' + keywords.indexOf(keyword), 'serp/google/organic/live/regular', {
    ...base,
    keyword,
    device: 'desktop',
    depth: 10,
  });
}
console.log('New API cost USD', total.toFixed(6));
