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
