(() => {
  const $ = (id) => document.getElementById(id);
  const engage = () =>
    document.dispatchEvent(new CustomEvent('appgardn:demand', { detail: { step: 'engaged' } }));
  if ($('kit')) {
    const kit = $('kit'),
      controls = [...kit.querySelectorAll('select')],
      output = kit.querySelector('output');
    function update() {
      const totals = new Map();
      let count = 0,
        unknown = 0,
        from = false;
      for (const control of controls) {
        const selected = control.selectedOptions[0],
          { unit, cents, from: minimum } = selected.dataset;
        if (!selected.value) continue;
        count++;
        if (!unit) {
          unknown++;
          continue;
        }
        totals.set(unit, (totals.get(unit) || 0) + Number(cents));
        from ||= minimum === 'true';
      }
      const amount = [...totals.entries()]
        .map(([currency, cents]) =>
          new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100),
        )
        .join(' + ');
      output.textContent = !count
        ? 'Choose an item'
        : (from ? 'From ' : '') +
          (amount || 'Prices unlisted') +
          (unknown ? ' · ' + unknown + ' to confirm' : '');
      $('print-kit').disabled = $('clear-kit').disabled = !count;
    }
    kit.hidden = false;
    kit.onchange = () => {
      update();
      engage();
    };
    $('clear-kit').onclick = () => {
      for (const control of controls) control.selectedIndex = 0;
      update();
    };
    $('print-kit').onclick = () => window.print();
    update();
  }
  if ($('reader')) {
    const sets = $('sets'),
      amount = $('amount'),
      unit = $('unit');
    sets.closest('.formula').hidden = false;
    function show() {
      const a = Number(sets.value),
        b = Number(amount.value),
        timed = unit.value === 'seconds',
        sides = unit.value === 'side';
      const words = (num, s) => `${num} ${s}${num === 1 ? '' : 's'}`;
      $('readout').textContent =
        words(a, 'set') +
        ' of ' +
        words(b, timed ? 'second' : 'rep') +
        (sides ? ' on each side' : '') +
        '. That’s ' +
        words(a * b * (sides ? 2 : 1), timed ? 'second' : 'rep') +
        ' in total.';
      const grid = $('graphic');
      grid.replaceChildren();
      for (let i = 0; i < a; i++) {
        const row = document.createElement('div');
        const title = document.createElement('span');
        title.textContent = 'Set ' + (i + 1);
        row.append(title);
        if (timed || b > 20 || sides) {
          const bar = document.createElement('b');
          bar.textContent = timed ? b + ' s' : sides ? b + ' left + ' + b + ' right' : b + ' reps';
          row.append(bar);
        } else for (let j = 0; j < b; j++) row.append(document.createElement('i'));
        grid.append(row);
      }
      const link = $('to-cards'),
        url = new URL(link.href);
      url.search = new URLSearchParams({ sets: a, reps: b });
      link.href = url;
      link.hidden = timed || sides;
    }
    $('reader').addEventListener('change', () => {
      show();
      engage();
    });
    show();
  }
  if ($('cards')) {
    const query = new URLSearchParams(location.search);
    const choice = $('pick'),
      sets = $('cardsets'),
      reps = $('cardreps');
    if ([...choice.options].some((o) => o.value === query.get('move'))) choice.value = query.get('move');
    for (const [input, key] of [
      [sets, 'sets'],
      [reps, 'reps'],
    ]) {
      input.required = true;
      const num = Number(query.get(key));
      if (Number.isInteger(num) && num >= 1 && num <= Number(input.max)) input.value = num;
    }
    function refresh() {
      const valid = sets.validity.valid && reps.validity.valid;
      $('print').disabled = !valid;
      for (const sheet of document.querySelectorAll('.sheet')) {
        sheet.hidden = sheet.dataset.move !== choice.value;
        if (sheet.hidden) continue;
        sheet.querySelector('.count').textContent = valid ? sets.value + ' × ' + reps.value : 'Check numbers';
        const list = sheet.querySelector('.check-set');
        list.replaceChildren();
        if (valid)
          for (let i = 1; i <= Number(sets.value); i++) {
            const label = document.createElement('label'),
              box = document.createElement('input');
            box.type = 'checkbox';
            label.append(box, ' Set ' + i);
            list.append(label);
          }
      }
    }
    const controls = choice.closest('.card-tools');
    controls.hidden = false;
    controls.oninput = refresh;
    controls.onchange = engage;
    refresh();
    $('print').onclick = () => {
      engage();
      window.print();
    };
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('a[data-action="download"],.gear a.away,.ladder-item .listing')) engage();
  });
})();

