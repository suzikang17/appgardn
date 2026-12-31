import { drawLab, setupLab } from './lab.mjs';
import { summary } from './demand-model.mjs';
import { importMarket, groupMarket } from './market.mjs';
import { displayMarket } from './market-view.mjs';
import { esc } from './render.mjs';
const $ = (s) => document.querySelector(s),
  slug = new URLSearchParams(location.search).get('site');
const runner = $('#runner'),
  frame = $('iframe'),
  signals = new Set();
let plan, timer;
function message(text, error = false) {
  const el = $('.toast');
  el.hidden = false;
  el.classList.toggle('warn', error);
  el.textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => (el.hidden = true), error ? 8000 : 3000);
}
const fmt = (n) => n.toLocaleString();
const date = (s) => new Date(s).toLocaleDateString();
const rate = (a, n) => ((100 * a) / n).toFixed(1) + '%';
const stat = (a, b) => '<strong>' + esc(a) + '</strong>' + esc(b);
const metric = (a, b) => '<div>' + esc(a) + '<b>' + esc(b) + '</b></div>';
const show = (arr, fn) =>
  arr
    .slice()
    .reverse()
    .map((x) => '<p>' + fn(x) + '</p>')
    .join('');
let research;
function draw() {
  const [title, reason] = summary(plan),
    r = plan.reports.at(-1);
  $('#advice').innerHTML = stat(title, reason);
  $('#progress').innerHTML = stat(fmt(r?.visits ?? 0) + ' / ' + fmt(plan.sample), 'Traffic test visits');
  $('#outcome').innerHTML = stat(plan.decisions.at(-1)?.choice ?? 'Undecided', 'Last decision');
  displayMarket(plan);
  drawLab(plan);
  const s = plan.sessions;
  $('#pilot').innerHTML =
    metric('Sessions', s.length) +
    metric('Engaged', s.filter((x) => x.engaged).length) +
    metric('Converted', s.filter((x) => x.converted).length);
  $('#notes').innerHTML =
    show(
      s,
      (x) =>
        date(x.at) +
        ' · ' +
        (x.converted ? 'Converted' : x.engaged ? 'Engaged' : 'No action') +
        (x.empty ? ' · Saw empty results' : '') +
        ' — ' +
        esc(x.note),
    ) || '<p>No sessions yet.</p>';
  $('#traffic').innerHTML = r
    ? '<p>' +
      esc(r.source) +
      '</p><div class="metrics">' +
      metric('Visits', fmt(r.visits)) +
      metric('Engaged', rate(r.actions, r.visits)) +
      metric('Converted', rate(r.clicks, r.visits)) +
      '</div>'
    : '<p>No recorded traffic yet. Public analytics collection is disconnected.</p>';
  $('#history').innerHTML = show(
    plan.reports,
    (x) =>
      esc(x.source) +
      ' · ' +
      fmt(x.visits) +
      ' visits, ' +
      fmt(x.actions) +
      ' engaged, ' +
      fmt(x.clicks) +
      ' converted',
  );
  $('#decisions').innerHTML = show(
    plan.decisions,
    (x) =>
      '<b>' +
      esc(x.choice) +
      '</b> · ' +
      date(x.at) +
      ' · ' +
      x.sessions +
      ' sessions · ' +
      x.report +
      ' reports<br>' +
      esc(x.note),
  );
}
function updateSession() {
  $('#signals').textContent =
    'Local session   /   ' +
    (signals.has('engaged') ? 'Engaged' : 'Waiting for activity') +
    (signals.has('empty') ? ' · Saw empty results' : '') +
    (signals.has('converted') ? ' · Converted' : '');
}
frame.onload = () => {
  if (!runner.open) return;
  frame.contentDocument.addEventListener('appgardn:demand', (e) => {
    signals.add(e.detail.step);
    updateSession();
  });
};
$('#run').onclick = () => {
  signals.clear();
  updateSession();
  $('#session').reset();
  $('#sessionError').textContent = '';
  runner.showModal();
  frame.src = '/draft/' + slug + '/';
};
$('#cancel').onclick = () => runner.close();
runner.onclose = () => frame.removeAttribute('src');
$('#files').onchange = async (e) => {
  try {
    const files = [...e.target.files];
    if (!files.length) return;
    const { keywords, details } = importMarket(
      await Promise.all(files.map(async (f) => JSON.parse(await f.text()))),
    );
    if (!keywords.length) throw Error('Select the corresponding volume or suggestions file too.');
    research = details;
    $('#keywordsForm').elements.words.value = keywords.map(([w, n]) => w + ',' + (n ?? '')).join('\n');
    $('#keywordsForm').elements.source.value = '';
    message('Read ' + keywords.length + ' phrases. Add the source and date to save.');
  } catch (err) {
    message(err.message, true);
  }
};
function bind(selector, action, convert) {
  const form = $(selector);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    try {
      const data = convert(Object.fromEntries(new FormData(form)));
      const r = await fetch('/api/demand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, rev: plan.rev, action, data }),
      });
      const value = await r.json();
      if (!r.ok) throw Error(value.error);
      plan = value;
      if (action === 'keywords') {
        research = undefined;
        $('#files').value = '';
        $('#query').value = '';
        $('#intent').value = '';
        $('#coverage').value = 'reported';
      }
      draw();
      if (action === 'session') runner.close();
      if (['decision', 'traffic', 'lead', 'partner'].includes(action)) form.reset();
      message('Saved locally');
    } catch (e) {
      if (runner.open) $('#sessionError').textContent = e.message;
      else message(e.message, true);
    } finally {
      button.disabled = false;
    }
  };
}
bind('#plan', 'plan', (d) => ({ ...d, sample: +d.sample, convert: +d.convert, engage: +d.engage }));
bind('#session', 'session', (d) => ({
  ...d,
  engaged: signals.has('engaged'),
  converted: signals.has('converted'),
  empty: signals.has('empty'),
}));
bind('#trafficForm', 'traffic', (d) => ({
  ...d,
  visits: +d.visits,
  actions: +d.actions,
  clicks: +d.clicks,
}));
bind('#lead', 'lead', (d) => d);
bind('#partner', 'partner', (d) => ({ ...d, rate: +d.rate }));
setupLab(
  slug,
  () => plan,
  (next) => {
    plan = next;
    research = undefined;
    $('#files').value = '';
    $('#keywordsForm').elements.source.value = plan.source;
    $('#keywordsForm').elements.words.value = plan.keywords
      .map(([w, n]) => w + ',' + (n ?? ''))
      .join('\n');
    draw();
  },
);
bind('#decision', 'decision', (d) => d);
bind('#keywordsForm', 'keywords', (d) => ({
  source: d.source,
  research: research ?? plan.research,
  keywords: d.words
    .split(/\r?\n/)
    .filter((w) => w.trim())
    .map((w) => {
      const m = w.trim().match(/^(.*),\s*(\d*)$/);
      return m ? [m[1], m[2] ? Number(m[2]) : null] : [w, null];
    }),
}));
$('#export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          {
            slug,
            ...plan,
            groups: groupMarket(plan).map((g) => ({
              group: g.name,
              monthly: g.volume,
              conflictingEstimates: g.mixed,
              phrases: g.members.map((m) => m.word),
            })),
          },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    ),
  );
  a.download = slug + '-demand.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
