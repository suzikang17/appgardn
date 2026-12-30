const fields = [...document.querySelectorAll('.measures input')];
const products = [...document.querySelectorAll('.product')];
const sort = document.querySelector('#sort');
function fit() {
  const invalid = fields.some((el) => !el.validity.valid);
  const [width, depth, extra, space, records] = fields.map((el) =>
    el.value === '' ? null : el.valueAsNumber,
  );
  let count = 0;
  for (const item of products) {
    const m = item.dataset;
    item.hidden =
      invalid ||
      +m.top + 1e-8 < (width ?? 0) + (extra ?? 0) ||
      +m.deep < depth ||
      (space !== null && +m.w > space) ||
      +m.count < records;
    if (!item.hidden) count++;
  }
  const by = (el) =>
    sort.value === 'records' ? -el.dataset.count : sort.value === 'depth' ? +el.dataset.d : +el.dataset.w;
  document.querySelector('.products').append(...products.slice().sort((a, b) => by(a) - by(b)));
  document.querySelector('#result').textContent = invalid
    ? 'Check the highlighted measurements'
    : count + ' ' + (count === 1 ? 'console' : 'consoles') + ' of ' + products.length;
  document.querySelector('#none-fit').hidden = invalid || count > 0;
}
for (const field of fields) field.oninput = fit;
sort.onchange = fit;
document.querySelector('#clear-fit').onclick = () => {
  fields.forEach((el) => (el.value = ''));
  sort.value = 'width';
  fit();
};
fit();
