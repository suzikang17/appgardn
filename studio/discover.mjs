import { esc } from './render.mjs';
const $ = (s) => document.getElementById(s);
const num = (n) => (n == null ? '—' : n.toLocaleString('en-US'));
const split = (id) => [
  ...new Set(
    $(id)
      .value.split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];
const selected = () => [...new Set(split('terms').map((x) => x.toLowerCase().replace(/\s+/g, ' ')))];
const links = (s) =>
  `<a href="/demand.html?site=${s}#lab">Niche research ↗</a><a href="/draft/${s}/">Open draft ↗</a>`;
async function api(path, data) {
  const res = await fetch(
    '/api/' + path,
    data
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }
      : {},
  );
  const value = await res.json();
  if (!res.ok) throw Error(value.error || 'Could not read archive.');
  return value;
}
const {
  rows,
  sites,
  studies = [],
} = await api('discover').catch((e) => {
  $('count').textContent = e.message;
  throw e;
});
const byTerm = new Map(rows.map((x) => [x.word, x]));
for (const site of sites) $('draft').add(new Option(site.name, site.slug));
for (const study of studies) $('draft').add(new Option('Research · ' + study.title, 'study/' + study.id));
const studyId = new URLSearchParams(location.search).get('study');
if (studies.some((s) => s.id === studyId)) $('draft').value = 'study/' + studyId;
const slug = new URLSearchParams(location.search).get('site');
if (sites.some((s) => s.slug === slug)) $('draft').value = slug;
let current;
function open() {
  current = sites.find((x) => x.slug === $('draft').value);
  const study = studies.find((x) => 'study/' + x.id === $('draft').value);
  const data = current?.opportunity ?? study;
  $('filter').value = study ? 'Shortlist only' : '';
  $('title').value = study?.title || '';
  $('new').hidden = !!current;
  $('terms').value = data?.terms.join('\n') || '';
  $('sources').value = data?.sources?.join('\n') || '';
  $('gap').value = data?.gap || '';
  $('hypothesis').value = data?.hypothesis || current?.hypothesis || '';
  $('search').value = study ? '' : data?.terms[0] || '';
  $('links').innerHTML = current ? links(current.slug) : '';
  $('save').textContent = current ? 'Save & open research →' : 'Create local experiment →';
  draw();
  analyze();
}
function draw() {
  const q = $('search').value.toLowerCase().trim(),
    signal = $('filter').value,
    sort = $('sort').value,
    chosen = selected();
  const score = (x) =>
    sort === 'signals' ? x.signal.filter((s) => s !== 'Tool ranks').length : (x[sort] ?? -Infinity);
  const matched = rows.filter(
    (r) =>
      r.word.includes(q) &&
      (!signal ||
        (signal === 'Shortlist only'
          ? chosen.includes(r.word)
          : signal === 'Rankings checked'
            ? r.top.length
            : r.signal.includes(signal))),
  );
  matched.sort((a, b) => score(b) - score(a) || (b.volume ?? -1) - (a.volume ?? -1));
  $('count').textContent = matched.length
    ? num(matched.length) + ' matching queries' + (matched.length > 100 ? ' · first 100 shown' : '')
    : 'No cached matches. Add variations or type a shortlist.';
  $('keywords').innerHTML = matched
    .slice(0, 100)
    .map(
      (r) =>
        `<tr><td><label><input type="checkbox" value="${esc(r.word)}" ${chosen.includes(r.word) ? 'checked' : ''}>${esc(r.word)}</label>${r.core && r.core !== r.word ? '<div>Grouped with “' + esc(r.core) + '”</div>' : ''}<div>${r.signal.join(' · ') || '—'}</div></td><td>${num(r.volume)}</td><td>${r.growth == null ? '—' : (r.growth > 0 ? '+' : '') + r.growth + '%'}</td><td>${num(r.kd)}</td></tr>`,
    )
    .join('');
}
function profile(r) {
  if (!r.page && !r.site) return '';
  return (
    '<div class="metrics">Linking domains · page ' +
    num(r.page?.referring) +
    ' / site ' +
    num(r.site?.referring) +
    '<br>Est. monthly visits · page ' +
    num(r.page?.traffic) +
    ' / site ' +
    num(r.site?.traffic) +
    '</div>'
  );
}
function analyze() {
  const terms = selected(),
    items = terms.map((t) => byTerm.get(t)).filter(Boolean),
    checked = items.filter((x) => x.top.length);
  const paired = new Set(),
    questions = new Map(),
    domains = new Map();
  const bump = (m, s) => m.set(s, (m.get(s) || 0) + 1);
  let appearances = 0;
  for (const item of checked) {
    for (const q of item.questions) bump(questions, q);
    for (const r of item.top.slice(0, 3)) bump(domains, r.domain);
    for (const pair of item.cards) {
      appearances++;
      paired.add(JSON.stringify(pair));
    }
  }
  function list(title, m) {
    return !m.size
      ? ''
      : `<h3>${title}</h3>${[...m]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4)
          .map(([s, n]) => `<div class="pair"><span>${esc(s)}</span><b>${n}</b></div>`)
          .join('')}`;
  }
  const ai = checked.filter((x) => x.ai).length;
  const grouped = items.filter((r) => r.core && r.core !== r.word);
  $('analysis').innerHTML =
    `<h3>${terms.length} selected · ${checked.length} rankings checked</h3><p>${terms.length - items.filter((r) => r.volume != null).length} missing volumes · ${terms.length - checked.length} missing rankings</p>` +
    (grouped.length
      ? `<p>DataForSEO groups ${grouped.length} selected phrases with other keywords. Search volumes may overlap. Avoid adding them together.</p>`
      : '') +
    (checked.length
      ? `<div class="brief">${ai} with a recorded AI overview · ${checked.filter((r) => r.signal.includes('Tool ranks')).length} with a tool keyword in a top-ten title. ${appearances ? appearances + ' shopping cards, ' + paired.size + ' distinct seller and title pairs.' : ''}</div>
 <p>Search features vary by data source. A missing feature may be unreported.</p>${list('Most frequent questions', questions)}${list('Top-three appearances by domain', domains)}`
      : '');
  $('rivals').innerHTML =
    checked
      .map(
        (x) =>
          `<h3>${esc(x.word)} · ${esc(x.updated)}</h3><p>${x.before.length ? 'Before organic results · ' + esc(x.before.join(', ').replaceAll('_', ' ')) : 'No preceding features recorded'}</p><ol>${x.top.map((r) => `<li>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title || r.domain)}</a>` : esc(r.title || r.domain)}${profile(r)}</li>`).join('')}</ol>`,
      )
      .join('') || '<p>Use Get data in Niche research to check rankings first.</p>';
}
$('draft').onchange = open;
for (const id of ['filter', 'sort', 'search']) $(id).oninput = draw;
$('terms').oninput = () => {
  draw();
  analyze();
};
$('keywords').onchange = (e) => {
  const t = new Set(selected());
  if (e.target.checked) t.add(e.target.value);
  else t.delete(e.target.value);
  $('terms').value = [...t].join('\n');
  if ($('filter').value === 'Shortlist only') draw();
  analyze();
};
$('expand').onclick = () => {
  const q = $('search').value.toLowerCase().trim();
  if (!q) {
    $('search').focus();
    return;
  }
  $('terms').value = [
    ...new Set([
      ...selected(),
      q,
      'best ' + q,
      q + ' for beginners',
      q + ' cost',
      q + ' alternatives',
      q + ' near me',
      q + ' calculator',
      q + ' comparison',
      'how to choose ' + q,
    ]),
  ].join('\n');
  draw();
  analyze();
};
$('pilot').onclick = async () => {
  try {
    const input = await api('pilot-input', { sources: split('sources') });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(input, null, 2)], { type: 'application/json' }),
    );
    link.download = (current?.slug || 'experiment') + '.pilot.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    $('pilot-status').textContent = 'Input prepared. No Apify job started.';
  } catch (e) {
    $('pilot-status').textContent = e.message;
  }
};
$('save').onclick = async () => {
  $('save').disabled = true;
  try {
    if (!current && !$('title').value.trim()) throw Error('Name your new site.');
    const result = await api('discover', {
      slug: current?.slug,
      name: $('title').value,
      terms: selected(),
      hypothesis: $('hypothesis').value,
      gap: $('gap').value,
      sources: split('sources'),
      rev: current?.rev || 0,
    });
    location.href = '/demand.html?site=' + result.slug + '#lab';
  } catch (e) {
    $('message').textContent = e.message;
  } finally {
    $('save').disabled = false;
  }
};
open();
