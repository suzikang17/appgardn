import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
const cli = fileURLToPath(new URL('../../node_modules/wrangler/bin/wrangler.js', import.meta.url));
const exec = promisify(execFile);
async function wrangler(args) {
  try {
    const { stdout } = await exec(process.execPath, [cli, ...args, '--json'], {
      timeout: 45000,
      env: { ...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false' },
    });
    return JSON.parse(stdout);
  } catch {
    throw Error('Could not verify Cloudflare access. Run npx wrangler login in the project folder.');
  }
}
// Only the account ID leaves this module. Never log credentials or send them to Studio.
export async function resolveAccount(
  subdomain,
  read = wrangler,
  request = fetch,
  pinned = process.env.CLOUDFLARE_ACCOUNT_ID,
) {
  const { accounts } = await read(['whoami']);
  const candidates = accounts.filter((a) => /^[a-f0-9]{32}$/.test(a.id) && (!pinned || pinned === a.id));
  const { token } = await read(['auth', 'token']);
  if (!token) throw Error('Use Wrangler OAuth or a scoped Cloudflare API token.');
  for (const { id } of candidates) {
    const response = await request(
      'https://api.cloudflare.com/client/v4/accounts/' + id + '/workers/subdomain',
      {
        headers: { Authorization: 'Bearer ' + token },
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
      },
    );
    if (response.ok && (await response.json()).result?.subdomain === subdomain) return id;
  }
  throw Error(
    'Could not verify ' +
      subdomain +
      '.workers.dev. Check the Workers subdomain, login and Workers read access.',
  );
}

// Use the existing CLI login for read-only zone and binding discovery.
// Only return the fields needed by the local editor.
export async function domainInventory(subdomain, id, read = wrangler, request = fetch) {
  id ??= await resolveAccount(subdomain);
  const { token } = await read(['auth', 'token']);
  if (!token) throw Error('Use a Wrangler OAuth login or a scoped Cloudflare API token.');
  async function pages(endpoint) {
    const items = [];
    for (let page = 1; page <= 100; page++) {
      const url = new URL('https://api.cloudflare.com/client/v4/' + endpoint);
      url.searchParams.set('page', page);
      url.searchParams.set('per_page', 50);
      const r = await request(url, {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(12000),
        redirect: 'error',
      });
      const data = await r.json();
      if (!r.ok || !data.success || !Array.isArray(data.result))
        throw Error(
          'Unable to read Cloudflare zones or Worker domains. Check your Wrangler permissions.',
        );
      items.push(...data.result);
      if (page >= (data.result_info?.total_pages ?? 1)) return items;
    }
    throw Error('Too many pages to verify all domain bindings.');
  }
  const [zones, domains] = await Promise.all([
    pages('zones?account.id=' + id),
    pages('accounts/' + id + '/workers/domains'),
  ]);
  return {
    zones: zones.filter((z) => z.account?.id === id).map(({ name, status }) => ({ name, status })),
    domains: domains.map(({ hostname, service }) => ({ hostname, service })),
  };
}
