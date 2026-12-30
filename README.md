# Appgardn Studio

Create and publish a standalone site, an Appgardn site, or an interactive app.

**Quick start** — Double-click **Open Studio.command** on macOS. Or use Node 22.12+, run `npm ci` and `npm run studio`, then visit http://127.0.0.1:4317/.

Start with **Niche Explorer → Pages → New site ↗** to turn an example into a draft, or use **New site** for a blank page. [Read the publishing and import guide](docs/studio.md).

```sh
npm run site -- new "Window garden" --description "A field guide to plants for small apartments."
npm run site -- check window-garden
```

The example stays local until you explicitly publish. The site command builds searchable static pages with per-page metadata. The app command below scaffolds a React project.

## Interactive apps

A personal app garden: `https://<namespace>.appgardn.com/<app>/`.

## Create an experiment

```sh
npm ci
npm run new:app -- sk habits
npm install
npm run dev -w @appgardn/sk-habits
```

Open the local dev URL at `/habits/`. The manifest supplies the prefix automatically. New apps use the React + TypeScript + Vite starter, with a static Cloudflare deployment configuration. See the generated README for deployment and route registration; these require your authenticated accounts and are not performed by scaffolding.

Run `npm run check`, `npm test`, `npm run build --workspaces`, and `npm run test:browser` before publishing. Browser tests require `npx playwright install chromium` once locally.

Read [AGENTS.md](AGENTS.md) for AI development rules and [the namespace contract](docs/namespaces.md) for routing modes, portability and limitations.

## Existing router

The Cloudflare Worker in `src/worker.js` provides GitHub login, namespace claims, app registration, directory pages and reverse proxying. `npm run dev` and `npm run deploy` still target that Worker. Its existing configuration and registrations are unchanged by the app starter.

- Cloudflare DNS/Worker routes send `*.appgardn.com/*` and `appgardn.com/*` to the router.
- `ROUTES` KV stores routes, namespaces, OAuth state and sessions.
- Configure `GITHUB_CLIENT_SECRET` using Wrangler secrets and the matching GitHub OAuth app. Local secrets belong in ignored `.dev.vars`.
- The signed-in dashboard registers upstreams. The API requires a session; old unauthenticated curl examples are obsolete.
- `default` registration strips the app prefix; `basepath` preserves it. The dashboard currently creates `default` registrations, appropriate for the supplied static starter.
- HTML is passed through, not rewritten. Legacy asset fallback exists, but new apps must not rely on it.

The [original architecture write-up](docs/how-appgardn-works.md) is historical context. See the namespace contract for current development policy. This repository does not currently provide usage analytics.
