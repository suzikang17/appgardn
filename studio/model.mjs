import { validateLadder } from './ladder.mjs';
import { validateNordic } from '../sites/scandinavian-fit/nordic.mjs';
import { validateFinder } from './finder.mjs';
export const palettes = {
  Citrus: ['#e5ed99', '#192f29', '#faf9f3', '#fa895d'],
  Pool: ['#b7ddf5', '#142f49', '#f7fafb', '#ffa65e'],
  Clay: ['#ffb591', '#462223', '#fff9f3', '#ffe895'],
  Iris: ['#d7cbff', '#302354', '#faf8ff', '#fc9073'],
  Fern: ['#b5dcbe', '#163e33', '#f9faf4', '#ffd268'],
};
export const motifs = ['Telescope', 'Leaves', 'Records', 'Landscape', 'None'];
export const slugify = (text) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 39)
    .replace(/^-|-$/g, '');
export const validSlug = (s) =>
  typeof s === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length >= 2 && s.length <= 39;
export function blank(name, description = '') {
  return {
    name,
    slug: slugify(name),
    description,
    namespace: 'sk',
    target: 'workers',
    account: 'appgardn',
    domain: '',
    palette: 'Citrus',
    motif: 'Telescope',
    heading: 'Explore',
    cta: '',
    link: '',
    pages: [],
  };
}
export function address(s) {
  const worker = 'ag-' + s.namespace + '-' + s.slug;
  const base = s.target === 'garden' ? '/' + s.slug + '/' : '/';
  const upstream = 'https://' + worker + '.' + s.account + '.workers.dev';
  const origin =
    s.target === 'domain'
      ? 'https://' + s.domain
      : s.target === 'garden'
        ? 'https://' + s.namespace + '.appgardn.com'
        : upstream;
  return { worker, base, origin, upstream, url: origin + base };
}
export function validate(s, release = false) {
  function field(value, label, max, required = false) {
    if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
      throw Error('Check ' + label + ' (up to ' + max + ' characters).');
  }
  function link(url) {
    field(url, 'destination URL', 2048);
    if (!url) return;
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password)
      throw Error('Use an http or https link without credentials.');
  }
  if (
    !validSlug(s.slug) ||
    !validSlug(s.namespace) ||
    s.namespace.length > 30 ||
    /^(api|www|appgardn|admin|app|help|support)$/.test(s.namespace) ||
    address(s).worker.length > 63
  )
    throw Error(
      'Use lowercase names with single hyphens (2–39 characters, namespace up to 30, worker up to 63).',
    );
  if (
    !['workers', 'domain', 'garden'].includes(s.target) ||
    !Object.hasOwn(palettes, s.palette) ||
    !motifs.includes(s.motif)
  )
    throw Error('Choose a valid destination, theme and illustration.');
  const host = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  field(s.account, 'Workers subdomain', 63, true);
  field(s.domain, 'domain', 253);
  if (!host.test(s.account)) throw Error('Enter your Workers subdomain without .workers.dev.');
  if (
    s.target === 'domain' &&
    (!s.domain.split('.').every((p) => host.test(p)) ||
      !/\.[a-z]{2,}$/.test(s.domain) ||
      /(^|\.)(workers\.dev|appgardn\.com)$/.test(s.domain))
  )
    throw Error('Enter your own hostname, like guide.example.com.');
  if (s.redirectWorkers !== undefined && typeof s.redirectWorkers !== 'boolean')
    throw Error('Invalid redirect setting.');
  if (
    s.redirectWww !== undefined &&
    (typeof s.redirectWww !== 'boolean' ||
      (s.target === 'domain' && s.redirectWww && (s.domain.startsWith('www.') || s.domain.length > 249)))
  )
    throw Error('Use a root domain for the www redirect.');
  field(s.name, 'site name', 100, true);
  field(s.description, 'description', 500, release);
  field(s.heading, 'section title', 65, true);
  field(s.cta, 'button text', 45);
  link(s.link);
  if (release && Boolean(s.cta.trim()) !== Boolean(s.link))
    throw Error('Fill in both the button label and URL, or leave both blank.');
  if (!Array.isArray(s.pages) || s.pages.length > 500) throw Error('Use up to 500 entries per site.');
  const used = new Set(['index', '404', 'robots', 'sitemap', 'style', 'explore', 'icon']);
  for (const p of s.pages) {
    if (!validSlug(p.slug) || used.has(p.slug))
      throw Error('Choose a unique page slug (2–39 characters) for ' + p.title + '.');
    used.add(p.slug);
    field(p.title, 'page title', 120, true);
    field(p.category, 'category', 48, true);
    field(p.summary, 'page description', 500, true);
    field(p.body, 'page text', 50000);
    link(p.link);
  }
  if (s.ladder && s.finder) throw Error('Use a single finder per site.');
  if (s.ladder) validateLadder(s.ladder);
  if (s.nordic !== undefined) validateNordic(s);
  if (s.finder) validateFinder(s.finder);
  if (s.question !== undefined) field(s.question, 'filter question', 180);
  return s;
}
