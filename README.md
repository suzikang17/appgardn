# appgardn

A routing layer that gives users custom subdomains on `appgardn.com`. Users claim a namespace (e.g. `sk`), register their deployed apps, and get URLs like `sk.appgardn.com/manual-kb`.

Apps can be hosted anywhere — Railway, Vercel, Fly, wherever. The router just proxies to them.

## How it works

```
sk.appgardn.com/manual-kb/api/manuals
       │            │          │
       │            │          └── forwarded as /api/manuals to upstream
       │            └──────────── looked up in KV: sk/manual-kb → upstream URL
       └───────────────────────── wildcard DNS catches all subdomains
```

1. **Wildcard DNS** (`*.appgardn.com`) resolves all subdomains to Cloudflare
2. **Cloudflare Worker** reads the subdomain + first path segment
3. **KV lookup** maps `username/app` to an upstream URL
4. **Proxy** forwards the request (stripping the app prefix) and rewrites asset paths in HTML responses

## Architecture

- **Cloudflare Worker** — the router (`src/worker.js`)
- **Cloudflare KV** — stores routing table (`username/app → upstream URL`)
- **Cloudflare DNS** — wildcard record catches all subdomains

No servers. No database. Everything runs on Cloudflare's free tier.

## API

All requests go to `api.appgardn.com`.

### Register an app

```bash
curl -X POST https://api.appgardn.com/register \
  -H "Content-Type: application/json" \
  -d '{"username":"sk","app":"manual-kb","upstream":"https://manual-kb-production.up.railway.app"}'
```

Response:
```json
{
  "registered": true,
  "domain": "sk.appgardn.com/manual-kb",
  "upstream": "https://manual-kb-production.up.railway.app"
}
```

### List a user's apps

```bash
curl https://api.appgardn.com/apps/sk
```

### Remove an app

```bash
curl -X DELETE https://api.appgardn.com/apps/sk/manual-kb
```

## User-facing URLs

| URL | What it shows |
|-----|---------------|
| `appgardn.com` | Landing page |
| `sk.appgardn.com` | User's app directory |
| `sk.appgardn.com/manual-kb` | Proxied app |
| `api.appgardn.com/register` | Registration API |

## Setup

### Prerequisites

- Cloudflare account (free) with `appgardn.com` domain
- Node.js + npm
- Wrangler CLI (`npm install -g wrangler`)

### Cloudflare DNS records

| Type | Name | Target | Proxy |
|------|------|--------|-------|
| CNAME | `*` | `appgardn.com` | Proxied (orange) |
| CNAME | `api` | `appgardn.com` | Proxied (orange) |

### Cloudflare Worker routes

| Route | Worker |
|-------|--------|
| `*.appgardn.com/*` | appgardn-router |
| `appgardn.com/*` | appgardn-router |

### Deploy

```bash
# Install dependencies
npm install

# Login to Cloudflare
npx wrangler login

# Create KV namespace (first time only)
npx wrangler kv namespace create ROUTES
# Copy the ID into wrangler.toml

# Deploy
npx wrangler deploy
```

### Local development

```bash
npx wrangler dev
```

## How the proxy handles static assets

SPAs serve HTML that references assets at absolute paths like `/assets/index.js`. When proxied under `/manual-kb`, the browser would request `sk.appgardn.com/assets/index.js` — which the router doesn't know how to route.

The worker handles this two ways:

1. **HTML rewriting** — rewrites `src="/assets/..."` to `src="/manual-kb/assets/..."` in HTML responses
2. **Referer fallback** — if a request doesn't match any app, checks the `Referer` header to figure out which app it came from, and proxies accordingly

## TODO

- [ ] UI for claiming namespaces and registering apps (instead of curl)
- [ ] Auto-deploy via GitHub Actions (currently manual `wrangler deploy`)
- [ ] Auth for the registration API (currently open)
- [ ] User profiles / customizable directory pages
- [ ] Health checks for upstream URLs
- [ ] Usage analytics per app
