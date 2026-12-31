export function validateLadder(catalog) {
  const positive = (n) => Number.isFinite(n) && n > 0 && n < 1000000;
  const names = new Set();
  if (!Array.isArray(catalog.products) || !catalog.products.length || catalog.products.length > 300)
    throw Error('Use 1 to 300 ladders.');
  for (const p of catalog.products) {
    if (
      !p ||
      typeof p.name !== 'string' ||
      !p.name.trim() ||
      p.name.length > 150 ||
      names.has(p.name) ||
      typeof p.note !== 'string' ||
      p.note.length > 700 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(p.checked) ||
      !['Wall', 'Freestanding'].includes(p.mount)
    )
      throw Error('Check each model name, mounting type, note and date.');
    names.add(p.name);
    if (
      ![p.width, p.height].every(positive) ||
      [
        p.minimum,
        p.price,
        p.baseWidth,
        p.depth,
        p.altHeight,
        p.attachmentWidth,
        p.optionalWidth,
        p.minDepth,
        p.minDepthCm,
        p.widthCm,
        p.heightCm,
        p.depthCm,
        p.minimumCm,
        p.attachmentWidthCm,
      ].some((x) => x != null && !positive(x)) ||
      (p.minimum != null && p.minimum < p.height) ||
      (p.altHeight != null && p.altHeight <= p.height) ||
      (p.series && !p.minimum) ||
      [p.series, p.fromPrice].some((x) => x !== undefined && typeof x !== 'boolean')
    )
      throw Error('Check dimensions and price for ' + p.name + '. Use null for unknown values.');
    const sources = p.sources ?? [];
    if (
      p.photo !== undefined &&
      (typeof p.photo !== 'string' || !/^ladder\.[a-z0-9-]{1,64}\.webp$/.test(p.photo))
    )
      throw Error('Use a local ladder image.');
    if (p.feedback !== undefined) {
      const f = p.feedback;
      if (
        !f ||
        !Number.isSafeInteger(f.sample) ||
        f.sample < 1 ||
        !Number.isSafeInteger(f.listed) ||
        f.listed < f.sample ||
        typeof f.summary !== 'string' ||
        !f.summary.trim() ||
        f.summary.length > 550
      )
        throw Error('Check the review sample, listing count and summary.');
    }
    if (
      !Array.isArray(sources) ||
      sources.length > 6 ||
      sources.some((x) => !x || typeof x.label !== 'string' || !x.label.trim() || x.label.length > 100)
    )
      throw Error('Each source needs a label and URL.');
    for (const field of [
      'installation',
      'hardware',
      'depthNote',
      'widthNote',
      'warning',
      'missing',
      'materials',
    ])
      if (p[field] !== undefined && (typeof p[field] !== 'string' || p[field].length > 600))
        throw Error('Check installation notes.');
    if (
      (p.minimumCm && !p.minimum) ||
      (p.attachmentWidthCm && !p.attachmentWidth) ||
      (p.minDepthCm && !p.minDepth) ||
      (p.depthCm && !p.depth)
    )
      throw Error('Provide the corresponding inch measurement.');
    for (const url of [p.url, p.priceSource ?? p.url, ...sources.map((x) => x.url)]) {
      const u = new URL(url);
      if (typeof url !== 'string' || u.protocol !== 'https:' || u.username || u.password)
        throw Error('Use public HTTPS sources without credentials.');
    }
  }
  if (catalog.coverModel !== undefined && !names.has(catalog.coverModel))
    throw Error('Choose a catalog model for the cover.');
}
export const ladderMark =
  '<svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M5 1H22L19 23H2ZM8 5l-.5 3h10l.5-3zm-1 6-.4 2.8h10L17 11zm-.8 5.8-.4 2.5h10l.4-2.5z"/></svg>';
const price = (n) =>
  n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
  });
const dim = (n, cm) =>
  n ? `<span data-inch="${n}"${cm ? ' data-centimeter="' + cm + '"' : ''}>${n}″</span>` : 'Unlisted';
