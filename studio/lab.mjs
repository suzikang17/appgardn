import { esc } from './render.mjs';
import { groupMarket } from './market.mjs';
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const number = (n) => (n == null ? '—' : Math.round(n).toLocaleString('en-US'));
const money = (n) => '$' + Number(n.toFixed(6));
const signals = {
  discussion: 'Discussion',
  specialist: 'Small link profile',
  constraint: 'Specific need',
  tool: 'Existing tool',
  unchecked: 'Unchecked',
};
let plan, sites, gaps, quote;
const batch = $('#batch'),
  field = batch.elements.input,
  mode = batch.elements.mode;
function pane(id) {
  for (const el of all('.pane')) el.hidden = el.id !== id;
  for (const button of all('[data-pane]'))
    button.setAttribute('aria-pressed', String(button.dataset.pane === id));
}
function invalidate() {
  quote = null;
  $('#estimate').textContent = '';
  $('#purchase').hidden = true;
}
function fill(step, items) {
  invalidate();
  mode.value = step;
  field.value = items.join('\n');
  pane('collect');
  field.focus();
}
function appearances(domain) {
  const matches = [];
  for (const word of plan.research ?? [])
    for (const [i, r] of (word.rivals ?? []).entries()) {
      if (r.domain === domain) matches.push({ query: word.word, rank: r.rank ?? i + 1, title: r.title });
    }
  return matches.sort((a, b) => a.rank - b.rank);
}
function classify(g) {
  const flags = [];
  const hits = g.checked.flatMap((m) => m.rivals);
  if (
    hits.some(
      (r) =>
        /reddit\.com|forum\.|quora\.com|stackexchange|discogs\.com/.test(r.domain) ||
        /^(anybody |how do |suggestions for|recommendations for|any good|is the |what are |help me )/i.test(
          r.title,
        ),
    )
  )
    flags.push('discussion');
  if (
    hits.some((r) => {
      const n = sites.get(r.domain)?.referring;
      return n != null && n <= 100;
    })
  )
    flags.push('specialist');
  if (
    g.members.some(
      (m) =>
        m.word.split(' ').length >= 2 &&
        /\b(without|under|over|fits?|floating|desktop|kallax|width|clearance|dual|wall|drawers|wheels|doors|sizing|dimensions|how|vs|compatible|small|narrow|depth|height|replacement|size|corner|compact|limit)\b/i.test(
          m.word,
        ),
    )
  )
    flags.push('constraint');
  if (hits.some((r) => /calculator|finder|configurator|planner|comparison tool/i.test(r.title)))
    flags.push('tool');
  if (!hits.length) flags.push('unchecked');
  return flags;
}
function drawGaps() {
  const filter = $('#gapFilter').value;
  $('#gapRows').innerHTML =
    gaps
      .map(({ g, flags }, i) => {
        if (filter !== 'all' && !flags.includes(filter)) return '';
        const evidence = g.checked
          .map(
            (m) =>
              '<p>' +
              esc(m.word) +
              ' · ' +
              esc(m.date) +
              '</p><ol>' +
              m.rivals
                .map(
                  (r) =>
                    '<li>' +
                    esc(r.title) +
                    ' <small>' +
                    esc(r.domain || 'Domain unavailable') +
                    (sites.get(r.domain)?.referring != null
                      ? ' · ' + number(sites.get(r.domain).referring) + ' linking domains'
                      : '') +
                    '</small></li>',
                )
                .join('') +
              '</ol>',
          )
          .join('');
        return (
          '<details><summary><strong>▸ ' +
          esc(g.name) +
          '</strong>' +
          flags.map((f) => '<span>' + signals[f] + '</span>').join('') +
          '<b>' +
          (g.mixed ? 'Mixed' : g.volume == null ? 'Unreported' : number(g.volume) + ' / mo') +
          '</b></summary>' +
          (evidence || '<p>Compare the top search results before treating this as an opportunity.</p>') +
          '<button data-rank="' +
          i +
          '">Check rankings</button> <button data-idea="' +
          i +
          '">Note a gap</button></details>'
        );
      })
      .join('') ||
    '<p>No matching queries yet. Start with Get data or import saved results under Search demand.</p>';
}
function cards(entries, kind) {
  if (!entries?.length)
    return kind === 'lead'
      ? '<p>Save your first idea below. Try a question people solve by visiting several sites or building a spreadsheet.</p>'
      : '<p>No verified programs yet. Look for official merchant terms and equipment suppliers with published rates.</p>';
  return (
    '<div class="cards">' +
    entries
      .map((x) => {
        const info =
          kind === 'lead'
            ? esc(x.query) + ' · ' + number(new Map(plan.keywords).get(x.query)) + ' / mo'
            : x.kind === 'unknown'
              ? 'Rate unconfirmed'
              : (x.kind === 'ceiling' ? 'Up to ' : '') + x.rate + '% commission';
        return (
          '<article><strong>' +
          esc(x.name) +
          '</strong><small>' +
          info +
          '</small><p>' +
          esc(x.note) +
          '</p><a target="_blank" rel="noopener noreferrer" href="' +
          esc(x.url) +
          '">' +
          esc(new URL(x.url).hostname.replace(/^www\./, '')) +
          ' ↗</a></article>'
        );
      })
      .join('') +
    '</div>'
  );
}
export function drawLab(next) {
  plan = next;
  sites = new Map((plan.competitors ?? []).map((c) => [c.domain, c]));
  const domains = new Set(sites.keys());
  const words = (plan.research ?? []).filter((m) => m.rivals?.length);
  for (const m of words) for (const r of m.rivals) if (r.domain) domains.add(r.domain);
  $('#labStats').textContent = words.length + ' searches checked · ' + sites.size + ' domains profiled';
  const brief = plan.opportunity;
  $('#opportunity').hidden = !brief;
  if (brief) {
    const terms = brief.terms;
    const volumes = new Map(plan.keywords);
    const missing = terms.filter((t) => volumes.get(t) == null);
    const unchecked = terms.filter((t) => !words.some((w) => w.word === t));
    const html =
      '<article><strong>Experiment brief</strong><p>' +
      esc(brief.gap) +
      '</p><p>' +
      esc(plan.hypothesis) +
      '</p>' +
      (missing.length
        ? '<button id="missingVolume">Review ' + missing.length + ' missing volumes</button> '
        : '') +
      (unchecked.length
        ? '<button id="missingSerp">Review next ' + Math.min(10, unchecked.length) + ' rankings</button>'
        : '') +
      (missing.length || unchecked.length
        ? '<p>Check the cost in Get data before running.</p>'
        : '<p>All ' + terms.length + ' shortlisted searches have volume and ranking data.</p>') +
      '</article>';
    $('#opportunity').innerHTML = html;
    if (missing.length) $('#missingVolume').onclick = () => fill('volume', missing);
    if (unchecked.length) $('#missingSerp').onclick = () => fill('rankings', unchecked.slice(0, 10));
  }
  $('#leads').innerHTML = cards(plan.leads, 'lead');
  $('#partners').innerHTML = cards(plan.partners, 'partner');
  $('#searchWords').innerHTML = plan.keywords
    .map(([w]) => '<option value="' + esc(w) + '"></option>')
    .join('');
  const groups = groupMarket(plan);
  const saved = new Set((plan.leads ?? []).map((x) => x.query));
  const priority = (g) => (g.members.some((m) => saved.has(m.word)) ? 1 : 0);
  gaps = groups
    .map((g) => ({ g, flags: classify(g) }))
    .sort(
      (a, b) =>
        Boolean(b.g.checked.length) - Boolean(a.g.checked.length) ||
        priority(b.g) - priority(a.g) ||
        b.flags.length - a.flags.length,
    );
  drawGaps();
  const rivals = [...domains].map((domain) => ({
    ...sites.get(domain),
    domain,
    matches: appearances(domain),
  }));
  rivals.sort(
    (a, b) =>
      Number(!!b.checked) - Number(!!a.checked) ||
      (a.referring ?? Infinity) - (b.referring ?? Infinity) ||
      b.matches.length - a.matches.length,
  );
  $('#rivalRows').innerHTML =
    rivals
      .map(
        (r) =>
          '<tr><td><input type="checkbox" aria-label="Select ' +
          esc(r.domain) +
          '" value="' +
          esc(r.domain) +
          '"><button data-domain="' +
          esc(r.domain) +
          '">' +
          esc(r.domain) +
          '</button></td><td>' +
          new Set(r.matches.map((m) => m.query)).size +
          '</td><td>' +
          number(r.matches[0]?.rank) +
          '</td><td>' +
          number(r.traffic) +
          '</td><td>' +
          number(r.referring) +
          '</td><td>' +
          number(r.links) +
          '</td></tr>',
      )
      .join('') || '<tr><td colspan="6">Check rankings or enter domains under Get data.</td></tr>';
  $('#runs').innerHTML =
    (plan.runs ?? [])
      .slice()
      .reverse()
      .map(
        (r) =>
          '<p>' +
          esc(r.at.slice(0, 10)) +
          ' · ' +
          esc(r.mode) +
          ' · ' +
          r.cache.length +
          ' saved responses · ' +
          (r.cost == null ? '' : money(r.cost) + ' · ') +
          esc(r.terms.slice(0, 4).join(', ')) +
          '</p>',
      )
      .join('') || '<p>No runs yet.</p>';
}
function earnings() {
  const fields = all('#calculator input');
  const [v, out, buy, order, cut] = fields.map((f) => f.valueAsNumber);
  const sales = (v * out * buy) / 10000;
  $('#earnings').textContent = fields.every((f) => f.value !== '' && f.checkValidity())
    ? sales.toFixed(2) +
      ' expected sales · $' +
      ((sales * order * cut) / 100).toFixed(2) +
      ' estimated monthly commission'
    : 'Enter valid values for all five assumptions.';
}
export function setupLab(slug, getPlan, update) {
  pane('gaps');
  for (const b of all('[data-pane]')) b.onclick = () => pane(b.dataset.pane);
  $('#gapFilter').onchange = drawGaps;
  $('#gapRows').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const g = gaps[+(b.dataset.rank ?? b.dataset.idea)].g,
      word = g.checked[0]?.word ?? g.primary.word;
    if (b.dataset.rank !== undefined) fill('rankings', [word]);
    else {
      $('#leadEditor').open = true;
      $('#lead').elements.query.value = word;
      $('#lead').elements.name.focus();
    }
  };
  $('#compare').onclick = () =>
    fill(
      'domains',
      all('#rivalRows input:checked').map((n) => n.value),
    );
  $('#rivalRows').onclick = (e) => {
    const d = e.target.closest('button')?.dataset.domain;
    if (!d) return;
    $('#appearances').innerHTML =
      '<b>' +
      esc(d) +
      '</b>' +
      (appearances(d)
        .map((x) => '<p>#' + x.rank + ' · ' + esc(x.query) + ' — ' + esc(x.title) + '</p>')
        .join('') || '<p>No matches among the stored results.</p>');
  };
  $('#partner').onreset = () => ($('#partner').elements.rate.disabled = false);
  $('#partner').elements.kind.onchange = () =>
    ($('#partner').elements.rate.disabled = $('#partner').elements.kind.value === 'unknown');
  $('#calculator').oninput = earnings;
  earnings();
  $('#expandSeed').onclick = () => {
    const seed = $('#topic').value.trim();
    if (!seed) {
      $('#topic').focus();
      return;
    }
    const lines = $('#patterns')
      .value.split(/\r?\n/)
      .map((v) => v.trim())
      .filter(Boolean)
      .map((v) => (v.includes('*') ? v.replaceAll('*', () => seed) : seed + ' ' + v));
    fill('volume', [...new Set([seed, ...lines])]);
  };
  batch.oninput = invalidate;
  async function run(token) {
    const btn = batch.querySelector('button'),
      buy = $('#purchase'),
      info = $('#estimate');
    const input = field.value,
      step = mode.value;
    btn.disabled = buy.disabled = field.disabled = mode.disabled = true;
    info.textContent = token ? 'Loading research…' : 'Checking saved results…';
    try {
      const response = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, rev: getPlan().rev, mode: step, input, token }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      invalidate();
      if (data.quote) {
        quote = data.quote;
        const targets = new Set(
          quote.requests.flatMap((r) => r.task.targets ?? r.task.keywords ?? [r.task.keyword]),
        );
        info.textContent =
          quote.reused +
          ' cached responses · ' +
          quote.requests.length +
          ' new API calls · Estimated cost ' +
          money(quote.estimate) +
          (targets.size ? '\nNew lookups · ' + [...targets].join(', ') : '');
        buy.textContent = targets.size
          ? 'Run paid research · about ' + money(quote.estimate)
          : 'Load cached results';
        buy.hidden = false;
      } else {
        update(data.plan);
        info.textContent =
          'Saved locally. New DataForSEO spend ' +
          money(data.cost) +
          '. Open ' +
          (step === 'domains' ? 'Competitors' : 'Find gaps') +
          ' to review.';
      }
    } catch (e) {
      invalidate();
      info.textContent = e.message;
    } finally {
      btn.disabled = buy.disabled = field.disabled = mode.disabled = false;
    }
  }
  batch.onsubmit = (e) => {
    e.preventDefault();
    run();
  };
  $('#purchase').onclick = () => {
    if (quote) run(quote.token);
  };
}
