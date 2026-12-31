import { ladder, ladderMark } from '../../studio/ladder.mjs';

const menu = {
  equipment: 'Equipment',
  movement: 'Movement',
  journal: 'Journal',
  interiors: 'Interiors',
  outdoors: 'Outdoors',
  guides: 'Guides',
};
const groups = ['swedish-ladders', 'wooden-gymnastic-rings', 'wooden-parallettes', 'pull-up-bars'];
const moves = ['sit-to-stand', 'wall-press-up', 'calf-raise'];
export const nordicArticle = (p) =>
  !Object.hasOwn(menu, p.slug) && !groups.includes(p.slug) && p.slug !== 'home-gym-budget';
export function validateNordic(s) {
  const products = s.nordic?.products;
  if (!s.ladder || !Array.isArray(products) || products.length > 100)
    throw Error('Add a ladder catalog and up to 100 accessories.');
  for (const slug of [...Object.keys(menu), ...groups, ...moves])
    if (!s.pages.some((p) => p.slug === slug)) throw Error('Keep the required page at ' + slug + '.');
  for (const slug of groups.slice(1))
    if (!products.some((p) => p?.group === slug))
      throw Error('Include at least one product in ' + slug + '.');
  for (const p of products) {
    if (
      !groups.slice(1).includes(p?.group) ||
      ['name', 'grip', 'size', 'price', 'detail', 'checked', 'url'].some(
        (k) => typeof p[k] !== 'string' || !p[k].trim() || p[k].length > 500,
      )
    )
      throw Error('Check product fields and category.');
    const u = new URL(p.url);
    if (
      u.protocol !== 'https:' ||
      u.username ||
      u.password ||
      !/^\d{4}-\d{2}-\d{2}$/.test(p.checked) ||
      (p.photo !== undefined && !/^nordic\.(rogue|benchk)\.webp$/.test(p.photo))
    )
      throw Error('Check the HTTPS product URL, date and listing image.');
  }
}

function budget(s, esc, root) {
  const lines = groups
    .map((group, i) => {
      const entries = i === 0 ? s.ladder.products : s.nordic.products.filter((p) => p.group === group);
      const choices = entries
        .map((p, j) => {
          const price = i === 0 ? (p.price ? '$' + p.price : 'Check price') : p.price;
          const parts = /^([$€])(\d+(?:\.\d{1,2})?)$/.exec(price);
          const unit = parts ? (parts[1] === '$' ? 'USD' : 'EUR') : '';
          const cents = parts ? Math.round(Number(parts[2]) * 100) : '';
          return `<option data-unit="${unit}" data-cents="${cents}" data-from="${!!p.fromPrice}" value="${j}">${esc(p.name)} · ${p.fromPrice ? 'From ' : ''}${esc(price)}</option>`;
        })
        .join('');
      const title = ['Swedish ladder', 'Gymnastic rings', 'Parallettes', 'Pull-up bar'][i];
      return `<div><label for="kit-${i}">${title}</label><a href="${root}${group}">Compare ↗</a><select id="kit-${i}"><option value="">Leave out</option>${choices}</select></div>`;
    })
    .join('');
  return `<section id="kit" hidden><div class="kit-inputs">${lines}</div><section>${label('Equipment only')}<h2>Estimated subtotal</h2><output aria-live="polite"></output><p>US dollars and euros stay separate. An item with an unknown price is excluded from the subtotal.</p><div class="links"><button type="button" id="print-kit">Print / Save PDF ↓</button><button type="button" id="clear-kit">Reset</button></div></section></section><noscript>Enable JavaScript to total your selections.</noscript>`;
}
const n = (i) => String(i + 1).padStart(2, '0');
const label = (text) => `<div class="kicker"><span></span>${text}</div>`;
const ext = (url, text) =>
  `<a class="away" target="_blank" rel="noopener noreferrer" href="${url}">${text} ↗</a>`;
function textBody(p, esc) {
  return p.body
    .split(/\n\s*\n/)
    .filter((b) => b.trim())
    .map((b) => (b.startsWith('## ') ? `<h2>${esc(b.slice(3))}</h2>` : `<p>${esc(b)}</p>`))
    .join('');
}
const room = (root) =>
  `<img class="room" width="1536" height="1024" src="${root}nordic.room.webp" fetchpriority="high" alt="Illustration of a living room with wood wall bars, rings and a pair of low parallettes in the sunlight">`;
