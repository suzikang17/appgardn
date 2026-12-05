# welcome

Garden URL: https://demo.appgardn.com/welcome/

From the repository root:

- `npm run dev -w @appgardn/demo-welcome` then open `/welcome/`.
- `npm run check` checks namespace conventions and types.
- `npm run build -w @appgardn/demo-welcome` produces `dist/`.
- `npm run deploy -w @appgardn/demo-welcome` builds and deploys static assets to Cloudflare. First use requires Wrangler authentication and a Cloudflare account.

Register the resulting HTTPS deployment origin in appgardn with namespace `demo`, app `welcome`, and mode `default` (prefix stripping). Use the signed-in dashboard; deployment does not register the route automatically. The upstream serves files at `/`; the browser requests them at `/welcome/` through the gateway. SPA deep links require the supplied fallback configuration. The raw upstream URL is not a standalone preview of the prefixed build.

For a standalone domain, build with `APPGARDN_BASE_PATH=/ npm run build -w @appgardn/demo-welcome`. For export outside this repository, copy the tiny namespace helper alongside the Vite config and update its import, or replace it with a validated base-path setting. No appgardn runtime dependency is required.

Use `appUrl('details')`, `appUrl('api/items')`, imported assets and namespaced storage keys. Configure a real backend before making API calls: this static starter does not provide one. Never put secrets in `VITE_*` variables.

When adding client routing, derive its basename from `import.meta.env.BASE_URL`. Do not hardcode the app slug. Run browser tests at the normal prefix, a different prefix and `/` before changing the hosting contract.
