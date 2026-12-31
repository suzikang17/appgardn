(() => {
  const $ = (s) => document.querySelector(s),
    form = $('#measure form'),
    catalog = JSON.parse($('#ladder-data').textContent);
  const rows = [...document.querySelectorAll('.ladder-item')],
    sort = $('#sort-ladders'),
    panel = $('#compare-panel'),
    excluded = $('#excluded');
  const unverified = $('#unverified');
  let showUnverified = false;
  const chosen = new Set();
  let current = [],
    showExcluded = false,
    demo = false;
  const send = (step) => document.dispatchEvent(new CustomEvent('appgardn:finder', { detail: { step } }));
  let metric = false;
  const published = $('#published-only'),
    owners = $('#owner-only');
  const fields = ['ceiling', 'width', 'depth'];
  const round = (n) => Number(n.toFixed(3));
  const measurement = (n, cm) =>
    n == null ? 'Unlisted' : metric ? round(cm || n * 2.54) + ' cm' : round(n) + '″';
  const widest = (p) => Math.max(p.width, p.baseWidth || 0, p.attachmentWidth || 0);
  const inputs = () => {
    const q = Object.fromEntries(new FormData(form));
    for (const k of fields) {
      const field = form.elements[k];
      q[k] = Number(field.dataset.inches ?? Number(q[k]) / (metric ? 2.54 : 1));
    }
    q.budget = Number(q.budget);
    return q;
  };
  // Keep the thresholds in the unit originally entered for each measurement.
  // Changing the display should never flip a borderline decision.
  const less = (key, n, inch, cm) => {
    const inCm = (form.elements[key].dataset.enteredUnit ?? (metric ? 'cm' : 'in')) === 'cm';
    return n + 1e-7 < (cm && inCm ? cm / 2.54 : inch);
  };
  const question = (p, q) => {
    const space = [
      q.ceiling && measurement(q.ceiling) + ' ceiling height',
      q.width && measurement(q.width) + ' clear width',
      q.depth && measurement(q.depth) + ' available depth',
    ].filter(Boolean);
    return (
      'I’m considering the ' +
      p.name +
      '. ' +
      (space.length ? 'My room has ' + space.join(', ') + '. ' : '') +
      'Could you send the current installation drawing and confirm the following for this configuration? ' +
      (p.missing || 'Mount, ceiling minimum, width and depth.') +
      ' Please include any extra clearance needed for use.'
    );
  };
  function assess(p, q) {
    const reasons = [],
      check = [];
    if (q.mount && q.mount !== p.mount) reasons.push('Different mounting type');
    if (q.ceiling) {
      if (less('ceiling', q.ceiling, p.height, p.heightCm)) reasons.push('Frame exceeds ceiling');
      else if (p.minimum && less('ceiling', q.ceiling, p.minimum, p.minimumCm))
        reasons.push('Needs ' + measurement(p.minimum, p.minimumCm) + ' minimum ceiling');
      else if (!p.minimum) check.push('minimum ceiling unknown');
      else if (p.series) check.push('confirm series minimum for this model');
      if (p.altHeight && q.ceiling < p.altHeight) check.push('shorter frame only');
    }
    if (q.width) {
      if (less('width', q.width, widest(p), p.attachmentWidthCm || p.widthCm))
        reasons.push(
          (p.baseWidth ? 'Base' : p.attachmentWidth ? 'Pull-up bar' : p.widthNote ? 'Rung span' : 'Frame') +
            ' needs ' +
            measurement(widest(p), p.attachmentWidthCm || p.widthCm) +
            ' width',
        );
      else if (p.widthNote) check.push('overall width unknown');
      if (p.optionalWidth && less('width', q.width, p.optionalWidth))
        check.push('optional backer board needs ' + measurement(p.optionalWidth) + ' width');
      if (p.mount === 'Freestanding' && !p.baseWidth) check.push('base width unknown');
    }
    if (q.depth) {
      if (p.minDepth && less('depth', q.depth, p.minDepth, p.minDepthCm))
        reasons.push('Bar alone needs at least ' + measurement(p.minDepth, p.minDepthCm) + ' depth');
      else if (!p.depth) check.push(p.minDepth ? 'total depth unknown' : 'depth unknown');
      else if (less('depth', q.depth, p.depth, p.depthCm))
        reasons.push('Needs ' + measurement(p.depth, p.depthCm) + ' depth');
    }
    if (q.budget) {
      if (!p.price) check.push('price unknown');
      else if (p.price > q.budget) reasons.push('Over budget');
      else if (p.fromPrice) check.push('starting price only');
    }
    if (p.warning) check.push('mounting guidance conflicts');
    if (!q.ceiling) check.push('ceiling unchecked');
    if (!q.width) check.push('width unchecked');
    const rank = reasons.length ? 2 : check.length ? 1 : 0;
    const message = reasons.length
      ? reasons.join(' · ')
      : check.length
        ? 'Verify — ' + check.join(' · ')
        : 'Meets the measurements checked';
    return { rank, message };
  }
  function compare() {
    const ids = [...chosen],
      items = ids.map((i) => catalog[i]);
    for (const [i, el] of rows.entries()) {
      const box = el.querySelector('input');
      box.checked = chosen.has(i);
      box.disabled = !box.checked && chosen.size >= 3;
    }
    panel.replaceChildren();
    panel.hidden = !chosen.size;
    if (!chosen.size) return;
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.textContent = 'Clear comparison';
    clear.onclick = () => {
      chosen.clear();
      compare();
    };
    panel.append(
      document.createTextNode(
        chosen.size === 1 ? 'Pick another model to compare. ' : 'Comparing ' + chosen.size + ' models ',
      ),
      clear,
    );
    if (chosen.size === 1) return;
    const table = document.createElement('table');
    function line(title, values, header = false) {
      const tr = table.insertRow();
      for (const [i, v] of [title, ...values].entries()) {
        const cell = document.createElement(i === 0 || header ? 'th' : 'td');
        cell.textContent = v;
        tr.append(cell);
      }
    }
    line(
      'Model',
      items.map((p) => p.name),
      true,
    );
    line(
      'Price',
      items.map((p) => (p.price ? (p.fromPrice ? 'From ' : '') + '$' + p.price : 'Unknown')),
    );
    line(
      'Materials & options',
      items.map((p) => p.materials || 'Unlisted'),
    );
    line(
      'Mount',
      items.map((p) => p.mount),
    );
    line(
      'Height',
      items.map(
        (p) => measurement(p.height, p.heightCm) + (p.altHeight ? ' or ' + measurement(p.altHeight) : ''),
      ),
    );
    line(
      'Frame width',
      items.map((p) => measurement(p.width, p.widthCm)),
    );
    line(
      'Width checked',
      items.map(
        (p) =>
          measurement(widest(p), p.attachmentWidthCm || p.widthCm) + (p.widthNote ? ' (rungs only)' : ''),
      ),
    );
    line(
      'Base width',
      items.map((p) => (p.mount === 'Wall' ? '—' : measurement(p.baseWidth))),
    );
    line(
      'Depth',
      items.map((p) =>
        p.minDepth ? 'At least ' + measurement(p.minDepth, p.minDepthCm) : measurement(p.depth, p.depthCm),
      ),
    );
    line(
      'Min. ceiling',
      items.map((p) => measurement(p.minimum, p.minimumCm) + (p.series ? ' (series)' : '')),
    );
    line(
      'Mounting',
      items.map((p) => p.installation || 'Unlisted'),
    );
    line(
      'Hardware',
      items.map((p) => p.hardware || 'Unlisted'),
    );
    line(
      'Still to verify',
      items.map((p) => p.missing || 'Ask seller'),
    );
    if (items.some((p) => p.feedback))
      line(
        'Owner feedback',
        items.map(({ feedback: f }) =>
          f ? f.sample + ' of ' + f.listed + ' reviews read. ' + f.summary : 'No summary',
        ),
      );
    if (items.some((p) => p.warning))
      line(
        'Caution',
        items.map((p) => p.warning || '—'),
      );
    if (current.length)
      line(
        'Room check',
        ids.map((i) => current[i].message),
      );
    line(
      'Notes',
      items.map((p) => p.note),
    );
    panel.append(table);
  }
  function draw() {
    const counts = [0, 0, 0],
      active = !!current.length;
    const room = inputs();
    const ordered = rows.map((row, i) => {
      const { rank, message } = current[i] || { rank: 0, message: '' };
      const filtered = (published.checked && !catalog[i].minimum) || (owners.checked && !catalog[i].feedback);
      if (!filtered) counts[rank]++;
      row.hidden = filtered || (unverified && rank === 1 && !showUnverified) || (rank === 2 && !showExcluded);
      row.querySelector('textarea').value = question(catalog[i], room);
      row.querySelector('.ask [role=status]').textContent = '';
      row.dataset.rank = String(rank);
      const status = row.querySelector('.verdict');
      status.hidden = !active;
      status.textContent = message;
      const value =
        sort.value === 'default'
          ? i
          : sort.value === 'width'
            ? widest(catalog[i])
            : (catalog[i][sort.value] ?? Infinity);
      return { rank, value, row };
    });
    ordered.sort((a, b) => a.rank - b.rank || a.value - b.value);
    $('#model-list').append(...ordered.map((x) => x.row));
    const total = counts.reduce((a, b) => a + b, 0);
    $('#found').textContent = active
      ? unverified
        ? counts[0] + (counts[0] === 1 ? ' model meets' : ' models meet') + ' your checks'
        : counts[0] + counts[1] + ' of ' + total + ' candidates'
      : owners.checked
        ? total + ' with feedback'
        : published.checked
          ? total + ' with a published minimum'
          : 'All ' + catalog.length + ' models';
    $('#room-summary').textContent = active
      ? (unverified
          ? 'Only the criteria entered were checked. '
          : counts[0] + ' meet the measurements checked · ') +
        counts[1] +
        ' need verification · ' +
        counts[2] +
        ' ruled out. ' +
        (!counts[0] && !counts[1] ? 'Try a larger space or clear a filter.' : '')
      : 'Compare up to three models. Prices in USD.';
    if (unverified) {
      unverified.hidden = !counts[1];
      unverified.textContent =
        (showUnverified ? 'Hide' : 'Show') + ' models needing verification (' + counts[1] + ')';
      unverified.setAttribute('aria-expanded', String(showUnverified));
    }
    excluded.hidden = !counts[2];
    excluded.textContent = (showExcluded ? 'Hide' : 'Show') + ' ruled-out models (' + counts[2] + ')';
    excluded.setAttribute('aria-expanded', String(showExcluded));
    compare();
  }
  function clear() {
    current = [];
    showExcluded = false;
    draw();
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    const q = inputs();
    if (!Object.values(q).some(Boolean)) {
      clear();
      return;
    }
    showUnverified = false;
    current = catalog.map((p) => assess(p, q));
    layout('specs');
    showExcluded = false;
    draw();
    if (!demo && q.ceiling && q.width)
      send(
        current.some(
          (x, i) =>
            x.rank < 2 &&
            (!published.checked || catalog[i].minimum) &&
            (!owners.checked || catalog[i].feedback),
        )
          ? 'match'
          : 'no_match',
      );
    $('#shortlist').scrollIntoView({ block: 'start' });
  };
  form.oninput = (e) => {
    if (fields.includes(e.target.name)) {
      delete e.target.dataset.inches;
      delete e.target.dataset.enteredUnit;
    }
    demo = false;
    clear();
  };
  form.onreset = () => {
    demo = false;
    for (const k of fields) {
      delete form.elements[k].dataset.inches;
      delete form.elements[k].dataset.enteredUnit;
    }
    published.checked = owners.checked = false;
    sort.value = 'default';
    chosen.clear();
    clear();
    queueMicrotask(draw);
  };
  $('#example').onclick = () => {
    form.reset();
    demo = true;
    form.elements.ceiling.value = metric ? 243.84 : 96;
    form.elements.width.value = metric ? 121.92 : 48;
    form.requestSubmit();
  };
  if (unverified)
    unverified.onclick = () => {
      showUnverified = !showUnverified;
      draw();
    };
  excluded.onclick = () => {
    showExcluded = !showExcluded;
    draw();
  };
  sort.onchange = draw;
  published.onchange = owners.onchange = () => {
    showExcluded = false;
    draw();
  };
  for (const button of form.querySelectorAll('[data-unit]')) {
    button.onclick = () => {
      const target = button.dataset.unit === 'cm';
      if (metric === target) return;
      const q = inputs();
      metric = target;
      for (const k of fields) {
        const f = form.elements[k];
        if (f.value) {
          f.dataset.enteredUnit ??= metric ? 'in' : 'cm';
          f.dataset.inches = q[k];
          f.value = round(q[k] * (metric ? 2.54 : 1));
        }
        f.dataset.placeholder ??= f.placeholder;
        f.placeholder = String(Math.round(Number(f.dataset.placeholder) * (metric ? 2.54 : 1)));
        f.nextElementSibling.textContent = metric ? 'cm' : 'in';
      }
      for (const btn of form.querySelectorAll('[data-unit]'))
        btn.setAttribute('aria-pressed', String(button === btn));
      for (const span of document.querySelectorAll('[data-inch]'))
        span.textContent = measurement(Number(span.dataset.inch), Number(span.dataset.centimeter));
      if (current.length) current = catalog.map((p) => assess(p, q));
      draw();
    };
  }
  const viewer = $('#photo-viewer');
  viewer.onclick = (e) => {
    if (e.target === viewer) viewer.close();
  };
  for (const [i, row] of rows.entries()) {
    const photo = row.querySelector('.product-photo');
    if (photo && viewer.showModal)
      photo.onclick = (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        const img = viewer.querySelector('img');
        img.src = photo.querySelector('img').src;
        img.alt = photo.querySelector('img').alt;
        viewer.querySelector('h3').textContent = catalog[i].name;
        viewer.querySelector('a').href = catalog[i].url;
        viewer.showModal();
      };
    const review = row.querySelector('.read-feedback');
    if (review) {
      review.hidden = false;
      review.onclick = () => {
        row.querySelector('details').open = true;
        row.querySelector('.feedback').focus({ preventScroll: true });
        row.querySelector('.feedback').scrollIntoView({ block: 'center' });
      };
    }
    const ask = row.querySelector('.ask');
    ask.hidden = false;
    ask.querySelector('button').onclick = async () => {
      const text = ask.querySelector('textarea'),
        status = ask.querySelector('[role=status]');
      try {
        await navigator.clipboard.writeText(text.value);
        status.textContent = 'Copied';
      } catch {
        text.focus();
        text.select();
        status.textContent = 'Selected for copying';
      }
    };
    const checkbox = row.querySelector('input');
    checkbox.parentElement.hidden = false;
    checkbox.onchange = () => {
      if (checkbox.checked) chosen.add(i);
      else chosen.delete(i);
      compare();
      if (chosen.size >= 2) panel.scrollIntoView({ block: 'nearest' });
    };
    const visit = (e) => {
      if (e.type === 'auxclick' && e.button !== 1) return;
      if (!demo && current[i]?.rank < 2 && form.elements.ceiling.value && form.elements.width.value)
        send('matched_click');
    };
    const link = row.querySelector('.listing');
    link.addEventListener('click', visit);
    link.addEventListener('auxclick', visit);
  }
  sort.closest('.list-controls').hidden = false;
  draw();
  function layout(mode) {
    $('#model-list').classList.toggle('gallery', mode === 'gallery');
    for (const button of document.querySelectorAll('[data-layout]'))
      button.setAttribute('aria-pressed', String(button.dataset.layout === mode));
  }
  for (const button of document.querySelectorAll('[data-layout]'))
    button.onclick = () => layout(button.dataset.layout);
  const hasPhotos = !!unverified || catalog.some((p) => p.photo);
  layout(hasPhotos && !unverified ? 'gallery' : 'specs');
  $('#view-mode').hidden = !hasPhotos;
  $('#measure').hidden = false;
  const showMeasure = () => {
    $('#measure').open = true;
  };
  for (const a of document.querySelectorAll('a[href$="#measure"]')) a.addEventListener('click', showMeasure);
  if (location.hash === '#measure') showMeasure();
  if (unverified && location.hash.startsWith('#room=')) {
    const values = location.hash.slice(6).split(',').map(Number);
    if (values.length === 2 && values.every((x) => Number.isFinite(x) && x > 0)) {
      showMeasure();
      form.elements.ceiling.value = values[0];
      form.elements.width.value = values[1];
      history.replaceState(null, '', '#measure');
      form.requestSubmit();
    }
  }
})();
