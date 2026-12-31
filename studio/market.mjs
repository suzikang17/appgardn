// Project DataForSEO responses onto fields used in Studio. Keep originals in the private cache.
const clean = (text) => text.trim().toLowerCase();
const short = (s, n = 300) => (typeof s === 'string' ? s.trim().slice(0, n) : '');
const nonnegative = (n) => (Number.isFinite(n) && n >= 0 ? n : null);
function siteName(r) {
  const crumb = short(r.breadcrumb).split(/\s+›/)[0];
  try {
    return new URL(crumb).hostname.replace(/^www\./, '');
  } catch {
    const domain = short(r.domain).replace(/^www\./, '');
    return domain === 'google.com' ? '' : domain;
  }
}
export function importMarket(files) {
  const byWord = new Map(),
    markets = new Set(),
    languages = new Set();
  function detail(word) {
    const k = clean(word);
    if (!byWord.has(k)) byWord.set(k, { word: k });
    return byWord.get(k);
  }
  for (const data of files) {
    const results = data.tasks?.flatMap((t) => t.result ?? []) ?? data.result ?? data;
    if (!Array.isArray(results) || !results.length)
      throw Error('Choose a saved DataForSEO result with rows.');
    for (const result of results) {
      if (result.location_code) markets.add(result.location_code);
      if (result.language_code) languages.add(result.language_code);
      if (result.keyword && result.items?.some((i) => i.type === 'organic')) {
        const d = detail(result.keyword);
        d.rivals = result.items
          .filter((i) => i.type === 'organic')
          .slice(0, 10)
          .map((i) => ({
            domain: siteName(i),
            title: short(i.title, 160),
            rank: nonnegative(i.rank_group),
          }));
        d.date = short(result.datetime ?? data.at, 10);
        continue;
      }
      for (const row of result.items ?? [result]) {
        if (!row.keyword) throw Error('Expected volume, suggestion, difficulty or organic search data.');
        const info = row.keyword_info ?? row;
        const d = detail(row.keyword);
        if (Object.hasOwn(info, 'search_volume')) {
          // Prefer the direct Ads lookup over a Labs suggestion for an identical word.
          if (!row.keyword_info || d.volume == null) {
            d.volume = nonnegative(info.search_volume) ?? d.volume ?? null;
            d.cpc = nonnegative(info.cpc);
            d.ads = short(info.competition_level ?? info.competition, 20).toLowerCase();
            d.months = (info.monthly_searches ?? [])
              .filter(
                (m) =>
                  Number.isInteger(m.year) &&
                  m.month >= 1 &&
                  m.month <= 12 &&
                  nonnegative(m.search_volume) !== null,
              )
              .map((m) => [m.year + '-' + String(m.month).padStart(2, '0'), m.search_volume])
              .sort(([a], [b]) => a.localeCompare(b))
              .slice(-12);
          }
          if (row.keyword_info) {
            d.labs = true;
            d.core = clean(short(row.keyword_properties?.core_keyword));
            d.intent = short(row.search_intent_info?.main_intent, 30).toLowerCase();
          } else d.seed = true;
        }
        const kd = nonnegative(row.keyword_difficulty ?? row.keyword_properties?.keyword_difficulty);
        if (kd !== null && (!row.keyword_info || d.kd == null)) d.kd = kd;
      }
    }
  }
  if (markets.size > 1 || languages.size > 1) throw Error('Import one location and language at a time.');
  const details = [...byWord.values()];
  const keywords = details.filter((x) => x.volume !== undefined).map((x) => [x.word, x.volume]);
  return { details, keywords };
}

// Only provider-identified variants share a row. Equal volume alone proves nothing.
export function groupMarket(plan) {
  const extra = new Map((plan.research ?? []).map((d) => [d.word, d]));
  const groups = new Map();
  for (const [word, n] of plan.keywords) {
    const d = extra.get(word) ?? {};
    const name = d.core || word;
    if (!groups.has(name)) groups.set(name, { name, members: [] });
    groups.get(name).members.push({ ...d, word, volume: n });
  }
  return [...groups.values()]
    .map((g) => {
      const primary = g.members.find((m) => m.word === g.name) ?? g.members[0];
      const volumes = [...new Set(g.members.map((m) => m.volume).filter((n) => n !== null))];
      const intent = primary.intent || g.members.find((m) => m.intent)?.intent || '';
      const checked = g.members.filter((m) => m.rivals?.length);
      const idea = g.members.find((m) => m.idea)?.idea;
      return {
        ...g,
        primary,
        intent,
        checked,
        idea,
        volume: volumes.length === 1 ? volumes[0] : null,
        mixed: volumes.length > 1,
      };
    })
    .sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1));
}

// Whitelist fields even for locally edited requests. No URLs or tracking IDs are needed.
export function validateResearch(rows, words) {
  if (!Array.isArray(rows) || rows.length > 3000) throw Error('Invalid research rows.');
  return rows
    .filter((r) => words.has(r.word))
    .map((r) => {
      const d = {
        word: r.word,
        core: clean(short(r.core)),
        seed: r.seed === true,
        labs: r.labs === true,
        intent: short(r.intent, 30),
        ads: short(r.ads, 20),
        kd: nonnegative(r.kd),
        cpc: nonnegative(r.cpc),
        date: short(r.date, 10),
        idea: short(r.idea, 300),
        rivals: (r.rivals ?? [])
          .slice(0, 10)
          .map((x) => ({
            domain: short(x.domain),
            title: short(x.title, 160),
            rank: nonnegative(x.rank),
          })),
        months: (r.months ?? [])
          .slice(-12)
          .filter(([date, n]) => /^\d{4}-\d\d$/.test(date) && nonnegative(n) !== null)
          .map(([date, n]) => [date, n]),
      };
      return d;
    });
}