const illustrations = [
  '<path d="M59 19v119M129 19v119" stroke-width="7"/>' +
    Array.from({ length: 9 }, (_, j) => `<path d="M60 ${27 + j * 13}h69"/>`).join('') +
    '<path class="black" d="m59 28-12-11h69l13 11M41 17h80"/>',
  '<path class="black" d="M58 14v65m5-65v65m59-65v65m5-65v65M55 45h11v10H55zM119 45h11v10h-11z"/><g stroke-width="7"><circle cx="60.5" cy="104" r="25"/><circle cx="124.5" cy="104" r="25"/></g>',
  '<path class="black" stroke-width="7" d="m53 81-24-7m56-19 24 7M67 111l24 7m34-26 24 7"/><path stroke-width="8" d="M41 76V51l56-18v26m-18 55V89l58-19v25"/>',
  '<path class="black" d="M26 48v73M158 48v73M26 48l15-13v46l-15 40M158 48l15-13v46l-15 40M26 89l15-54m117 54 15-54"/><path d="M23 36h153" stroke-width="9"/>',
];
const drawing = (i) =>
  `<svg viewBox="0 0 190 155" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="4">${illustrations[i]}</svg>`;

function home(s, root, esc) {
  const entries = [
    [
      'Equipment',
      'Swedish ladders',
      `Compare ${s.ladder.products.length} models by finish, grip, accessories and price.`,
      'Browse the collection',
      'swedish-ladders',
    ],
    [
      'Movement',
      'What does 3 × 8 mean?',
      'Turn a line from a workout into plain English, one set at a time.',
      'Try the workout reader',
      'movement',
    ],
    [
      'Journal',
      'Four weeks of practice',
      'Keep a record of the movements and equipment you come back to.',
      'Get the free journal',
      'journal',
    ],
  ];
  return `<section id="home"><div class="room-cover"><div class="intro">${label('Bodyweight training at home')}
 <h1>Strength,<br>simplified<span>.</span></h1><p>${esc(s.description)}</p>
 <div class="quick"><a href="${root}equipment">Explore equipment <b>↗</b></a><a href="${root}movement">Start with the basics →</a></div></div>
 <div class="cover-image">${room(root)}<a href="${root}interiors">Room study 01 · Illustration ↗</a></div></div>
 <div id="index">${entries.map(([tag, title, detail, action, to], i) => `<a href="${root}${to}"><div class="kicker">${n(i)} &nbsp; / &nbsp; ${tag}</div><h2>${title}</h2><p>${detail}</p><span>${action} ↗</span></a>`).join('')}</div></section>`;
}

function reader(root) {
  const opts = (count, selected) =>
    Array.from(
      { length: count },
      (_, i) => `<option${i + 1 === selected ? ' selected' : ''}>${i + 1}</option>`,
    ).join('');
  return `<section id="reader"><div class="formula" hidden>
 <label>Sets<select id="sets">${opts(8, 3)}</select></label><b>×</b>
 <label>Amount<select id="amount">${opts(60, 8)}</select></label>
 <label>Unit<select id="unit"><option value="reps">Reps</option><option value="seconds">Seconds</option><option value="side">Reps per side</option></select></label></div>
 <div><div id="readout" role="status">3 sets of 8 reps. That’s 24 reps in total.</div><div id="graphic" aria-hidden="true"></div>
 <a id="to-cards" href="${root}journal#cards">Use these numbers on a practice card →</a></div></section>
 <p class="aside">The numbers illustrate notation. Choose a comfortable amount for your own practice.</p>`;
}

function journal(root, get, esc) {
  return `<section id="journal"><div>${label('Free download · 05 pages')}<h2>Four weeks of practice</h2>
 <p>Write down how a session felt while it’s still fresh. At the end of the month, look for the movement you kept coming back to.</p></div>
 <a data-action="download" href="${root}ladder.journal.pdf" download="Bodyweight-Practice-Journal.pdf">Get the journal ↓<small>Fillable or printable PDF</small></a></section>
 <section id="cards">${label('Print studio · 01')}<h2>Make a practice card</h2>
 <p>Choose a movement and an amount, then print or save the card as a PDF. Keep the last line for a note after your session.</p>
 <div class="card-tools" hidden><label>Exercise<select id="pick">${moves.map((slug) => `<option value="${slug}">${esc(get(slug).title)}</option>`).join('')}</select></label>
 <label>Sets<input type="number" min="1" max="8" id="cardsets" value="1"></label><label>Reps<input type="number" min="1" max="60" id="cardreps" value="5"></label>
 <button id="print" type="button">Print / Save PDF ↓</button></div>
 <div class="sheets">${moves
   .map((slug, i) => {
     const p = get(slug);
     return `<section class="sheet" data-move="${slug}"><div class="sheet-top">${label('Practice card &nbsp; / &nbsp; ' + n(i))}<strong class="count">1 × 5</strong></div><h3>${esc(p.title)}</h3><p>${esc(p.summary)}</p><p>${esc(p.body.split(/\n\s*\n/)[1] || '')}</p><div class="check-set"></div><div class="writing">Today I noticed</div><a href="${root}${slug}">Read the guide →</a></section>`;
   })
   .join('')}</div></section>`;
}

