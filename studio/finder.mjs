const controls = [
  ['deck', 'Deck width', '18'],
  ['depth', 'Depth needed', '15'],
  ['extra', 'Extra width', '0'],
  ['space', 'Wall width', '48'],
  ['records', 'LPs to store', '150'],
];
export function validateFinder(finder) {
  if (!Array.isArray(finder?.products) || finder.products.length < 1 || finder.products.length > 500)
    throw Error('Add 1 to 500 products.');
  if (finder.models !== undefined && !Array.isArray(finder.models)) throw Error('Invalid model catalog.');
  for (const m of finder.models ?? [])
    if (
      !m.name ||
      typeof m.name !== 'string' ||
      ![m.width, m.depth].every((x) => Number.isFinite(x) && x > 0) ||
      new URL(m.url).protocol !== 'https:'
    )
      throw Error('Invalid turntable details.');
  for (const p of finder.products) {
    for (const k of ['brand', 'name', 'note'])
      if (typeof p[k] !== 'string' || !p[k].trim() || p[k].length > 400)
        throw Error('Check product ' + k + '.');
    for (const key of ['width', 'height', 'depth', 'records', 'topWidth', 'topDepth']) {
      if (key === 'records' && p[key] === null) continue;
      if (key.startsWith('top') && p[key] === undefined) continue;
      if (!Number.isFinite(p[key]) || p[key] <= 0) throw Error('Invalid product measurement.');
    }
    if (
      (p.topWidth === undefined) !== (p.topDepth === undefined) ||
      p.topWidth > p.width ||
      p.topDepth > p.depth
    )
      throw Error('Enter both usable dimensions within the outside dimensions.');
    for (const link of [p.url, ...(p.spec ? [p.spec] : [])]) {
      const u = new URL(link);
      if (u.protocol !== 'https:' || u.username || u.password)
        throw Error('Use HTTPS for product sources.');
    }
  }
}
// Small schematic elevations, not photographs or scale drawings.
function cabinet(p) {
  const w = (115 * p.width) / p.height;
  const width = Math.min(218, w),
    h = (width * 115) / w;
  const wood = ['rack', 'tower'].includes(p.style)
    ? '#49423b'
    : p.style === 'cube'
      ? '#bb875b'
      : '#915531';
  const cols = p.style === 'long' ? 3 : ['wide', 'drawers', 'shelf'].includes(p.style) ? 2 : 1;
  const rows = p.style === 'cube' ? 1 : 2;
  const cw = (width - 6) / cols,
    rh = (h - 7) / rows;
  let parts = '';
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const x = 4 + i * cw,
        y = 4 + j * rh,
        bw = cw - 2,
        bh = rh - 2;
      const drawer = p.style === 'drawers' || (cols > 1 && j === 1);
      parts += '<g transform="translate(' + x + ' ' + y + ')">';
      if (drawer)
        parts +=
          '<rect width="' +
          bw +
          '" height="' +
          bh +
          '" fill="#ae7047"/><rect width="10" height="2" x="' +
          (bw / 2 - 5) +
          '" y="4" fill="#381f13"/>';
      else if (j === 0 && rows > 1 && p.style !== 'shelf')
        parts +=
          '<rect width="' +
          bw * 0.8 +
          '" height="10" x="' +
          bw * 0.1 +
          '" y="' +
          (bh - 10) +
          '" fill="#d9d5c7"/><circle cx="' +
          bw * 0.76 +
          '" cy="' +
          (bh - 5) +
          '" r="3" fill="#242321"/>';
      else
        for (let k = 3; k < bw - 5; k += 3)
          parts +=
            '<rect x="' +
            k +
            '" y="' +
            (3 + (k % 4)) +
            '" width="2.5" height="' +
            (bh - 3 - (k % 4)) +
            '" fill="' +
            ['#e6d6b7', '#4f6969', '#db673d', '#f8ebdb', '#635854'][k % 5] +
            '"/>';
      parts += '</g>';
    }
  return `<svg viewBox="0 0 260 146" aria-hidden="true"><ellipse cx="130" cy="135" rx="${width * 0.56}" ry="4" fill="#30200e" opacity=".12"/><g transform="translate(${130 - width / 2} ${127 - h})"><path d="M4 0v8h4l2-8M${width - 4} 0v8h-4l-2-8" transform="translate(0 ${h})" fill="#342923"/><rect width="${width}" height="${h}" fill="${wood}"/><rect x="3" y="3" width="${width - 6}" height="${h - 7}" fill="#30251f"/>${parts}<rect x="-1" y="-2" width="${width + 2}" height="3" fill="${wood}"/></g></svg>`;
}
export function vinyl(finder, esc) {
  return `<section class="finder" id="finder"><div class="bar"><h2>Measure your setup</h2><button id="clear-fit">Reset</button></div>
    <div class="model-select"><label>Turntable model<select id="model"><option value="">Enter my own measurements</option>${(finder.models ?? []).map((m) => `<option data-w="${m.width}" data-d="${m.depth}" data-source="${esc(m.url)}">${esc(m.name)}</option>`).join('')}</select></label><a id="specs" hidden target="_blank" rel="noopener">Model specs ↗</a></div>
    <p>Dimensions in inches. Model presets use the closed deck. Add room for cables and the open lid to depth. Extra width covers speakers and gaps.</p>
    <div class="measures">${controls.map(([id, label, example]) => `<label>${label}<input type="number" inputmode="decimal" min="0" step="${id === 'records' ? '1' : 'any'}" placeholder="e.g. ${example}" id="${id}"></label>`).join('')}</div>
    <div class="bar"><h2 id="result" aria-live="polite">${finder.products.length} candidates</h2><select id="sort" aria-label="Sort consoles"><option value="width">Narrowest first</option><option value="records">Most storage first</option><option value="depth">Shallowest first</option></select></div>
    <label class="verified"><input type="checkbox" id="verified"> Only show stands with published usable top dimensions <span id="known"></span></label>
    <p id="limits">Compare outside dimensions and approximate LP capacities. Where the usable surface is unknown, confirm the top with the maker. Drawings are illustrative.</p>
    <div class="products">${finder.products
      .map(
        (
          p,
        ) => `<article class="product" data-verified="${p.topWidth && p.topDepth ? 'yes' : 'no'}" data-w="${p.width}" data-d="${p.depth}" data-count="${p.records ?? ''}" data-top="${p.topWidth ?? p.width}" data-deep="${p.topDepth ?? p.depth}">
      <div class="elevation">${cabinet(p)}</div>
      <div class="maker">${esc(p.brand)}</div><h3>${esc(p.name)}</h3>
      <b>${p.width}″ W × ${p.depth}″ D × ${p.height}″ H</b>
      <div class="cap">${p.records === null ? 'LP capacity unknown' : '~' + p.records + ' LPs'} · ${p.topWidth && p.topDepth ? p.topWidth + '″ × ' + p.topDepth + '″ usable top' : 'Check usable top'}</div>
      <p>${esc(p.note)}</p><div><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">View listing ↗</a>${p.spec ? ` · <a target="_blank" rel="noopener noreferrer" href="${esc(p.spec)}">Specs ↗</a>` : ''}</div>
    </article>`,
      )
      .join('')}</div>
    <details id="excluded" hidden><summary>Why were some stands excluded?</summary><ul></ul></details>
    <p id="none-fit" hidden>No matches in this catalog. Check the measurements or try separate speaker stands.</p></section>`;
}
