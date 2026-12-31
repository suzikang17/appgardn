import { esc } from './render.mjs';
import { parsePages } from './search-report.mjs';
const rows = document.querySelector('#rows'),
  filter = document.querySelector('#filter');
const key = (s) => 'appgardn:performance:' + s.last.url;
const pagesKey = (s) => 'appgardn:search-pages:' + s.last.url;
function pageTable(data) {
  if (!data) return '';
  return `<details class="page-metrics" open><summary>Top pages by clicks · ${esc(data.imported)} import</summary>
 <p>This report uses the date range selected in Search Console. Paths combine query variants. ${data.skipped ? esc(data.skipped) + ' rows outside this address were excluded.' : ''}</p>
 <table><thead><tr><th>Path</th><th>Impressions</th><th>Clicks</th><th>CTR</th></tr></thead>
 <tbody>${data.rows
   .slice(0, 25)
   .map(
     (r) =>
       `<tr><td>${esc(r.path)}</td><td>${format(r.impressions)}</td><td>${format(r.clicks)}</td><td>${r.impressions ? ((100 * r.clicks) / r.impressions).toFixed(1) + '%' : '—'}</td></tr>`,
   )
   .join('')}</tbody></table></details>`;
}
const date = (d) =>
  new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const format = (n) => (n == null ? '—' : n.toLocaleString());
function card(s) {
  const report = s.last ? JSON.parse(localStorage.getItem(pagesKey(s)) || 'null') : null;
  const launch = s.last,
    metrics = launch ? JSON.parse(localStorage.getItem(key(s)) || 'null') : null;
  const state = !launch
    ? 'Local draft'
    : s.changed
      ? 'Unpublished changes'
      : launch.target === 'garden'
        ? 'Upstream deployed'
        : 'Deployed';
  const url = launch?.target === 'garden' ? launch.upstream : launch?.url;
  return `<section class="item"><div class="parts"><div>
 <div class="release"><h2>${esc(s.name)}</h2><span class="${s.changed ? 'changed' : launch ? 'live' : ''}">${state}</span></div>
 <p>${s.pages} local pages · ${launch ? 'Last upload ' + date(launch.date) + ' · ' + launch.pages + ' pages' : 'No recorded release'}</p>
 ${launch ? `<p>Last release · <a target="_blank" rel="noopener" href="${esc(url)}">${esc(url.replace('https://', ''))} ↗</a></p>` : ''}
 ${s.url !== launch?.url ? `<p>Planned address · ${esc(s.url.replace('https://', ''))}</p>` : ''}</div>
 <div class="metrics"><div>Impressions<b>${format(metrics?.impressions)}</b></div><div>Clicks<b>${format(metrics?.clicks)}</b></div><div>CTR<b>${metrics?.impressions ? ((100 * metrics.clicks) / metrics.impressions).toFixed(1) + '%' : '—'}</b></div><span class="range">${metrics ? esc(metrics.start + ' – ' + metrics.end) : 'No search report'}</span></div></div>
 <p class="pilot">${s.pilot.sessions} local sessions · ${s.pilot.visits ?? 0} visits in latest report · ${esc(s.pilot.decision ?? 'No decision yet')}</p>
 <div class="actions"><a href="/demand.html?site=${s.slug}">Test demand →</a><a href="/demand.html?site=${s.slug}#lab">Research niche</a><a href="/?site=${s.slug}">Edit site</a><a href="/draft/${s.slug}/" target="_blank">Preview draft ↗</a><a href="/?site=${s.slug}&tab=launch">Domains & launch</a>
 ${launch ? `<button data-slug="${s.slug}">Import Dates.csv</button><button data-pages="${s.slug}">Import Pages.csv</button>${metrics || report ? '<button data-clear="' + s.slug + '">Clear report</button>' : ''}` : ''}</div>${pageTable(report)}</section>`;
}
try {
  const sites = await (await fetch('/api/experiments')).json();
  const launches = sites.filter((s) => s.last).length;
  document.querySelector('#stats').innerHTML = [
    [sites.length, 'Sites'],
    [launches, 'With a release'],
    [sites.filter((s) => s.changed).length, 'Unpublished changes'],
  ]
    .map(([n, label]) => '<div><strong>' + n + '</strong>' + label + '</div>')
    .join('');
  function draw() {
    rows.innerHTML =
      sites
        .filter(
          (s) => ({ all: true, draft: !s.last, changed: s.changed, launched: !!s.last })[filter.value],
        )
        .map(card)
        .join('') || '<p>No matching sites.</p>';
  }
  filter.onchange = draw;
  draw();
  rows.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const s = sites.find((s) => s.slug === (b.dataset.slug || b.dataset.clear || b.dataset.pages));
    if (b.dataset.clear) {
      if (confirm('Remove the local search totals and page report for this address?')) {
        localStorage.removeItem(key(s));
        localStorage.removeItem(pagesKey(s));
        draw();
      }
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv';
    input.onchange = async () => {
      try {
        const file = input.files[0];
        if (!file) return;
        if (b.dataset.pages) {
          const data = parsePages(await file.text(), s.last.url);
          if (
            confirm(
              'Save ' +
                data.rows.length +
                ' page paths for ' +
                s.last.url +
                ' in this browser? This replaces its previous page report.',
            )
          ) {
            localStorage.setItem(pagesKey(s), JSON.stringify({ ...data, imported: date(new Date()) }));
            draw();
          }
          return;
        }
        const lines = (await file.text()).trim().replaceAll('"', '').split(/\r?\n/);
        const head = lines.shift().split(',');
        const [day, c, i] = ['Date', 'Clicks', 'Impressions'].map((k) => head.indexOf(k));
        if (Math.min(day, c, i) < 0 || !lines.length)
          throw Error('Use Dates.csv with Date, Clicks and Impressions columns.');
        let clicks = 0,
          impressions = 0;
        const dates = new Set();
        for (const line of lines) {
          const fields = line.split(',');
          if (
            fields.length !== head.length ||
            !/^\d{4}-\d\d-\d\d$/.test(fields[day]) ||
            dates.has(fields[day]) ||
            ![fields[c], fields[i]].every((x) => /^\d+$/.test(x))
          )
            throw Error('Check the dates and totals in your CSV.');
          dates.add(fields[day]);
          clicks += Number(fields[c]);
          impressions += Number(fields[i]);
        }
        const sorted = [...dates].sort(),
          start = sorted[0],
          end = sorted.at(-1);
        if (
          confirm(
            'Use this report for ' +
              s.last.url +
              '? ' +
              start +
              ' – ' +
              end +
              ' · ' +
              clicks +
              ' clicks, ' +
              impressions +
              ' impressions. This replaces any previous totals.',
          )
        ) {
          localStorage.setItem(key(s), JSON.stringify({ clicks, impressions, start, end }));
          draw();
        }
      } catch (err) {
        alert(err.message);
      }
    };
    input.click();
  };
} catch {
  rows.textContent = 'Unable to load local project history.';
}
