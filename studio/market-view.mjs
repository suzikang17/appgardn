import { groupMarket } from './market.mjs';
import { esc } from './render.mjs';
const $ = (s) => document.querySelector(s);
const num = (n) => (n == null ? '—' : n.toLocaleString('en-US'));
const title = (s) => (s ? esc(s[0].toUpperCase() + s.slice(1)) : '—');
const volume = (g) => (g.mixed ? 'Mixed' : num(g.volume));
const result = (r) => esc(r?.domain || r?.title || '—');
function history(m) {
  if (!m.months?.length) return '';
  const peak = Math.max(1, ...m.months.map((x) => x[1]));
  return (
    '<div class="history"><b>Monthly estimates</b><div class="bars">' +
    m.months
      .map(
        ([date, n]) =>
          '<div title="' +
          esc(date) +
          ' · ' +
          num(n) +
          '"><span>' +
          num(n) +
          '</span><i style="height:' +
          Math.round((n / peak) * 48) +
          'px"></i><small>' +
          date.slice(5) +
          '/' +
          date.slice(2, 4) +
          '</small></div>',
      )
      .join('') +
    '</div></div>'
  );
}
function detail(g) {
  const p = g.primary;
  const groups = g.members.length > 1 || p.core;
  const header = groups
    ? 'DataForSEO groups these phrases under “' + esc(g.name) + '”.'
    : p.labs
      ? 'No additional variants grouped in this import.'
      : 'No grouping data for this phrase.';
  return (
    '<div class="evidence"><div><b>Search phrases</b><p>' +
    header +
    (g.mixed ? ' Estimates differ. Review each phrase separately.' : '') +
    '</p><ul>' +
    g.members
      .map(
        (m) =>
          '<li>' +
          esc(m.word) +
          (g.mixed ? ' · ' + num(m.volume) : '') +
          (m.intent && m.intent !== g.intent ? ' · ' + title(m.intent) : '') +
          '</li>',
      )
      .join('') +
    '</ul></div><div><b>Organic competition</b>' +
    (g.checked
      .map(
        (m) =>
          '<p>' +
          esc(m.word) +
          ' · ' +
          esc(m.date) +
          '</p><ol>' +
          m.rivals.map((r) => '<li>' + result(r) + '</li>').join('') +
          '</ol>',
      )
      .join('') || '<p>No organic results imported for this group.</p>') +
    '<p>Ad competition measures advertiser interest. A low difficulty score alone cannot establish that a page will rank.</p></div><div><b>Representative phrase</b><p>' +
    esc(p.word) +
    '</p><p>Organic difficulty &nbsp; ' +
    (p.kd == null ? '—' : num(p.kd) + '/100') +
    '<br>Ad competition &nbsp; ' +
    title(p.ads) +
    '<br>Estimated ad cost per click &nbsp; ' +
    (p.cpc == null ? '—' : '$' + p.cpc.toFixed(2)) +
    '</p><p>Intent comes from DataForSEO Labs when available.</p></div></div>' +
    history(p)
  );
}
function suggest(g) {
  if (g.idea) return esc(g.idea);
  if (g.intent === 'informational') return 'Test a worked example and measure clicks to the next step.';
  if (g.intent === 'commercial') return 'Compare a shortlist and measure which options visitors explore.';
  if (g.intent === 'transactional')
    return 'Help shoppers narrow their choices and measure listing clicks.';
  if (g.intent === 'navigational')
    return 'Check whether searchers mainly want one brand before building a page.';
  return 'Review the leading results and test a page that answers a missing question.';
}
let groups = [];
function reset() {
  $('#query').value = '';
  $('#intent').value = '';
  $('#coverage').value = 'all';
}
function renderRows() {
  const q = $('#query').value.trim().toLowerCase(),
    intent = $('#intent').value,
    mode = $('#coverage').value;
  const found = groups.filter(
    (g) =>
      (!q || g.name.includes(q) || g.members.some((m) => m.word.includes(q))) &&
      (!intent || (g.intent || 'unknown') === intent) &&
      (mode === 'all' ||
        (mode === 'checked'
          ? g.checked.length
          : mode === 'missing'
            ? g.volume === null && !g.mixed
            : g.volume !== null || g.mixed)),
  );
  $('#count').textContent = found.length + ' of ' + groups.length + ' groups or standalone phrases';
  $('#keywords').innerHTML =
    found
      .map((g) => {
        const top = g.checked[0]?.rivals[0];
        return (
          '<tr><td><button type="button" class="expand" aria-expanded="false" data-index="' +
          groups.indexOf(g) +
          '">' +
          esc(g.name) +
          '</button>' +
          (g.members.length > 1 ? '<small>' + g.members.length + ' phrases</small>' : '') +
          '</td><td>' +
          volume(g) +
          '</td><td>' +
          title(g.intent) +
          '</td><td>' +
          title(g.primary.ads) +
          '</td><td>' +
          result(top) +
          '</td></tr>'
        );
      })
      .join('') || '<tr><td colspan="5">No groups match. Try resetting the filters.</td></tr>';
  $('.market .scroll').scrollTop = 0;
}
function toggle(button) {
  const row = button.closest('tr'),
    open = button.getAttribute('aria-expanded') === 'true';
  button.setAttribute('aria-expanded', String(!open));
  if (open) {
    row.nextElementSibling.remove();
    return;
  }
  row.insertAdjacentHTML(
    'afterend',
    '<tr class="detail"><td colspan="5">' + detail(groups[+button.dataset.index]) + '</td></tr>',
  );
}
$('#keywords').onclick = (e) => {
  const b = e.target.closest('.expand');
  if (b) toggle(b);
};
$('#query').oninput = renderRows;
$('#coverage').onchange = $('#intent').onchange = renderRows;
$('#resetSearch').onclick = () => {
  reset();
  renderRows();
};
$('#ideas').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  reset();
  $('#query').value = groups[+b.dataset.index].name;
  renderRows();
  const target = $('#keywords button[data-index="' + b.dataset.index + '"]');
  if (target) {
    toggle(target);
    target.focus({ preventScroll: true });
    $('.market .options').scrollIntoView({ block: 'start' });
  }
};
export function displayMarket(plan) {
  groups = groupMarket(plan);
  const measured = groups.filter((g) => g.volume !== null);
  $('#terms').textContent =
    plan.keywords.length +
    ' phrases · ' +
    measured.length +
    ' groups with volume · ' +
    groups.filter((g) => g.checked.length).length +
    ' with organic results';
  $('#source').textContent =
    plan.source || 'Import cached results or add keywords to start exploring demand.';
  $('#discovery').hidden = !groups.length;
  if (!groups.length) return;
  if (!measured.length && $('#coverage').value === 'reported') $('#coverage').value = 'all';
  const picks = measured.filter((g) => g.idea);
  const ideas = (
    picks.length ? picks : measured.filter((g) => g.intent !== 'navigational' && g.volume > 0)
  ).slice(0, 3);
  $('#discovery h3').hidden = !ideas.length;
  $('#ideas').innerHTML = ideas
    .map(
      (g) =>
        '<button data-index="' +
        groups.indexOf(g) +
        '"><span>' +
        esc(g.name) +
        ' ↘</span><strong>' +
        volume(g) +
        ' <small>/ month</small></strong><span>' +
        suggest(g) +
        '</span></button>',
    )
    .join('');
  renderRows();
}