function row(p, i, esc, root, shop) {
  const link = (url, label, cls = '') =>
    `<a href="${esc(url)}" class="${cls}" rel="noopener noreferrer" target="_blank">${esc(label)} <span aria-hidden="true">↗</span></a>`;
  const wide = Math.max(p.width, p.baseWidth || 0, p.attachmentWidth || 0);
  const desc = (title, text) => (text ? `<div><dt>${title}</dt><dd>${esc(text)}</dd></div>` : '');
  const icon = p.photo
    ? `<a class="product-photo" href="${root}${p.photo}" aria-label="Enlarge ${esc(p.name)} photo"><img src="${root}${p.photo}" width="86" height="106" loading="lazy" alt="${esc(p.name)} from the seller’s listing"></a>`
    : '';
  const f = p.feedback;
  const feedback = f
    ? `<section class="feedback" tabindex="-1"><h4>Owner feedback</h4><div>${f.sample} of ${f.listed} reviews read · ${link(p.url, 'Seller listing')}</div><p>${esc(f.summary)}</p><small>Comments may cover different options. We haven’t verified purchases or tested these claims.</small></section>`
    : '';
  return `<div class="ladder-item" data-item="${i}">
    <div class="model">${icon || (shop ? `<a class="object-link" href="${shop.page(p)}" aria-label="Details for ${esc(p.name)}">${shop.media(p)}</a>` : '')}<div><div class="mount">${p.mount === 'Wall' ? 'Wall-mounted' : 'Freestanding'}</div><h3>${shop ? `<a href="${shop.page(p)}">${esc(p.name)} →</a>` : esc(p.name)}</h3>${p.materials ? '<p class="materials">' + esc(p.materials) + '</p>' : ''}${f ? '<button class="read-feedback" type="button" hidden>Owner feedback ↓</button>' : ''}</div></div>
    <div class="spec"><span>Height</span><b>${dim(p.height, p.heightCm)}${p.altHeight ? ' / ' + dim(p.altHeight) : ''}</b></div>
    <div class="spec"><span>Width</span><b>${dim(wide, p.attachmentWidthCm || p.widthCm)}</b>${wide > p.width ? `<i>${p.baseWidth ? 'Base' : 'With bar'}</i>` : p.widthNote ? '<i>Rungs only</i>' : ''}</div>
    <div class="spec"><span>Depth</span><b>${p.depth ? dim(p.depth, p.depthCm) : p.minDepth ? '≥ ' + dim(p.minDepth, p.minDepthCm) : '—'}</b></div>
    <div class="spec ceiling"><span>Min. ceiling</span><b>${p.minimum ? dim(p.minimum, p.minimumCm) : '<span class="unlisted">Unlisted</span>'}</b></div>
    <div class="spec cost"><span>Price</span><b>${p.price ? (p.fromPrice ? 'From ' : '') + price(p.price) : 'Check price'}</b></div>
    <div class="actions">${shop ? shop.seller(p, 'listing') : link(p.url, 'View listing', 'listing')}<label hidden><input type="checkbox" value="${i}" aria-label="Compare ${esc(p.name)}"> Compare</label></div>
    ${p.warning ? '<div class="caution">' + esc(p.warning) + '</div>' : ''}
    <div class="verdict" hidden></div>
    <details class="installation"><summary>Installation & sources</summary><div class="detail-grid"><div><dl>
    <div><dt>${p.widthNote ? 'Height × rung span' : 'Frame H × W'}</dt><dd>${dim(p.height, p.heightCm)}${p.altHeight ? ' or ' + dim(p.altHeight) : ''} × ${dim(p.width, p.widthCm)}</dd></div>
    ${desc('Mounting', p.installation)}${desc('Hardware', p.hardware)}${desc('Width', p.widthNote)}${desc('Depth', p.depthNote)}
    ${desc('Configuration', p.note)}${desc('Still to verify', p.missing)}</dl>
    <div class="sources">${link(p.url, 'Listing')} ${p.priceSource ? link(p.priceSource, 'Price source') : ''} ${(p.sources ?? []).map((x) => link(x.url, x.label)).join(' ')}</div>
    <p class="date">Checked ${esc(p.checked)} · US pricing</p>${feedback}</div>
    <div class="ask" hidden><label>Ask the seller<textarea readonly rows="6" aria-label="Question for ${esc(p.name)}"></textarea></label><button type="button">Copy question</button><span role="status"></span></div>
    </div></details></div>`;
}
export function ladder(s, esc, cta, root, shop) {
  const items = s.ladder.products;
  const cover = items.find((p) => p.name === s.ladder.coverModel);
  const field = (name, label, hint, unit = 'in') =>
    `<label>${label}<span><input name="${name}" type="number" min="0.01" step="any" placeholder="${hint}" inputmode="decimal"><i>${unit}</i></span></label>`;
  return `<section id="finder">
    ${
      s.nordic
        ? ''
        : `<div class="room-cover"><div class="intro"><div class="kicker"><span></span> Bodyweight equipment</div>
    <h1>Find your<br>Swedish ladder<span>.</span></h1><p>${esc(s.description)}</p>${cta}
    <div class="quick"><a href="#shortlist">Browse ${items.length} models ↓</a><a href="#journal">Free practice journal</a></div></div>
    <div class="cover-image"><img class="room" width="1536" height="${cover ? 1536 : 1024}" fetchpriority="high" src="${root}ladder.webp" alt="${cover ? esc(cover.name) : 'Illustration of a Swedish ladder'} in a sunlit home gym">${cover ? `<a href="${esc(cover.url)}" target="_blank" rel="noreferrer">${esc(cover.name)} · Seller image ↗</a>` : '<a href="#shortlist">Room illustration · Compare models ↓</a>'}</div></div>
    `
    }
    <dialog id="photo-viewer" aria-labelledby="photo-name"><form method="dialog"><button aria-label="Close photo" autofocus>Close ×</button></form><img alt=""><h3 id="photo-name"></h3><a rel="noreferrer" target="_blank">Seller image · View configuration ↗</a></dialog>
    <details id="measure" hidden${shop ? ' open' : ''}><summary>${shop ? 'Will it fit?' : 'Check room dimensions'}</summary><form><div class="measure-head"><div class="heading-pair"><h2>Your space</h2><div class="units" role="group" aria-label="Measurement units"><button type="button" data-unit="in" aria-pressed="true">in</button><button type="button" data-unit="cm" aria-pressed="false">cm</button></div></div>
    <div class="form-tools"><button type="button" id="example">Try an 8 ft room</button><button type="reset">Reset</button></div></div>
    <div class="dimensions">${field('ceiling', 'Ceiling height', '96')}${field('width', 'Clear width', '48')}${field('depth', 'Available depth', '24')}${field('budget', 'Max price', '800', 'USD')}
    <label>Mounting<select name="mount"><option value="">Any type</option><option value="Wall">Wall-mounted</option><option>Freestanding</option></select></label>
    <button class="check-space" type="submit">Check fit <span aria-hidden="true">→</span></button></div>
    <details class="measuring"><summary>How to measure</summary><p>Measure from the finished floor to the lowest obstruction. Use the clear width at the widest point of the frame, base or pull-up bar. Measure depth from the wall to the first obstacle. These checks cover equipment dimensions only. Confirm mounting, headroom and space for movement in the current manual.</p></details></form>
    </details><script type="application/json" id="ladder-data">${JSON.stringify(items).replaceAll('<', '\\u003c')}</script>
    <section id="shortlist"><div class="measure-head"><div class="heading-pair"><h2 id="found">All ${items.length} models</h2><div id="view-mode" class="units" role="group" aria-label="Catalog view" hidden><button type="button" data-layout="gallery" aria-pressed="true">${shop ? 'Gallery' : 'Photos'}</button><button type="button" data-layout="specs" aria-pressed="false">Specs</button></div></div>
    <div class="list-controls" hidden><label><input id="owner-only" type="checkbox"> Owner feedback</label><label><input id="published-only" type="checkbox"> Known ceiling minimum</label>
    <label class="sort-label">Sort by <select id="sort-ladders"><option value="default">Catalog order</option><option value="price">Lowest price</option><option value="height">Shortest frame</option><option value="width">Narrowest width</option></select></label></div></div>
    <p id="room-summary" role="status">Compare up to three models. Prices in USD.</p>
    ${shop ? '<button type="button" id="unverified" hidden></button>' : ''}<div id="compare-panel"  hidden></div><div id="model-list">${items.map((p, i) => row(p, i, esc, root, shop)).join('')}</div>
    <button type="button" hidden id="excluded"></button>
    <p class="method">${shop ? 'Drawings show approximate proportions. Check the seller’s photos for the exact finish and accessories.' : 'Seller images may show optional accessories.'} Width includes the base or pull-up bar where documented. A ≥ marks a lower bound from a component. A dash or “Unlisted” means the measurement is unknown. Prices exclude installation and delivery. Owner feedback summarizes visible comments on individual listings. It never affects fit or ranking. We haven’t tested the equipment.</p></section>
    <section id="journal"><div><div class="kicker"><span></span>Free download · PDF</div><h2>Bodyweight practice journal</h2>
    <p>Track four weeks of training. Record the movements you return to, how each grip feels and which equipment you actually use.</p></div>
    <a download="Bodyweight-Practice-Journal.pdf" href="${root}ladder.journal.pdf">Get the journal ↓<small>5 pages · Fillable or printable</small></a></section></section>`;
}
