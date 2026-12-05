> Historical design notes. Current source includes authentication and a registration UI, but does not rewrite HTML. Use [the namespace contract](namespaces.md) for new apps; hosting limits and prices below are historical, not current guarantees.

# How appgardn Works: Building a Subdomain Routing Platform From Scratch

I wanted a way to give my projects clean URLs under one domain. Instead of remembering `manual-kb-production.up.railway.app`, I wanted `sk.appgardn.com/manual-kb`. And I wanted anyone else to be able to do the same — claim a username, link their apps, done.

Here's how I built it for $0/month.

## The idea

You sign in with GitHub. Your username becomes your subdomain. You register your apps by pasting their deploy URLs. The platform routes traffic to them.

```
sk.appgardn.com              → your app directory
sk.appgardn.com/manual-kb    → proxies to Railway
sk.appgardn.com/portfolio    → proxies to Vercel
```

Your apps stay deployed wherever they are. Nothing changes on their end.

## The pieces

The whole thing runs on Cloudflare's free tier:

- **Cloudflare DNS** — wildcard record catches all subdomains
- **Cloudflare Worker** — a tiny JavaScript proxy that routes requests
- **Cloudflare KV** — a key-value store that maps usernames and apps to upstream URLs
- **GitHub OAuth** — for auth and username claiming

No servers. No database. No monthly bill.

## How wildcard DNS works

When you buy a domain, you can add DNS records for specific subdomains:

```
manuals-kb.appgardn.com  →  some-ip
blog.appgardn.com        →  another-ip
```

But you can also add a wildcard:

```
*.appgardn.com  →  appgardn.com (proxied through Cloudflare)
```

This catches *every* subdomain — `sk.appgardn.com`, `alex.appgardn.com`, `literally-anything.appgardn.com` — and sends the traffic to Cloudflare. From there, a Worker script decides what to do with it.

One DNS record handles unlimited users.

## The Worker: a programmable reverse proxy

A Cloudflare Worker is a JavaScript function that runs on every request. It sits between the user's browser and your app:

```
Browser → Cloudflare Worker → Your actual app (Railway/Vercel/wherever)
```

Here's the core logic:

```javascript
const url = new URL(request.url);
const subdomain = url.hostname.split('.')[0];   // "sk"
const appName = url.pathname.split('/')[1];      // "manual-kb"

// Look up where to send this request
const upstream = await env.ROUTES.get(`${subdomain}/${appName}`);

// Strip the app prefix and proxy
const remainingPath = url.pathname.replace(`/${appName}`, '') || '/';
return fetch(upstream + remainingPath, request);
```

The KV store is just a lookup table:

```
sk/manual-kb  →  https://manual-kb-production.up.railway.app
sk/portfolio  →  https://my-portfolio.vercel.app
```

The Worker reads the subdomain and first path segment, looks up the upstream URL, strips the prefix, and forwards everything else.

## The tricky part: static assets

Single-page apps (React, Next.js, etc.) serve HTML that references assets at absolute paths:

```html
<script src="/assets/index-abc123.js"></script>
```

When your app is at `sk.appgardn.com/manual-kb`, the browser requests `sk.appgardn.com/assets/index-abc123.js`. But the Worker sees `/assets` as an app name, can't find it in KV, and returns 404.

Two fixes:

1. **HTML rewriting** — the Worker rewrites paths in HTML responses, turning `/assets/` into `/manual-kb/assets/`
2. **Referer fallback** — for requests that don't match any app, the Worker checks the `Referer` header to figure out which app the request came from

This means apps don't need to configure a base path. They think they're running at `/` and everything just works.

## Auth: GitHub OAuth

Without auth, anyone could register apps under any username. GitHub OAuth solves this:

1. User clicks "Sign in with GitHub"
2. Redirected to GitHub, grants access
3. GitHub redirects back with a code
4. Worker exchanges the code for an access token
5. Worker creates a session (stored in KV with a 30-day TTL)
6. User's GitHub username becomes their namespace