try {
  const r = await fetch('/api/demand/' + encodeURIComponent(slug)),
    site = await r.json();
  if (!r.ok) throw Error(site.error);
  plan = site.plan;
  $('#discover').href = '/discover.html?site=' + encodeURIComponent(slug);
  $('#editor').href = '/?site=' + slug;
  $('#name').textContent = site.name;
  $('#definition').textContent = site.ladder
    ? 'Engagement means checking ceiling and width together. A conversion means opening a candidate listing, including one needing verification.'
    : site.finder
      ? 'Engagement means checking width and depth. A conversion is opening a product listing with a fit check active.'
      : 'Searching, filtering, opening an entry or using a call to action counts as engagement. Clicking a call to action counts as a conversion.' +
        (!site.cta ? ' Check that your draft includes a linked resource or call to action.' : '');
  $('#task').textContent = site.ladder
    ? 'Ask a shopper to choose stall bars for a real room and explain which measurements still need verification.'
    : site.finder
      ? 'Ask a shopper to choose a stand for their setup. Watch without guiding them.'
      : 'Ask someone to solve the problem your site addresses. Watch which option they choose.';
  for (const key of ['hypothesis', 'sample', 'engage', 'convert'])
    $('#plan').elements[key].value = plan[key];
  $('#keywordsForm').elements.source.value = plan.source;
  $('#keywordsForm').elements.words.value = plan.keywords.map(([w, n]) => w + ',' + (n ?? '')).join('\n');
  draw();
  $('#board').hidden = false;
} catch (e) {
  $('#name').textContent = 'Cannot open experiment';
  message(e.message, true);
}