// Keep room measurements out of server logs and referral URLs.
const quickFit = document.querySelector('#quick-fit');
if (quickFit) {
  quickFit.hidden = false;
  quickFit.addEventListener('submit', (e) => {
    e.preventDefault();
    const url = new URL(quickFit.action);
    url.hash = 'room=' + [quickFit.elements.ceiling.value, quickFit.elements.width.value].join(',');
    location.assign(url);
  });
}

// Events contain catalog identifiers only. Outbound clicks do not establish a sale.
function trackCatalog(event) {
  if (event.type === 'auxclick' && event.button !== 1) return;
  const link = event.target.closest('a[href]');
  if (!link) return;
  const product = link.dataset.retailer;
  const kind = product
    ? 'retailer_click'
    : link.matches('.study-image a')
      ? 'room_hotspot'
      : link.pathname.split('/').pop().startsWith('item-')
        ? 'view_item'
        : null;
  if (!kind) return;
  if (
    product &&
    event.isTrusted &&
    location.hostname === 'scandinavian.fit' &&
    !navigator.globalPrivacyControl &&
    navigator.doNotTrack !== '1'
  ) {
    // Keep the merchant link independent of the collector.
    const url = new URL('catalog-click', location.origin);
    fetch(url, {
      method: 'POST',
      keepalive: true,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      body: product + '|' + document.body.dataset.page,
    }).catch(() => {});
  }
  document.dispatchEvent(
    new CustomEvent('scandinavian:catalog', {
      detail: {
        event: kind,
        page: document.body.dataset.page,
        product: product || (kind === 'view_item' ? link.pathname.split('/').pop() : null),
        retailer: product ? link.hostname : null,
        hotspot: kind === 'room_hotspot' ? link.hash : null,
      },
    }),
  );
}
document.addEventListener('click', trackCatalog);
document.addEventListener('auxclick', trackCatalog);

// Use the original published dimensions on every conversion.
const sizeToggle = document.querySelector('.size-toggle');
if (sizeToggle) {
  const sizes = [...document.querySelectorAll('.gear .size')].map((cell) => ({
    cell, metric: cell.textContent,
  }));
  if (sizes.every(({ metric }) => /^\d+(?:\.\d+)?( × \d+(?:\.\d+)?){2} cm$/.test(metric))) {
    sizeToggle.hidden = false;
    let inches = false;
    sizeToggle.onclick = () => {
      inches = !inches;
      for (const { cell, metric } of sizes) {
        cell.textContent = inches
          ? metric.slice(0, -3).split(' × ').map((x) => (Number(x) / 2.54).toFixed(1)).join(' × ') + ' in'
          : metric;
      }
      sizeToggle.textContent = inches ? 'Show centimeters' : 'Show inches';
    };
  }
}

(() => {
  const page = document.body.dataset.page;
  if (page === '404' || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  // Coarse source only. No referrer, query, room dimensions or persistent identifier is sent.
  function source() {
    if (!document.referrer) return 'unknown';
    const origin = new URL(document.referrer);
    if (origin.origin === location.origin) return 'internal';
    return /^(www\.)?(google\.com|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(origin.hostname)
      ? 'search' : 'referral';
  }
  const channel = source();
  const seen = new Set();
  function record(action) {
    if (seen.has(action)) return;
    seen.add(action);
    document.dispatchEvent(new CustomEvent('scandinavian:traffic', { detail: { page, action, channel } }));
    if (location.hostname !== 'scandinavian.fit') return;
    fetch('/catalog-traffic', {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
      body: [page, action, channel].join('|'),
    }).catch(() => {});
  }
  function visible() {
    if (document.visibilityState === 'visible') record('view');
  }
  visible();
  document.addEventListener('visibilitychange', visible);
  document.addEventListener('appgardn:finder', ({ detail }) => {
    if (['match', 'no_match'].includes(detail.step)) record('room_check');
  });
  document.addEventListener('change', (e) => {
    if (e.isTrusted && e.target.matches('#kit select') && e.target.value) record('budget_use');
  });
  document.addEventListener('click', (e) => {
    if (e.isTrusted && e.target.closest('a[data-action="download"]')) record('journal_download');
  });
})();
