// English Search Console page exports. A URL may include an encoded query or a quoted comma.
function columns(line) {
  const result = [];
  let field = '',
    quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === ',' && !quoted) {
      result.push(field.trim());
      field = '';
    } else field += c;
  }
  if (quoted) throw Error('Incomplete quoted field.');
  return [...result, field.trim()];
}
export function parsePages(text, published) {
  const base = new URL(published),
    lines = text.trim().split(/\r?\n/);
  const header = columns(lines.shift());
  const page = header.findIndex((k) => ['Top pages', 'Page', 'Pages'].includes(k)),
    clicks = header.indexOf('Clicks'),
    impressions = header.indexOf('Impressions');
  if (Math.min(page, clicks, impressions) < 0 || !lines.length)
    throw Error('Use Pages.csv with Top pages, Clicks and Impressions columns.');
  const totals = new Map();
  let skipped = 0;
  for (const line of lines) {
    const row = columns(line);
    if (
      row.length !== header.length ||
      ![row[clicks], row[impressions]].every((x) => /^\d+$/.test(x) && Number.isSafeInteger(Number(x)))
    )
      throw Error('Check the page totals in your export.');
    const u = new URL(row[page]);
    if (u.origin !== base.origin || !u.pathname.startsWith(base.pathname) || u.username || u.password) {
      skipped++;
      continue;
    }
    const path = u.pathname;
    const metric = totals.get(path) ?? { path, clicks: 0, impressions: 0 };
    metric.clicks += Number(row[clicks]);
    metric.impressions += Number(row[impressions]);
    totals.set(path, metric);
  }
  if (!totals.size) throw Error('No pages matched ' + published + '. Check the property and filters.');
  return {
    rows: [...totals.values()].sort(
      (a, b) => b.clicks - a.clicks || b.impressions - a.impressions || a.path.localeCompare(b.path),
    ),
    skipped,
  };
}
