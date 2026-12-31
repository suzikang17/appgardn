(async () => {
  const $ = (s) => document.querySelector(s);
  const payload = $('#payload');
  const base = payload ? 'http://127.0.0.1:4317' : '';
  if (payload)
    for (const link of document.querySelectorAll('header a'))
      link.href = base + link.getAttribute('href');
  const { date, ideas } = payload
    ? JSON.parse(payload.textContent)
    : await (await fetch('/api/ideas')).json();
  const status = $('[role=status]');
  if (!ideas.length) {
    status.textContent = 'No local ideas saved.';
    return;
  }
  $('#date').textContent = 'Idea library  /  ' + date;
  const esc = (x) =>
    String(x)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const categories = $('#category'),
    sort = $('#sort'),
    query = $('#search');
  for (const v of [...new Set(ideas.map((x) => x.category))].sort()) categories.add(new Option(v, v));
  const groups = { Picks: (x) => !!x.rank, 'All ideas': () => true };
  for (const v of new Set(ideas.map((x) => x.origin))) groups[v] = (x) => x.origin === v;
  let group = ideas.some(groups.Picks) ? 'Picks' : 'All ideas';
  for (const [v, match] of Object.entries(groups)) {
    const b = document.createElement('button');
    b.textContent = v + ' · ' + ideas.filter(match).length;
    b.dataset.filter = v;
    b.onclick = () => {
      group = v;
      query.value = '';
      categories.value = '';
      render();
    };
    $('nav').append(b);
  }
  const size = (x) => Math.max(...x.keywords.map(([, v]) => v ?? -1));
  function render() {
    for (const b of document.querySelectorAll('nav button'))
      b.setAttribute('aria-pressed', String(b.dataset.filter === group));
    const term = query.value.trim().toLowerCase();
    const results = ideas.filter(
      (x) =>
        groups[group](x) &&
        (!categories.value || categories.value === x.category) &&
        [x.title, x.summary, x.category, x.source, x.test, ...x.keywords.map(([q]) => q)]
          .join(' ')
          .toLowerCase()
          .includes(term),
    );
    results.sort((a, b) =>
      sort.value === 'volume'
        ? size(b) - size(a)
        : sort.value === 'name'
          ? a.title.localeCompare(b.title)
          : (a.rank ?? 99) - (b.rank ?? 99),
    );
    status.textContent = results.length + ' of ' + ideas.length + ' ideas';
    $('section').innerHTML =
      results
        .map(
          (
            x,
          ) => `<article><div><div class="meta">${x.rank ? '<small class="rank">Pick ' + esc(x.rank) + '</small>' : ''}<small>${esc(x.category)}</small> · ${esc(x.origin)}${x.source === 'New' ? '' : ' / ' + esc(x.source)}</div>
 <h2>${esc(x.title)}</h2><p>${esc(x.summary)}</p></div>
 <div><small>US searches per month</small><ul>${x.keywords.map(([q, n]) => `<li>${esc(q)} <b>${n == null ? '—' : esc(n.toLocaleString('en-US'))}</b></li>`).join('')}</ul>
 <p class="test"><strong>First test</strong> · ${esc(x.test)}</p></div>
 <footer>${x.reason ? `<details><summary>Why this pick?</summary><p>${esc(x.reason)}</p><p>Revenue idea · ${esc(x.model)}</p>${x.url?.startsWith('https://') ? `<a href="${esc(x.url)}" target="_blank" rel="noreferrer">${esc(x.example)} ↗</a>` : ''}</details>` : ''}
 <a href="${base}/?idea=${encodeURIComponent(x.slug)}">Open in Studio ↗</a></footer></article>`,
        )
        .join('') || '<p>No matches. Try a different search or select All ideas.</p>';
  }
  query.oninput = categories.onchange = () => {
    if (group === 'Picks') group = 'All ideas';
    render();
  };
  sort.onchange = render;
  render();
})().catch(() => {
  document.querySelector('[role=status]').textContent = 'Could not load the local idea library.';
});