function interiors(root) {
  const pieces = [
    ['Wall bars', 'A tall frame repeats the grain of the window trim.', 0],
    ['Rings', 'A darker strap echoes the top bar and breaks up the pale wood.', 1],
    ['Parallettes', 'Low handles can disappear under a bench after practice.', 2],
  ];
  return `<section class="study"><div class="study-image">${room(root)}${pieces.map(([name], i) => `<a href="#object-${i}" aria-label="Explore ${name}">${n(i)}</a>`).join('')}</div>
 <div>${pieces.map(([name, note, g], i) => `<section id="object-${i}"><h2>${n(i)} &nbsp; ${name}</h2><p>${note}</p><a href="${root}${groups[g]}">Compare ${name.toLowerCase()} →</a></section>`).join('')}</div></section>
 <p class="aside">AI-generated concept illustration. For appearance only. Always check approved attachments and installation instructions with the manufacturer.</p>`;
}

function outdoors() {
  const spots = [
    [
      'Vasaparkens',
      'Norra innerstaden',
      'vasaparkens',
      'Look on the rise at the western end of the park. The stations are arranged around familiar movements like pushing, pulling and squatting.',
    ],
    [
      'Tantolundens',
      'Södermalm',
      'tantolundens',
      'A timber gym with adjustable resistance. Signs explain which muscles each station works. The city lists this site as adapted for accessibility.',
    ],
    [
      'Gärdets',
      'Gärdet',
      'gardets',
      'Just outside Kampementsbadet. Look for wooden stations, pull-up bars at different heights, a balance area and space to stretch.',
    ],
  ];
  return `<div class="tiles">${spots.map(([name, district, slug, copy], i) => `<section><div class="kicker">${n(i)} / ${district}</div><h2 lang="sv">${name} utegym</h2><p>${copy}</p><div class="links">${ext('https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent(name + ' utegym, Stockholm, Sweden'), 'Open map')}${ext('https://motionera.stockholm/hitta-utegym/utegym/' + slug + '-utegym/', 'City guide (SV)')}</div></section>`).join('')}</div>
 <div class="essay"><h2>Plan a first visit</h2><p>Pick the gym closest to a walk you already enjoy. The city’s map on each listing shows where the equipment sits within the park. Look for “Hitta hit” to find it. Check the city listing for closures before leaving.</p></div>`;
}

export function nordic(s, page, root, esc, preview, missing) {
  const get = (slug) => s.pages.find((p) => p.slug === slug);
  const item = page?.slug;
  const current =
    groups.includes(item) || item === 'home-gym-budget'
      ? 'equipment'
      : moves.includes(item)
        ? 'movement'
        : page && !Object.hasOwn(menu, item)
          ? 'guides'
          : item;
  const link = (slug, title) => `<a href="${root}${slug}">${esc(title)}</a>`;
  const title = esc(s.name);
  const word = title.endsWith('.fit') ? title.slice(0, -4) + '<span>.fit</span>' : title;
  const header = `<header><a class="brand" href="${root}">${ladderMark}<span class="word">${word}</span></a><nav aria-label="Main">${Object.entries(
    menu,
  )
    .map(
      ([key, t]) =>
        `<a href="${root}${key}"${current === key ? ' aria-current="' + (item === key ? 'page' : 'true') + '"' : ''}>${t}</a>`,
    )
    .join('')}</nav></header>`;
  const related = (list) =>
    `<div class="directory">${list.map((p, i) => `<a href="${root}${p.slug}"><span class="kicker">${n(i)} / ${esc(p.category)}</span><h2>${esc(p.title)}</h2><p>${esc(p.summary)}</p><b aria-hidden="true">↗</b></a>`).join('')}</div>`;
  const intro = (
    p,
  ) => `<div class="page-head">${label(groups.includes(p.slug) ? link('equipment', 'Equipment') + ' / ' + n(groups.indexOf(p.slug)) : esc(p.category))}
 <h1>${esc(p.title)}<span>.</span></h1><p>${esc(p.summary)}</p></div>`;
  const copy = (p, source = 'Source') =>
    `<div class="essay">${textBody(p, esc)}${p.link ? ext(esc(p.link), source) : ''}</div>`;
  const groupCount = (slug) =>
    slug === groups[0]
      ? s.ladder.products.length
      : s.nordic.products.filter((p) => p.group === slug).length;
  const catalog = () =>
    `<div class="equipment">${groups.map((slug, i) => `<a href="${root}${slug}"><div>${drawing(i)}</div><span class="kicker">${n(i)} / ${groupCount(slug)} models</span><h2>${['Swedish ladders', 'Wooden rings', 'Parallettes', 'Pull-up bars'][i]} ↗</h2><p>${['A fixed place for a variety of grips. Explore timber frames, steel uprights and removable bars.', 'A pair you can pack. Compare grip diameter, strap length and how you adjust the height.', 'A change of grip for floor exercises. Decide how much handle length you’ll actually use.', 'A single point for pulling movements. Choose between a wall fixture and a ladder attachment.'][i]}</p></a>`).join('')}</div>`;
  const comparison = () => {
    const products = s.nordic.products.filter((p) => p.group === item);
    const dimension = ['', 'Straps', 'L × W × H per bar', 'Mount / width'][groups.indexOf(item)];
    return `<section class="tiles gear">${products
      .map(
        (p, i) => `<section><div class="kicker">${n(i)} / ${esc(p.price)}</div><h2>${esc(p.name)}</h2><dl>
 <div><dt>Grip</dt><dd>${esc(p.grip)}</dd></div><div><dt>${dimension}</dt><dd>${esc(p.size)}</dd></div></dl><p>${esc(p.detail)}</p>
 <div class="links">${ext(esc(p.url), 'Listing & photos')}</div><small>Checked ${esc(p.checked)}</small>
 ${preview && p.photo ? `<details><summary>Seller photo</summary><img src="${root}${p.photo}" alt="${esc(p.name)} from the seller’s listing" loading="lazy"></details>` : ''}</section>`,
      )
      .join('')}</section>
 <p class="aside">Based on manufacturer listings. We haven’t tested these products. Prices are snapshots in the currency shown. Verify options, shipping and availability with the seller.</p>${copy(page)}`;
  };
  function main() {
    if (missing)
      return `<div class="page-head"><h1>Page not found<span>.</span></h1>${link('', 'Return home →')}</div>`;
    if (!page) return home(s, root, esc) + related(['interiors', 'outdoors', 'guides'].map(get));
    let body = '';
    if (item === 'equipment')
      body =
        catalog() + related([get('home-gym-budget'), get('interiors'), get('guides')].filter(Boolean));
    else if (item === 'home-gym-budget') body = budget(s, esc, root);
    else if (item === 'swedish-ladders') {
      // Only show the seller images inside the local preview. Strip the URLs from embedded JSON as well.
      const view = preview
        ? s
        : { ...s, ladder: { ...s.ladder, products: s.ladder.products.map(({ photo, ...p }) => p) } };
      body =
        ladder(view, esc, '', root) +
        related(
          s.pages.filter((p) => nordicArticle(p) && !moves.includes(p.slug) && p.category !== 'About'),
        );
    } else if (groups.includes(item))
      body =
        comparison() +
        related([get('home-gym-budget'), get('equipment'), get('movement')].filter(Boolean));
    else if (item === 'movement')
      body =
        reader(root) +
        copy(page, 'Further reading · Cleveland Clinic') +
        '<h2 class="sub">Practice the basics</h2>' +
        related(moves.map(get));
    else if (item === 'journal') body = journal(root, get, esc) + related([get('movement')]);
    else if (item === 'interiors') body = interiors(root) + copy(page) + related([get('equipment')]);
    else if (item === 'outdoors') body = outdoors() + related([get('movement'), get('journal')]);
    else if (item === 'guides') body = related(s.pages.filter((p) => p !== page));
    else if (moves.includes(item))
      body =
        copy(page, 'Illustrated steps · NHS') +
        `<p class="aside">Stay within a comfortable range and stop if it hurts.</p><div class="links">${link('journal?move=' + item + '#cards', 'Make a practice card →')}${link('movement', 'All movements →')}</div>`;
    else body = copy(page, 'View source') + related([get('swedish-ladders'), get('guides')]);
    if (
      page.body &&
      !groups.slice(1).includes(item) &&
      !['movement', 'interiors'].includes(item) &&
      !nordicArticle(page)
    )
      body += copy(page);
    return intro(page) + body;
  }
  return `<body>${header}<main>${main()}</main><footer><a class="brand word" href="${root}">${word}</a>${get('how-we-compare') ? link('how-we-compare', 'How we compare') : link('guides', s.heading)}${link('', 'Home ↑')}</footer></body>`;
}
