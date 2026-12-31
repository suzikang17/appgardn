// Runs only on the production Worker. Never redirect a retail link through here.
import { productId, products, shop, expandCatalog } from './collection.mjs';
export function clickWorker(site) {
  const sellers = Object.fromEntries(products(site).map((p) => [productId(p), shop(p)]));
  const pages = expandCatalog(site, {}).pages.map((p) => p.slug);
  pages.push('home');
  return `import fallback from './redirect.mjs';
const sellers = ${JSON.stringify(sellers)};
const pages = new Set(${JSON.stringify(pages)});
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname !== env.PRIMARY_HOST || !['/catalog-click', '/catalog-traffic'].includes(url.pathname)) {
      return fallback.fetch(request, env);
    }
    const header = (name) => request.headers.get(name);
    if (request.method !== 'POST' || header('Origin') !== url.origin ||
        header('Sec-GPC') === '1' || header('DNT') === '1' ||
        !/^text\\/plain\\b/i.test(header('Content-Type') || '') ||
        !(Number(header('Content-Length')) > 0 && Number(header('Content-Length')) <= 128)) {
      return new Response(null,{status:400});
    }
    const fields = (await request.text()).split('|');
    if (url.pathname === '/catalog-traffic') {
      const [page,action,channel] = fields;
      const tools = { room_check: 'swedish-ladders', budget_use: 'home-gym-budget', journal_download: 'journal' };
      if (fields.length !== 3 || !pages.has(page) ||
          (action !== 'view' && (!Object.hasOwn(tools, action) || tools[action] !== page)) ||
          !['internal','unknown','search','referral'].includes(channel)) {
        return new Response(null, {status:400});
      }
      env.TRAFFIC.writeDataPoint({indexes:[page],blobs:[page,action,channel]});
      return new Response(null, {status:204});
    }
    const [product,page,...extra] = fields;
    if(extra.length || !Object.hasOwn(sellers, product) || !pages.has(page)){
      return new Response(null,{status:400});
    }
    env.CATALOG.writeDataPoint({indexes:[product],blobs:[product,sellers[product],page]});
    return new Response(null, {status:204});
  }
};`;
}
