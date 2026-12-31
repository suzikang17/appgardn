import { expandCatalog } from '../sites/scandinavian-fit/collection.mjs';
import { palettes, address, validate } from './model.mjs';
import { ladder, ladderMark } from './ladder.mjs';
import { nordic, nordicArticle } from '../sites/scandinavian-fit/nordic.mjs';
import { vinyl } from './finder.mjs';
import { art } from './art.mjs';
export const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );
const arrow = '<span aria-hidden="true">↗</span>';
const mark =
  '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0v24M0 12h24M3.5 3.5l17 17M20.5 3.5l-17 17" fill="none" stroke="currentColor" stroke-width="3.8"/></svg>';
const button = (url, label) =>
  url && label
    ? `<a class="cta" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${arrow}</a>`
    : '';
function library(s, root) {
  if (!s.pages.length) return '';
  const categories = [...new Set(s.pages.map((p) => p.category))];
  return `<section id="library"><div class="bar"><h2>${esc(s.heading)} <small>${s.pages.length}</small></h2>
  <label class="search" hidden><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input type="search" placeholder="Search entries" aria-label="Search entries"></label></div>
  ${s.question ? '<p style="margin-top:1em">' + esc(s.question) + '</p>' : ''}<div class="filters" hidden><button aria-pressed="true">All</button>${categories.map((c) => `<button aria-pressed="false" data-category="${esc(c)}">${esc(c)}</button>`).join('')}</div>
  <div class="cards">${s.pages.map((p, i) => `<a class="card" href="${root}${p.slug}" data-tag="${esc(p.category)}"><div class="eyebrow"><span>${String(i + 1).padStart(2, '0')} &nbsp; / &nbsp; ${esc(p.category)}</span>${arrow}</div><h3>${esc(p.title)}</h3><p>${esc(p.summary)}</p></a>`).join('')}</div>
  <p role="status" id="empty" hidden>No matches. Try another search or category.</p></section>`;
}
function article(p, s, root) {
  const next = s.pages[(s.pages.indexOf(p) + 1) % s.pages.length];
  return `<article><a href="${root}#library">← ${esc(s.heading)}</a>
  <div class="eyebrow">${esc(p.category)}</div><h1>${esc(p.title)}</h1><p class="lead">${esc(p.summary)}</p>
  ${p.body
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => (b.startsWith('## ') ? `<h2>${esc(b.slice(3))}</h2>` : `<p>${esc(b)}</p>`))
    .join('')}
  ${s.ladder ? '<a class="cta" href="' + root + '#finder">Check your room →</a> ' : ''}${s.finder ? '<a class="cta" href="' + root + '#finder">Compare stands →</a> ' : ''}${button(p.link, s.ladder ? 'View source' : 'Visit resource')}${next !== p ? `<a class="next" href="${root}${next.slug}">Next &nbsp; / &nbsp; ${esc(next.title)} →</a>` : ''}</article>`;
}
export function render(s, { root = address(s).base, page = null, missing = false, preview = false } = {}) {
  const { url } = address(s);
  const canonical = url + (page?.slug ?? '');
  const title = missing
    ? 'Page not found'
    : page
      ? page.title + ' — ' + s.name
      : s.nordic
        ? s.name + ' | A home you can move in'
        : s.finder
          ? 'Record Player Stands with Vinyl Storage | ' + s.name
          : s.ladder
            ? s.name + ' | Compare stall bars for home'
            : s.name;
  const description = page?.summary ?? s.description;
  const [tint, ink, paper, accent] = palettes[s.palette];
  const isArticle = page && (!s.nordic || nordicArticle(page));
  const data = {
    '@context': 'https://schema.org',
    '@type': isArticle ? 'Article' : page ? 'WebPage' : s.pages.length ? 'CollectionPage' : 'WebPage',
    name: title,
    url: canonical,
    description,
    ...(page
      ? {
          ...(isArticle ? { headline: page.title, articleSection: page.category } : {}),
          isPartOf: { '@type': 'WebSite', name: s.name, url },
        }
      : s.pages.length
        ? {
            mainEntity: {
              '@type': 'ItemList',
              itemListElement: s.pages.map((p, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                url: url + p.slug,
                name: p.title,
              })),
            },
          }
        : {}),
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title><meta name="description" content="${esc(description)}">
  ${missing || preview ? '<meta name="robots" content="noindex,nofollow">' : ''}
  ${
    missing
      ? ''
      : `<link rel="canonical" href="${canonical}"><meta property="og:title" content="${esc(title)}"><meta property="og:type" content="${isArticle ? 'article' : 'website'}"><meta property="og:url" content="${canonical}"><meta property="og:description" content="${esc(description)}"><meta property="og:site_name" content="${esc(s.name)}"><meta name="twitter:card" content="summary">
  <script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`
  }
  <link rel="icon" href="${root}icon.svg"><link rel="stylesheet" href="${root}style.css">
  ${s.nordic ? `<script defer src="${root}nordic.js"></script>` : ''}
  ${s.ladder ? '<link rel="stylesheet" href="' + root + 'ladder.css">' + ((s.nordic ? page?.slug === 'swedish-ladders' : !page) && !missing ? '<script defer src="' + root + 'ladder.js"></script>' : '') : ''}
  ${s.nordic ? `<link rel="stylesheet" href="${root}nordic.css"><meta property="og:image" content="${url}nordic.room.webp">` : ''}
  ${s.finder && !page && !missing ? '<link rel="stylesheet" href="' + root + 'fit.css"><script defer src="' + root + 'fit.js"></script>' : ''}
  ${missing ? '' : '<script defer data-kind="' + (s.finder || s.ladder ? 'finder' : 'guide') + '" src="' + root + 'signals.js"></script>'}
  <style>:root{--tint:${tint};--ink:${ink};--paper:${paper};--accent:${accent}}</style></head>
  ${
    s.nordic
      ? nordic(s, page, root, esc, preview, missing)
      : `
  <body><header><a class="brand" href="${root}">${s.ladder ? ladderMark : mark}${esc(s.name)}</a>${s.ladder ? `<nav aria-label="Main"><a href="${root}#shortlist">Equipment</a><a href="${root}#journal">Journal</a>${s.pages.length ? `<a href="${root}#library">${esc(s.heading)}</a>` : ''}</nav>` : s.pages.length ? `<a href="${root}#library">${esc(s.heading)} ↓</a>` : ''}</header>
  <main>${missing ? `<article><h1>Page not found</h1><a href="${root}">Back to ${esc(s.name)}</a></article>` : page ? article(page, s, root) : s.ladder ? ladder(s, esc, button(s.link, s.cta), root) + library(s, root) : `<section class="hero${s.motif === 'None' ? ' plain' : ''}"><div><h1>${esc(s.name)}</h1><p>${esc(s.description)}</p>${button(s.link, s.cta)}</div>${art(s.motif)}</section>${s.finder ? vinyl(s.finder, esc) : ''}${library(s, root)}`}</main>
  <footer><span>${esc(s.name)}</span><a href="${root}">Home ↑</a></footer>
  ${!missing && !page && s.pages.length ? `<script src="${root}explore.js" defer></script>` : ''}</body>`
  }</html>`;
}
export function files(s, assets, previewRoot) {
  validate(s);
  // Seller images are an optional, local-only asset pack. Keep the saved
  // catalog intact so editing on a clean checkout never erases photo references.
  if (s.ladder) {
    const withoutPhotos = (catalog) => ({
      ...catalog,
      products: catalog.products.map(({ photo, ...product }) => product),
    });
    s = { ...s };
    if (!Object.keys(assets).some((name) => /^ladder\..+\.webp$/.test(name)))
      s.ladder = withoutPhotos(s.ladder);
    if (s.nordic && !assets['nordic.rogue.webp'] && !assets['nordic.benchk.webp'])
      s.nordic = withoutPhotos(s.nordic);
    if (!s.nordic && !assets['ladder.webp']) {
      if (!assets['nordic.room.webp']) throw Error('Missing room illustration.');
      assets = { ...assets, 'ladder.webp': assets['nordic.room.webp'] };
      s.ladder = { ...s.ladder, coverModel: undefined };
    }
  }
  if (s.nordic) s = expandCatalog(s, assets, !!previewRoot);
  const photos = new Set(s.ladder?.products.map((p) => p.photo).filter(Boolean));
  if (s.nordic) for (const p of s.nordic.products) if (p.photo) photos.add(p.photo);
  for (const photo of photos) if (!assets[photo]) throw Error('Missing product image ' + photo);
  const { url } = address(s);
  const opts = { root: previewRoot, preview: !!previewRoot };
  return new Map([
    ['index.html', render(s, opts)],
    ['404.html', render(s, { ...opts, missing: true })],
    ...s.pages.map((page) => [page.slug + '.html', render(s, { ...opts, page })]),
    [
      'sitemap.xml',
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', ...s.pages.map((p) => p.slug)].map((slug) => `<url><loc>${url}${slug}</loc></url>`).join('\n')}</urlset>`,
    ],
    [
      'robots.txt',
      previewRoot ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\nSitemap: ${url}sitemap.xml\n`,
    ],
    [
      'icon.svg',
      (s.ladder ? ladderMark : mark)
        .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
        .replace('currentColor', s.ladder ? '#fff' : palettes[s.palette][0])
        .replace(
          '<path',
          `<rect width="24" height="24" rx="5" fill="${s.ladder ? '#1547cf' : palettes[s.palette][1]}"/><path`,
        ),
    ],
    ...Object.entries(assets).filter(
      ([key]) =>
        (!key.startsWith('nordic.') ||
          (s.nordic &&
            (!key.endsWith('.webp') ||
              /^nordic\.(room|bedroom|office|studio)\.webp$/.test(key) ||
              Object.values(s.approved).includes(key) ||
              (previewRoot && Object.values(s.review).includes(key)) ||
              (previewRoot && photos.has(key))))) &&
        (!s.nordic ||
          !key.startsWith('ladder.') ||
          !key.endsWith('.webp') ||
          (previewRoot && photos.has(key))) &&
        (s.finder || !key.startsWith('fit.')) &&
        (s.ladder || !key.startsWith('ladder.')) &&
        (!/^ladder\..+\.webp$/.test(key) || photos.has(key)),
    ),
  ]);
}
