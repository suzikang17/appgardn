const fields = [...document.querySelectorAll('.measures input')];
const products = [...document.querySelectorAll('.product')];
const verified = document.querySelector('#verified');
verified.onchange = () => {
  fit();
  checkOutcome();
};
const sort = document.querySelector('#sort');
const model = document.querySelector('#model'),
  specs = document.querySelector('#specs'),
  excluded = document.querySelector('#excluded');
// Notify local listeners only. Do not transmit measurements or identifiers.
let completed = false;
function signal(step) {
  document.dispatchEvent(new CustomEvent('appgardn:finder', { detail: { step } }));
}
for (const item of products) {
  const listing = item.querySelector('a');
  const clicked = () => {
    if (!item.hidden) signal(completed ? 'matched_click' : 'browse_click');
  };
  listing.addEventListener('click', clicked);
  listing.addEventListener('auxclick', (e) => {
    if (e.button === 1) clicked();
  });
}
model.onchange = () => {
  const m = model.selectedOptions[0].dataset;
  fields[0].value = m.w ?? '';
  fields[1].value = m.d ?? '';
  specs.hidden = !m.source;
  if (m.source) specs.href = m.source;
  fit();
};
function fit() {
  const list = excluded.querySelector('ul');
  list.replaceChildren();
  const invalid = fields.some((el) => !el.validity.valid);
  const [width, depth, extra, space, records] = fields.map((el) =>
    el.value === '' ? null : el.valueAsNumber,
  );
  let count = 0,
    known = 0;
  for (const item of products) {
    const m = item.dataset;
    const reasons = [];
    if (verified.checked && m.verified !== 'yes') reasons.push('usable top unconfirmed');
    if (+m.top + 1e-8 < (width ?? 0) + (extra ?? 0))
      reasons.push('width short by ' + ((width ?? 0) + (extra ?? 0) - m.top).toFixed(2) + '″');
    if (+m.deep < depth) reasons.push('depth short by ' + (depth - m.deep).toFixed(2) + '″');
    if (space !== null && +m.w > space) reasons.push('wider than your wall space');
    if (+m.count < records) reasons.push(m.count ? 'too few LPs' : 'LP capacity unknown');
    if (!invalid && !reasons.length && m.verified === 'yes') known++;
    item.hidden = invalid || reasons.length > 0;
    if (reasons.length) {
      const li = document.createElement('li');
      li.textContent = item.querySelector('h3').textContent + ' · ' + reasons.join(', ');
      list.append(li);
    }
    if (!item.hidden) count++;
  }
  completed = !invalid && width > 0 && depth > 0;
  excluded.hidden = invalid || !list.children.length;
  const by = (el) =>
    sort.value === 'records' ? -el.dataset.count : sort.value === 'depth' ? +el.dataset.d : +el.dataset.w;
  document.querySelector('.products').append(...products.slice().sort((a, b) => by(a) - by(b)));
  document.querySelector('#result').textContent = invalid
    ? 'Check the highlighted measurements'
    : count + ' ' + (count === 1 ? 'candidate' : 'candidates') + ' of ' + products.length;
  document.querySelector('#known').textContent = invalid ? '' : '(' + known + ')';
  document.querySelector('#none-fit').textContent = verified.checked
    ? 'No stands with published usable dimensions match. Turn off the filter to see candidates that need checking.'
    : 'No matches in this catalog. Check the measurements or try separate speaker stands.';
  document.querySelector('#none-fit').hidden = invalid || count > 0;
}
for (const field of fields)
  field.oninput = () => {
    if (field === fields[0] || field === fields[1]) {
      model.selectedIndex = 0;
      specs.hidden = true;
    }
    fit();
  };
sort.onchange = fit;
document.querySelector('#clear-fit').onclick = () => {
  model.selectedIndex = 0;
  specs.hidden = true;
  fields.forEach((el) => (el.value = ''));
  verified.checked = false;
  sort.value = 'width';
  fit();
};
fit();

// Wait for committed field changes so typing "150" is not three attempts.
function checkOutcome() {
  if (completed) signal(products.some((item) => !item.hidden) ? 'match' : 'no_match');
}
model.addEventListener('change', checkOutcome);
for (const field of fields) field.addEventListener('change', checkOutcome);
