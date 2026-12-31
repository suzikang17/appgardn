const search = document.querySelector('input[type=search]');
const cards = [...document.querySelectorAll('.card')];
const filters = [...document.querySelectorAll('.filters button')];
let tag;
function update() {
  const query = search.value.trim().toLowerCase();
  for (const card of cards) {
    card.hidden =
      (tag !== undefined && card.dataset.tag !== tag) || !card.textContent.toLowerCase().includes(query);
  }
  const n = cards.filter((card) => !card.hidden).length;
  document.querySelector('small').textContent = n;
  document.querySelector('#empty').hidden = n > 0;
}
for (const f of filters)
  f.onclick = () => {
    tag = f.dataset.category;
    for (const item of filters) item.setAttribute('aria-pressed', String(f === item));
    update();
  };
search.oninput = update;
document.querySelector('.search').hidden = document.querySelector('.filters').hidden = false;