The first login claims the username. After that, only the GitHub account that claimed it can register or delete apps under it.

The session is stored as a cookie (`appgardn_session`) scoped to `.appgardn.com`, so it works across all subdomains.

## The DNS rabbit hole

Setting all this up taught me more about DNS than I expected.

### Records you need

| Type | Name | Value | Proxy | Purpose |
|------|------|-------|-------|---------|
| A | `@` | `192.0.2.1` | Proxied | Root domain (dummy IP, Worker intercepts) |
| CNAME | `*` | `appgardn.com` | Proxied | Wildcard — catches all subdomains |
| CNAME | `api` | `appgardn.com` | Proxied | API subdomain |

The `192.0.2.1` address is a dummy — Cloudflare's Worker intercepts all traffic before it ever reaches that IP. This is the standard way to use Workers on a root domain.

### Proxied vs DNS only

Cloudflare records have two modes:

- **Proxied (orange cloud)** — traffic goes through Cloudflare. Required for Workers to intercept requests.
- **DNS only (grey cloud)** — Cloudflare just answers the DNS query, traffic goes directly to the target.

For the Worker routes, you need proxied. For direct Railway/Vercel custom domains, you need DNS only (they handle their own SSL).

### The DNS server you're using matters

This one bit me. I added a new A record for `appgardn.com`, but my browser couldn't resolve it. Meanwhile, `dig @1.1.1.1 appgardn.com` returned the correct IP instantly.

The problem: my Mac was using my home router as its DNS server (`192.168.1.1`), and the router was caching a stale "this domain doesn't exist" response from before I added the record.

The fix:

```bash
networksetup -setdnsservers Wi-Fi 1.1.1.1 1.0.0.1
```

This switches your DNS to Cloudflare's public resolver (`1.1.1.1`), which updates faster than most ISP/router DNS. If you're doing any DNS work, just default to `1.1.1.1`. Your ISP/router DNS is almost always slower to update.

### How DNS resolution actually works

When you type `sk.appgardn.com`:

1. Your browser asks your configured DNS resolver ("Where is `sk.appgardn.com`?")
2. The resolver asks the root DNS servers, which point to Cloudflare's nameservers
3. Cloudflare's nameserver matches the wildcard record and returns its proxy IPs
4. Your browser connects to Cloudflare
5. The Worker runs and proxies to the right upstream

If step 1 is talking to a stale DNS cache (your router, your ISP), you'll get the wrong answer even though every other DNS server on the internet has the right one.

## The full request flow

```
sk.appgardn.com/manual-kb/api/manuals

1. DNS: *.appgardn.com → Cloudflare proxy IPs
2. Cloudflare: route matches *.appgardn.com/* → Worker
3. Worker: subdomain = "sk", app = "manual-kb"
4. KV lookup: "sk/manual-kb" → "https://manual-kb-production.up.railway.app"
5. Proxy: GET https://manual-kb-production.up.railway.app/api/manuals
6. Response flows back through Worker → Cloudflare → browser
```

The user sees `sk.appgardn.com/manual-kb/api/manuals` and gets a response from a Railway app. No redirects, no CORS, no client-side config.

## What it costs

| Service | What it does | Cost |
|---------|-------------|------|
| Cloudflare DNS | Wildcard routing | Free |
| Cloudflare Workers | Request proxy | Free (100k req/day) |
| Cloudflare KV | Routing table + sessions | Free (100k reads/day) |
| GitHub OAuth | Auth | Free |
| Domain registration | `appgardn.com` | ~$10/year |

## What's next

- **GitHub repo scanning** — since users auth with GitHub (with repo scope), we can scan their repos for languages, activity, LOC, and auto-generate richer project cards
- **Profile pages** — instead of a plain list, a proper portfolio page for each user
- **Auto-deploy integration** — detect when a user pushes to GitHub and auto-update their routing
- **Health checks** — ping upstream URLs and show live/down status
- **Analytics** — request counts per app
