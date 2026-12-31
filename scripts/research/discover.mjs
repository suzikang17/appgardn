import { records, enrich, isMarket, isRanked } from './lab.mjs';
import { keyFor } from './cache.mjs';
import { pilot, pilotInput } from './pilot.mjs';
import { importMarket } from '../../studio/market.mjs';
import { readPlan, persist } from '../sites/demand.mjs';
import { load, root } from '../sites/build.mjs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const normalize = (s) => s.toLowerCase().trim().replace(/\s+/g, ' ');
const words = (r) => r.result?.[0]?.items ?? r.result ?? [];
const need =
  /\b(vs|versus|compare|best|which|without|under|small|narrow|dimensions?|size|cost|near me|alternatives?|for|calculator|finder|compatible|freestanding|how (much|many|to))\b/i;
const tool =
  /\b(calculator|finder|configurator|selector|matcher|comparison tool|directory|interactive|planner|planning tool|design tool|room builder)\b/i;
const community = /(?:^|\.)(reddit\.com|quora\.com|forums?\.|stackexchange\.com)/i;
const host = (x) => (x.domain || '').replace(/^www\./, '');
function growth(history = []) {
  const months = new Map(
    (history ?? [])
      .filter((x) => Number.isFinite(x.search_volume))
      .map((m) => [m.year * 12 + m.month, m.search_volume]),
  );
  if (months.size < 24) return null;
  const last = Math.max(...months.keys());
  const values = Array.from({ length: 24 }, (_, i) => months.get(last - i));
  if (values.includes(undefined)) return null;
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const before = sum(values.slice(12));
  return before ? Math.round(100 * (sum(values.slice(0, 12)) / before - 1)) : null;
}
// Analyze the same US English records Studio can reuse. Never call a paid endpoint here.
export function scan(archive) {
  const available = archive.filter(isMarket);
  const market = importMarket([...available].reverse());
  const profiles = new Map();
  for (const r of [...archive].reverse()) {
    if (!/(bulk_traffic_estimation|bulk_referring_domains|ranked_keywords)\/live$/.test(r.endpoint))
      continue;
    const rows = r.endpoint.includes('ranked_keywords') ? r.result : words(r);
    for (const x of rows) {
      if (!x.target) continue;
      const key = x.target.toLowerCase();
      const m = profiles.get(key) ?? {};
      if (x.referring_domains != null) m.referring = x.referring_domains;
      if (x.metrics?.organic?.etv != null) m.traffic = Math.round(x.metrics.organic.etv);
      profiles.set(key, m);
    }
  }
  function result(i) {
    const domain = host(i);
    let url = '';
    try {
      const u = new URL(i.url);
      if (u.protocol === 'https:' && !u.username && !u.password) {
        u.hash = '';
        for (const k of [...u.searchParams.keys()])
          if (/^(srsltid|utm_|gclid)/i.test(k)) u.searchParams.delete(k);
        url = u.href;
      }
    } catch {}
    return {
      domain,
      title: i.title,
      url,
      site: profiles.get(domain),
      page: profiles.get(url.toLowerCase()),
    };
  }
  const serps = new Map(),
    trends = new Map();
  for (const r of available) {
    if (isRanked(r)) {
      const word = normalize(r.task.keyword);
      if (!serps.has(word)) serps.set(word, r.result[0]);
    } else
      for (const row of words(r)) {
        const word = normalize(row.keyword),
          trend = growth((row.keyword_info ?? row).monthly_searches);
        if (trend != null && !trends.has(word)) trends.set(word, trend);
      }
  }
  const metrics = new Map(market.keywords);
  return market.details.map((d) => {
    const serp = serps.get(d.word),
      items = serp?.items || [];
    const top = items.filter((i) => i.type === 'organic').slice(0, 10);
    const questions = [
      ...new Set(
        items
          .filter((i) => i.type === 'people_also_ask')
          .flatMap((i) => i.items?.map((x) => x.title) || [])
          .filter(Boolean),
      ),
    ];
    const cards = items
      .filter((i) => i.type === 'popular_products')
      .flatMap((i) => i.items || [])
      .map((i) => [i.seller, i.title]);
    const signal = [];
    if (need.test(d.word)) signal.push('Specific need');
    if (top.some((i) => community.test(host(i)))) signal.push('Discussion');
    if (top.some((i) => tool.test(i.title))) signal.push('Tool ranks');
    if (d.kd != null && d.kd <= 10) signal.push('KD ≤10');
    if ((trends.get(d.word) ?? 0) >= 20) signal.push('Growing');
    return {
      word: d.word,
      volume: metrics.get(d.word),
      kd: d.kd,
      growth: trends.get(d.word) ?? null,
      core: d.core,
      signal,
      questions,
      cards,
      updated: d.date,
      ai: items.some((i) => i.type === 'ai_overview'),
      before: top.length ? items.slice(0, items.indexOf(top[0])).map((i) => i.type) : [],
      top: top.map(result),
    };
  });
}
export function describe(rows) {
  const checked = rows.filter((r) => r.top.length);
  const questions = new Map(),
    domains = new Map(),
    pairs = new Set();
  let cards = 0;
  const count = (m, s) => m.set(s, (m.get(s) || 0) + 1);
  for (const r of checked) {
    for (const q of r.questions) count(questions, q);
    for (const i of r.top.slice(0, 3)) count(domains, i.domain);
    for (const pair of r.cards) {
      cards++;
      pairs.add(JSON.stringify(pair));
    }
  }
  const sort = (m) => [...m].sort((a, b) => b[1] - a[1]);
  return {
    queries: rows.length,
    checked: checked.length,
    ai: checked.filter((r) => r.ai).length,
    results: checked.reduce((n, r) => n + r.top.length, 0),
    cards,
    distinctPairs: pairs.size,
    toolQueries: checked.filter((r) => r.signal.includes('Tool ranks')).length,
    questions: sort(questions),
    domains: sort(domains),
    missingRankings: rows.filter((x) => !x.top.length).map((x) => x.word),
    missingVolumes: rows.filter((x) => x.volume == null).map((x) => x.word),
  };
}
export function select(archive, terms) {
  const all = new Map(scan(archive).map((x) => [x.word, x]));
  if (
    !Array.isArray(terms) ||
    !terms.length ||
    terms.length > 60 ||
    terms.some((t) => typeof t !== 'string' || t.length > 80 || !t.trim())
  )
    throw Error('Choose 1 to 60 search terms.');
  const list = [...new Set(terms.map(normalize))];
  const rows = list.map(
    (word) =>
      all.get(word) ?? {
        word,
        volume: null,
        kd: null,
        growth: null,
        signal: [],
        top: [],
        questions: [],
        cards: [],
      },
  );
  const summary = describe(rows);
  const domains = [...new Set(rows.flatMap((r) => r.top.map((x) => x.domain)).filter(Boolean))];
  const pages = new Set(rows.flatMap((r) => r.top.map((x) => x.url.toLowerCase()).filter(Boolean)));
  const relevant = archive.filter((r) =>
    isRanked(r)
      ? list.includes(normalize(r.task.keyword))
      : isMarket(r)
        ? words(r).some((x) => list.includes(normalize(x.keyword)))
        : pages.has(r.task.target?.toLowerCase()) ||
          words(r).some((x) => domains.includes(x.target) || pages.has(x.target?.toLowerCase())),
  );
  return { rows, summary, list, domains, relevant };
}
export async function saveExperiment(site, plans, archive, cfg) {
  const old = await readPlan(site, plans);
  if (cfg.rev !== undefined && cfg.rev !== old.rev)
    throw Error('Reload the experiment to see changes from another tab.');
  const { summary, list, domains, relevant } = select(archive, cfg.terms);
  const gap = String(cfg.gap ?? '').trim(),
    hypothesis = String(cfg.hypothesis ?? '').trim();
  if (!gap || !hypothesis || gap.length > 1000 || hypothesis.length > 1000)
    throw Error('Describe the missing decision and a testable hypothesis.');
  const sources = cfg.sources ?? [];
  if (sources.length) pilotInput(sources);
  const evidence = {
    terms: list,
    gap,
    hypothesis,
    sources,
    summary,
    keys: relevant.map((r) => keyFor(r.endpoint, r.task)),
  };
  if (JSON.stringify(old.opportunity) === JSON.stringify(evidence)) return old;
  const next = enrich(old, relevant, 'shortlist', [...list, ...domains]);
  next.runs.at(-1).cost = 0;
  next.runs.at(-1).terms = list;
  if (!old.rev || !old.hypothesis || old.hypothesis === old.opportunity?.hypothesis)
    next.hypothesis = hypothesis;
  next.opportunity = evidence;
  if (!old.rev && cfg.partners)
    next.partners = cfg.partners.map((p) => ({ ...p, at: new Date().toISOString() }));
  return persist(site, plans, next);
}
export async function reviewPilot(cfg) {
  const input = pilotInput(cfg.sources);
  const result = await pilot(input);
  if (!result.cached) return { input, status: result.status };
  const rows = JSON.parse(await readFile(join(result.path, 'dataset.json'), 'utf8'));
  const checks = cfg.sources.map((url, i) => {
    const row = rows.find((r) => r.url === url);
    const expected = cfg.checks?.[i] ?? [];
    const missing = expected.filter((value) => !normalize(row?.text || '').includes(normalize(value)));
    return {
      url,
      status: row?.crawl?.httpStatusCode ?? null,
      checked: expected.length,
      missing,
      passed: !!(
        expected.length &&
        row?.crawl?.httpStatusCode === 200 &&
        row?.markdown &&
        result.pages.find((p) => p.url === url)?.html &&
        !missing.length
      ),
    };
  });
  return { id: result.id, status: result.status, costUSD: result.costUSD, checks };
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const file = process.argv[2];
  const archive = await records();
  if (!file) {
    console.table(
      scan(archive)
        .filter((r) => r.volume && r.signal.length >= 2)
        .sort((a, b) => b.signal.length - a.signal.length || b.volume - a.volume)
        .slice(0, 30)
        .map((r) => ({
          term: r.word,
          volume: r.volume,
          growth: r.growth,
          kd: r.kd,
          signals: r.signal.join(', '),
          checked: !!r.top.length,
        })),
    );
  } else {
    const cfg = JSON.parse(await readFile(file, 'utf8')),
      site = await load(cfg.slug);
    const { rows, summary } = select(archive, cfg.terms);
    const dir = join(root, '.appgardn', 'opportunities', site.slug);
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const review = cfg.sources?.length ? await reviewPilot(cfg) : null;
    if (review)
      await writeFile(join(dir, 'pilot.json'), JSON.stringify(pilotInput(cfg.sources), null, 2), {
        mode: 0o600,
      });
    const report = { cfg, rows, summary, review };
    const path = join(dir, 'report-' + keyFor('report', report).slice(0, 16) + '.json');
    await writeFile(path, JSON.stringify(report, null, 2), { mode: 0o600 });
    if (process.argv.includes('--save'))
      await saveExperiment(site, join(root, '.appgardn', 'demand'), archive, cfg);
    console.log({
      path,
      ...summary,
      questions: summary.questions.slice(0, 3),
      domains: summary.domains.slice(0, 4),
      review,
    });
    if (review?.checks) console.table(review.checks);
  }
}
