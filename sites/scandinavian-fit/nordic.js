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
        sheet.querySelector('.count').textContent = valid
          ? sets.value + ' × ' + reps.value
          : 'Check numbers';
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
