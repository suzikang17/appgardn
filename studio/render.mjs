import { palettes, address, validate } from './model.mjs';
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
  ${button(p.link, 'Visit resource')}${next !== p ? `<a class="next" href="${root}${next.slug}">Next &nbsp; / &nbsp; ${esc(next.title)} →</a>` : ''}</article>`;
}
export function render(
  s,
  { root = address(s).base, page = null, missing = false, preview = false } = {},
) {
  const { url } = address(s);
  const canonical = url + (page?.slug ?? '');
  const title = missing ? 'Page not found' : page ? page.title + ' — ' + s.name : s.name;
  const description = page?.summary ?? s.description;
  const [tint, ink, paper, accent] = palettes[s.palette];
  const data = {
    '@context': 'https://schema.org',
    '@type': page ? 'Article' : s.pages.length ? 'CollectionPage' : 'WebPage',
    name: title,
    url: canonical,
    description,
    ...(page
      ? {
          headline: page.title,
          articleSection: page.category,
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
      : `<link rel="canonical" href="${canonical}"><meta property="og:title" content="${esc(title)}"><meta property="og:type" content="${page ? 'article' : 'website'}"><meta property="og:url" content="${canonical}"><meta property="og:description" content="${esc(description)}"><meta property="og:site_name" content="${esc(s.name)}"><meta name="twitter:card" content="summary">
  <script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`
  }
  <link rel="icon" href="${root}icon.svg"><link rel="stylesheet" href="${root}style.css">
  ${s.finder && !page && !missing ? '<link rel="stylesheet" href="' + root + 'fit.css"><script defer src="' + root + 'fit.js"></script>' : ''}
  <style>:root{--tint:${tint};--ink:${ink};--paper:${paper};--accent:${accent}}</style></head>
  <body><header><a class="brand" href="${root}">${mark}${esc(s.name)}</a>${s.pages.length ? `<a href="${root}#library">${esc(s.heading)} ↓</a>` : ''}</header>
  <main>${missing ? `<article><h1>Page not found</h1><a href="${root}">Back to ${esc(s.name)}</a></article>` : page ? article(page, s, root) : `<section class="hero${s.motif === 'None' ? ' plain' : ''}"><div><h1>${esc(s.name)}</h1><p>${esc(s.description)}</p>${button(s.link, s.cta)}</div>${art(s.motif)}</section>${s.finder ? vinyl(s.finder, esc) : ''}${library(s, root)}`}</main>
  <footer><span>${esc(s.name)}</span><a href="${root}">Home ↑</a></footer>
  ${!missing && !page && s.pages.length ? `<script src="${root}explore.js" defer></script>` : ''}</body></html>`;
}
export function files(s, assets, previewRoot) {
  validate(s);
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
      previewRoot
        ? 'User-agent: *\nDisallow: /\n'
        : `User-agent: *\nAllow: /\nSitemap: ${url}sitemap.xml\n`,
    ],
    [
      'icon.svg',
      mark
        .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
        .replace('currentColor', palettes[s.palette][0])
        .replace('<path', `<rect width="24" height="24" rx="5" fill="${palettes[s.palette][1]}"/><path`),
    ],
    ...Object.entries(assets).filter(([key]) => s.finder || !key.startsWith('fit.')),
  ]);
}
