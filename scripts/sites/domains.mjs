import { address, validate } from '../../studio/model.mjs';
import { domainInventory } from './account.mjs';

async function publicDNS(hostname) {
  const answers = await Promise.all(
    ['A', 'AAAA', 'CNAME'].map(async (type) => {
      const response = await fetch(
        'https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(hostname) + '&type=' + type,
        {
          headers: { accept: 'application/dns-json' },
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!response.ok) throw Error('Public DNS check unavailable.');
      const reply = await response.json();
      if (![0, 3].includes(reply.Status)) throw Error('DNS lookup failed. Check your nameservers.');
      return (reply.Answer || []).some((r) => [1, 5, 28].includes(r.type));
    }),
  );
  return answers.some(Boolean);
}
export async function checkDomain(s, id, inventory = domainInventory, lookup = publicDNS) {
  validate(s);
  if (s.target !== 'domain') throw Error('Select a custom domain.');
  const { worker } = address(s);
  const { zones, domains } = await inventory(s.account, id);
  const zone = zones
    .filter((z) => s.domain === z.name || s.domain.endsWith('.' + z.name))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (!zone)
    throw Error('Add this domain to the selected Cloudflare account and activate its nameservers first.');
  if (zone.status !== 'active')
    throw Error('The zone ' + zone.name + ' is ' + zone.status + '. Wait for activation.');
  const hosts = s.redirectWww ? [s.domain, 'www.' + s.domain] : [s.domain];
  if (s.redirectWww && zone.name !== s.domain) throw Error('Choose the root zone for a www redirect.');
  if (domains.some((d) => hosts.includes(d.hostname) && d.service !== worker))
    throw Error('This hostname is already assigned to another Worker. Choose a different hostname.');
  if (domains.some((d) => d.service === worker && !hosts.includes(d.hostname)))
    throw Error(
      'This Worker already has a different custom domain. Review that binding in Cloudflare before changing it.',
    );
  const unbound = hosts.filter((host) => !domains.some((d) => d.hostname === host));
  if (!unbound.length) return 'Connected to ' + worker + '. Check HTTPS after deploying.';
  for (const host of unbound)
    if (await lookup(host))
      throw Error(
        host +
          ' already resolves in public DNS. Choose an unused hostname to avoid interrupting an existing site.',
      );
  return (
    'Active zone · ' +
    zone.name +
    '. No public web records or competing Worker found. Cloudflare makes the final DNS check at publish time.'
  );
}

// Preserve deep links when moving a standalone workers.dev experiment.
export const redirectModule = `export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.hostname===env.LEGACY_HOST || url.hostname===env.WWW_HOST){
      url.hostname=env.PRIMARY_HOST;
      url.protocol='https:';
      url.port='';
      return Response.redirect(url.toString(),301);
    }
    return env.ASSETS.fetch(request);
  }
};`;
