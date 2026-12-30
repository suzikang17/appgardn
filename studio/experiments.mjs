import { esc } from './render.mjs';
const rows = document.querySelector('#rows'),
  filter = document.querySelector('#filter');
const key = (s) => 'appgardn:performance:' + s.last.url;
const date = (d) =>
  new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const format = (n) => (n == null ? '—' : n.toLocaleString());
function card(s) {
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
 <div class="actions"><a href="/?site=${s.slug}">Edit site</a><a href="/draft/${s.slug}/" target="_blank">Preview draft ↗</a><a href="/?site=${s.slug}&tab=launch">Domains & launch</a>
 ${launch ? `<button data-slug="${s.slug}">Import Dates.csv</button>${metrics ? '<button data-clear="' + s.slug + '">Clear report</button>' : ''}` : ''}</div></section>`;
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
    const s = sites.find((s) => s.slug === (b.dataset.slug || b.dataset.clear));
    if (b.dataset.clear) {
      if (confirm('Remove the local search totals for this address?')) {
        localStorage.removeItem(key(s));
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
