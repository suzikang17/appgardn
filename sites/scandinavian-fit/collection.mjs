// Drawings describe the category. The numbers below each drawing are the seller's.
const ladder = 'swedish-ladders';
export const productId = (p) =>
  'item-' +
  p.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 34)
    .replace(/-+$/, '');
export const groupOf = (p) => p.group || ladder;
export const products = (s) => [...s.ladder.products, ...s.nordic.products];
const money = (p) =>
  typeof p.price === 'string'
    ? p.price
    : p.price
      ? (p.fromPrice ? 'From ' : '') + '$' + p.price.toLocaleString('en-US')
      : 'Check price';
export const shop = (p) => new URL(p.url).hostname.replace(/^www\./, '');
const retailers = {
  'peakpilates.com': 'Peak Pilates',
  'beyond-balance.net': 'Beyond Balance',
  'synergeefitness.com': 'Synergee',
  'roguefitness.com': 'Rogue',
  'benchk.us': 'BenchK',
  'vitabarre.com': 'VitaBarre',
  'gmwdfitness.com': 'GMWD',
  'movestrongfit.com': 'MoveStrong',
  'vevor.com': 'VEVOR',
  'thebeamstore.com': 'The Beam Store',
  'repfitness.com': 'REP Fitness',
  'americanbarbell.com': 'American Barbell',
  'gornation.com': 'GORNATION',
  'pullup-dip.com': 'Pullup & Dip',
  'kraxl-board.com': 'Kraxlboard',
};
const rooms = [
  {
    slug: 'interiors',
    image: 'room',
    title: 'The living room',
    note: 'A pair of low handles slides under the bench when the room fills up.',
    pieces: [
      ['Wall bars', 'BenchK 221W', 70, 62],
      ['Wooden rings', 'Rogue Wood Rings', 57, 42],
      ['Parallettes', 'GORNATION Active', 39, 85],
    ],
  },
  {
    slug: 'space-office',
    image: 'office',
    title: 'Between calls',
    note: 'Keep a little floor clear beside the desk. Once you finish a call, push the chair back and try a few sit-to-stands before you open the next tab.',
    pieces: [['Low parallettes', 'GORNATION Active', 68, 77]],
    move: 'sit-to-stand',
    action: 'Try a sit-to-stand',
  },
  {
    slug: 'space-bedroom',
    image: 'bedroom',
    title: 'First light',
    note: 'Leave the wall beside the bed clear. On your way to open the curtains, pause for a stretch. Before adding wall bars, allow space for the bed, the door swing and your full reach.',
    pieces: [['Wall bars', 'Beyond Balance Wall-Mounted', 53, 52]],
    move: 'how-to-measure-stall-bars',
    action: 'Measure the wall',
  },
  {
    slug: 'space-studio',
    image: 'studio',
    title: 'The garden studio',
    note: 'A view of the garden makes a good reason to step away from the desk. Plan a clear area around the rings and choose straps to suit the height of an approved support.',
    pieces: [['Wooden rings', 'REP Fitness Wood Rings', 42, 56]],
    move: 'wooden-gymnastic-rings',
    action: 'Compare strap lengths',
  },
];
export function expandCatalog(s, assets, preview = false) {
  const pages = [...s.pages];
  const seen = new Set(pages.map((p) => p.slug));
  function add(page) {
    if (seen.has(page.slug)) throw Error('Duplicate catalog path ' + page.slug);
    seen.add(page.slug);
    pages.push({ body: '', link: '', ...page });
  }
  for (const r of rooms.slice(1))
    add({ slug: r.slug, category: 'Spaces', title: r.title, summary: r.note, study: true });
  const approved = {}, review = {};
  for (const p of products(s)) {
    const slug = productId(p);
    if (slug === 'item-') throw Error('Use a unique product name with letters or numbers');
    const file = 'nordic.' + slug + '.webp';
    if (assets[file]) approved[slug] = file;
    const sample = 'nordic.review-' + slug + '.webp';
    if (preview && !assets[file] && assets[sample]) review[slug] = sample;
    add({
      slug,
      category: 'Equipment',
      title: p.name,
      summary:
        (p.materials || p.grip) +
        ' · ' +
        (p.group ? p.size : p.height + '″ frame') +
        '. Compare dimensions, options and seller details.',
      product: true,
    });
  }
  return { ...s, pages, approved, review };
}
function elevation(p) {
  const w = Math.round(p.width * 1.45),
    h = p.height * 1.45,
    x = 105 - w / 2,
    y = 167 - h;
  const wood = /poplar|solid beech/i.test(p.materials),
    metal = /all steel/i.test(p.materials);
  const frame = wood ? '#bb874f' : '#303536';
  const count = Number(p.materials?.match(/(\d+) (?:hardwood|rungs)/)?.[1]) || 9;
  return `<svg viewBox="0 0 210 190" fill="none" aria-hidden="true">
 <path stroke="#bfc2be" d="M30 170H180"/>
 <g stroke="${metal ? frame : '#bf905c'}" stroke-width="4">${Array.from({ length: count }, (_, i) => `<path d="M${x} ${y + 9 + (i * (h - 21)) / (count - 1)}h${w}"/>`).join('')}</g>
 <path stroke="${frame}" stroke-width="5" d="M${x} ${y}v${h}M${x + w} ${y}v${h}"/>
 ${p.baseWidth ? `<path stroke="${frame}" stroke-width="4" d="M${105 - p.baseWidth * 0.725} 167h${p.baseWidth * 1.45} M${x} 130l-16 37M${x + w} 130l16 37"/>` : ''}
 ${p.attachmentWidth ? `<path stroke="#858b8b" stroke-width="4" d="M${105 - p.attachmentWidth * 0.725} ${y - 3}h${p.attachmentWidth * 1.45}"/>` : ''}
 </svg>`;
}
export function collection(s, root, esc, drawing, groups, preview) {
  const all = products(s);
  const page = (p) => root + productId(p);
  const find = (name) => all.find((p) => p.name === name);
  const label = (p) => esc(p.materials || p.grip);
  const imageFor = (p) => s.approved[productId(p)] || (preview && (s.review[productId(p)] || p.photo));
  const media = (p) => {
    const file = imageFor(p);
    return `<div class="object">${file ? `<img src="${root + file}" alt="${esc(p.name)}" loading="lazy">` : p.group ? drawing(groups.indexOf(p.group)) : elevation(p)}</div>`;
  };
  const seller = (p, cls = 'away') =>
    `<a class="${cls}" href="${esc(p.url)}" data-retailer="${productId(p)}" rel="noopener noreferrer" target="_blank">View at ${esc(retailers[shop(p)] || shop(p))}</a>`;
  const tile = (p) =>
    `<a class="choice" href="${page(p)}">${media(p)}<strong>${esc(p.name)}</strong><span>${label(p)}</span><span>${esc(money(p))}</span></a>`;
  const picks = (list) => `<div class="selection">${list.filter(Boolean).map(tile).join('')}</div>`;
  const spaces = (slug) =>
    `<div class="spaces">${rooms
      .filter((r) => r.slug !== slug)
      .map(
        (r) =>
          `<a href="${root + r.slug}"><img src="${root}nordic.${r.image}.webp" loading="lazy" alt=""><strong>${r.title}</strong><span>${r.pieces[0][0]} · Illustration</span></a>`,
      )
      .join('')}</div>`;
  function study(slug) {
    const r = rooms.find((x) => x.slug === slug);
    const piece = (name, model, i) => {
      const p = find(model);
      return p
        ? `<section id="object-${i}"><small>0${i + 1} / ${name}</small><h2><a href="${page(p)}">${esc(p.name)} →</a></h2><p>${label(p)} · ${esc(money(p))}</p><div class="links">${seller(p)}<a href="${root + groupOf(p)}">Compare models →</a></div></section>`
        : `<section id="object-${i}"><a href="${root}equipment">Explore ${name} →</a></section>`;
    };
    return `<section class="study"><div class="study-image"><img class="room" src="${root}nordic.${r.image}.webp" alt="${r.title} with ${r.pieces.map((x) => x[0].toLowerCase()).join(', ')}">
   ${r.pieces.map(([name, , x, y], i) => `<a href="#object-${i}" style="left:${x}%;top:${y}%" aria-label="Explore ${name}">0${i + 1}</a>`).join('')}</div>
   <div><h2>Shop similar pieces</h2>${r.pieces.map(([name, model], i) => piece(name, model, i)).join('')}</div></section>
   <p class="aside">AI room illustration. Products are similar suggestions. Check installation and attachment compatibility with the manufacturer.</p>
   ${r.move ? `<div class="links"><a href="${root + r.move}">${r.action} →</a></div>` : ''}`;
  }
  function detail(slug) {
    const p = all.find((x) => productId(x) === slug);
    const group = groupOf(p);
    const specs = p.group
      ? [
          ['Grip', p.grip],
          [
            group === groups[1] ? 'Straps' : group === groups[2] ? 'Dimensions per bar' : 'Mount / width',
            p.size,
          ],
        ]
      : [
          ['Frame height', p.height + '″' + (p.altHeight ? ' or ' + p.altHeight + '″' : '')],
          [
            'Width to check',
            Math.max(p.width, p.baseWidth || 0, p.attachmentWidth || 0) +
              '″' +
              (p.widthNote ? ' (rungs only)' : ''),
          ],
          ['Depth', p.depth ? p.depth + '″' : p.minDepth ? 'At least ' + p.minDepth + '″' : 'Unlisted'],
          [
            'Minimum ceiling',
            p.minimum ? p.minimum + '″' + (p.series ? ' (series, verify)' : '') : 'Unlisted',
          ],
          ['Mounting', p.mount],
        ];
    const other = all.filter((x) => x !== p && groupOf(x) === group).slice(0, 4);
    return `<div class="single"><div>${media(p)}<small>${imageFor(p) ? (s.review[slug] ? 'Seller photo · Private review only' : 'Seller image') : 'Schematic illustration · see seller for the exact configuration'}</small></div><div>
    <a class="back" href="${root + group}">← ${esc(s.pages.find((x) => x.slug === group).title)}</a>
    <h1>${esc(p.name)}</h1><p>${label(p)}</p><strong>${esc(money(p))}</strong>
    <dl>${specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    <p>${esc(p.detail || p.note)}</p>${p.warning ? `<p><b>${esc(p.warning)}</b></p>` : ''}
    <div class="links">${seller(p)}${!p.group ? `<a href="${root}swedish-ladders#measure">Check my space →</a>` : ''}</div>
    <p class="aside">Listing checked ${esc(p.checked)}. Verify the current price, delivery and configuration with the seller.</p></div></div>
    ${
      !p.group
        ? `<div class="essay"><h2>Before installation</h2>${[
            p.installation,
            p.hardware,
            p.depthNote,
            p.missing,
          ]
            .filter(Boolean)
            .map((line) => `<p>${esc(line)}</p>`)
            .join('')}</div>`
        : ''
    }
    <div class="section-title"><h2>Other options</h2><a href="${root + group}">Compare all →</a></div>${picks(other)}`;
  }
  return {
    detail,
    study,
    spaces,
    media,
    page,
    seller,
    cover: (i) => {
      const group = groups[i];
      const options = all.filter((p) => groupOf(p) === group);
      const p = options.find((p) => s.approved[productId(p)]) || options.find(imageFor) || options[0];
      return media(p);
    },
  };
}
