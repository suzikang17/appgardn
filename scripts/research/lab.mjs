import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readdir, readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { fetchOnce, store, keyFor } from './cache.mjs';
import { importMarket, validateResearch } from '../../studio/market.mjs';

const base = { location_code: 2840, language_code: 'en' };
const volume = 'keywords_data/google_ads/search_volume/live',
  serp = 'serp/google/organic/live/regular',
  labs = 'dataforseo_labs/google/',
  suggest = labs + 'keyword_suggestions/live';
const traffic = labs + 'bulk_traffic_estimation/live',
  refs = 'backlinks/bulk_referring_domains/live',
  links = 'backlinks/bulk_backlinks/live';
const metrics = [traffic, refs, links];
export function isMarket(r) {
  return (
    [volume, suggest, labs + 'keyword_overview/live', labs + 'bulk_keyword_difficulty/live'].includes(
      r.endpoint,
    ) || isRanked(r)
  );
}
export function isRanked(r) {
  return (
    [serp, 'serp/google/organic/task_post', 'serp/google/organic/live/advanced'].includes(r.endpoint) &&
    r.task.device === 'desktop' &&
    r.task.depth === 10 &&
    r.result?.[0]?.items?.some((x) => x.type === 'organic')
  );
}
const normalize = (s) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const domain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
export async function localPurchase() {
  async function secret(field) {
    try {
      return (
        await promisify(execFile)('op', ['read', 'op://platform/dataforseo api/' + field], {
          timeout: 60000,
        })
      ).stdout.trim();
    } catch {
      throw Error(
        'Set DataForSEO credentials in the Studio environment or unlock 1Password. No request sent.',
      );
    }
  }
  const login = process.env.DATAFORSEO_LOGIN || (await secret('username')),
    pass = process.env.DATAFORSEO_PASSWORD || (await secret('credential'));
  if (!login || !pass) throw Error('Missing DataForSEO credentials.');
  const Authorization = 'Basic ' + Buffer.from(login + ':' + pass).toString('base64');
  return (endpoint, task) =>
    fetch('https://api.dataforseo.com/v3/' + endpoint, {
      method: 'POST',
      headers: { Authorization, 'Content-Type': 'application/json' },
      redirect: 'error',
      body: JSON.stringify([task]),
      signal: AbortSignal.timeout(120000),
    });
}
export async function records(dir = store) {
  const out = [];
  for (const name of await readdir(dir).catch((e) => {
    if (e.code === 'ENOENT') return [];
    throw e;
  })) {
    if (!/^[a-f0-9]{64}$/.test(name)) continue;
    try {
      const r = JSON.parse(await readFile(join(dir, name, 'result.json'), 'utf8'));
      if (keyFor(r.endpoint, r.task) !== name)
        throw Error('Invalid cache key. Review your research archive.');
      if (
        (metrics.includes(r.endpoint) && r.endpoint !== traffic) ||
        (r.task.location_code === base.location_code && r.task.language_code === base.language_code)
      )
        out.push(r);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
function rows(record) {
  return record.endpoint === volume ? record.result : (record.result?.[0]?.items ?? []);
}
export function prepare(mode, input, archive) {
  if (typeof input !== 'string' || !['discover', 'volume', 'rankings', 'domains'].includes(mode))
    throw Error('Choose a research step.');
  const list = [...new Set(input.split(/\r?\n/).map(normalize).filter(Boolean))];
  const max = { discover: 1, volume: 300, rankings: 10, domains: 50 }[mode];
  if (
    !list.length ||
    list.length > max ||
    list.some((s) => (mode === 'domains' ? !domain.test(s) : s.length > 80 || s.split(' ').length > 10))
  )
    throw Error(
      mode === 'domains'
        ? 'Enter up to 50 bare domains, one per line.'
        : 'Use 1 to ' + max + ' lines, up to 10 words and 80 characters each.',
    );
  const requests = [],
    hits = new Set();
  function request(endpoint, task, price) {
    const key = keyFor(endpoint, task),
      existing = archive.find((x) => keyFor(x.endpoint, x.task) === key);
    if (existing) hits.add(existing);
    else requests.push({ endpoint, task, price });
  }
  if (mode === 'discover') {
    const prior = archive.find(
      (r) => r.endpoint === suggest && r.task.keyword === list[0] && rows(r).length,
    );
    if (prior) hits.add(prior);
    else
      request(
        suggest,
        {
          ...base,
          keyword: list[0],
          limit: 100,
          include_seed_keyword: false,
          order_by: ['keyword_info.search_volume,desc'],
        },
        0.024,
      );
  }
  if (mode === 'rankings')
    for (const keyword of list) {
      const prior = archive.find((r) => isRanked(r) && normalize(r.task.keyword) === keyword);
      if (prior) hits.add(prior);
      else request(serp, { ...base, keyword, device: 'desktop', depth: 10 }, 0.004);
    }
  if (mode === 'domains' || mode === 'volume')
    for (const endpoint of mode === 'domains' ? metrics : [volume]) {
      const missing = list.filter((term) => {
        const found = archive.find(
          (r) =>
            (r.endpoint === endpoint ||
              (endpoint === volume && [suggest, labs + 'keyword_overview/live'].includes(r.endpoint))) &&
            (rows(r).some((row) => normalize(row.keyword ?? row.target) === term) ||
              (r.endpoint === labs + 'keyword_overview/live' &&
                r.task.keywords?.some((k) => normalize(k) === term))),
        );
        if (found) {
          hits.add(found);
          return false;
        }
        return true;
      });
      if (missing.length) {
        if (endpoint === volume)
          request(volume, { ...base, keywords: missing, search_partners: false }, 0.09);
        else
          request(
            endpoint,
            { ...(endpoint === traffic ? base : {}), targets: missing.sort() },
            endpoint === traffic ? 0.012 + 0.00012 * missing.length : 0.024 + 0.000036 * missing.length,
          );
      }
    }
  const quote = {
    mode,
    list,
    reused: hits.size,
    requests,
    estimate: +requests.reduce((a, r) => a + r.price, 0).toFixed(6),
  };
  return { quote: { ...quote, token: keyFor('lab', quote) }, hits: [...hits] };
}
export function enrich(plan, archive, mode, list) {
  const details = new Map((plan.research ?? []).map((x) => [x.word, x]));
  const words = new Map(plan.keywords);
  const sites = new Map((plan.competitors ?? []).map((x) => [x.domain, x]));
  const market = archive.filter(isMarket);
  if (market.length) {
    const fresh = importMarket(market);
    for (const d of fresh.details) {
      if (mode !== 'discover' && mode !== 'all' && !list.includes(d.word)) continue;
      if (d.volume !== undefined || !words.has(d.word)) words.set(d.word, d.volume ?? null);
      const old = details.get(d.word) ?? {};
      details.set(d.word, { ...old, ...d });
    }
  }
  if (words.size > 3000) throw Error('This would exceed 3,000 keywords. Use another experiment.');
  for (const r of archive.filter((x) => metrics.includes(x.endpoint)))
    for (const row of rows(r)) {
      if (!domain.test(row.target) || (mode !== 'all' && !list.includes(row.target))) continue;
      const s = { ...sites.get(row.target), domain: row.target, checked: r.at.slice(0, 10) };
      if (r.endpoint === traffic) {
        s.traffic = row.metrics?.organic?.etv ?? null;
        s.ranked = row.metrics?.organic?.count ?? null;
      }
      if (r.endpoint === refs) s.referring = row.referring_domains ?? null;
      if (r.endpoint === links) s.links = row.backlinks ?? null;
      sites.set(s.domain, s);
    }
  const keywords = [...words].sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1));
  const research = validateResearch([...details.values()], words);
  const dates = archive.map((x) => x.at.slice(0, 10)).sort();
  const log = {
    mode,
    terms: list,
    cache: archive.map((r) => keyFor(r.endpoint, r.task)),
    at: new Date().toISOString(),
  };
  return {
    ...plan,
    keywords,
    research,
    competitors: [...sites.values()],
    source: market.length
      ? 'DataForSEO · US English · Last batch ' + dates.at(-1) + ' · Exact duplicates merged'
      : plan.source,
    runs: [...(plan.runs ?? []), log],
  };
}
export async function collect(plan, payload, dir = store, authorize = localPurchase) {
  const { quote, hits } = prepare(payload.mode, payload.input, await records(dir));
  for (const req of quote.requests) {
    const pending = await access(join(dir, keyFor(req.endpoint, req.task))).then(
      () => true,
      (e) => {
        if (e.code === 'ENOENT') return false;
        throw e;
      },
    );
    if (pending)
      throw Error(
        'A matching request is pending or interrupted. Check the archive and billing before retrying. No new lookup sent.',
      );
  }
  if (!payload.token) return { quote };
  if (payload.token !== quote.token) throw Error('Research plan changed. Preview again before running.');
  const batch = [...hits];
  let cost = 0;
  if (quote.requests.length) {
    const buy = await authorize();
    for (const { endpoint, task } of quote.requests) {
      const result = await fetchOnce(endpoint, task, () => buy(endpoint, task), dir);
      batch.push(result.record);
      if (!result.cached) cost += result.record.cost;
      if (cost > quote.estimate + 0.000001)
        throw Error('Price exceeded preview. Completed data was saved. Review costs before continuing.');
    }
  }
  const next = enrich(plan, batch, quote.mode, quote.list);
  next.runs.at(-1).cost = +cost.toFixed(6);
  return { plan: next, cost: +cost.toFixed(6) };
}
