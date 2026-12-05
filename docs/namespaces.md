# Namespace contract

`https://<namespace>.appgardn.com/<app>/` is the public app address. Each app has an `appgardn.json` manifest. A build-time base path keeps app code portable. The initial supported template is React + Vite; the template is copied, not a shared runtime shell.

## Two distinct upstream modes

- `default`: the gateway removes `/<app>` before forwarding. Use this for the static Vite starter, whose host serves the generated dist directory at root. Browser-visible asset URLs still include `/<app>/`.
- `basepath`: the gateway preserves the prefix. Use only for an upstream configured to serve that prefix itself, such as a deliberately configured framework server.

Keep existing registrations unchanged. Do not silently change their mode. The existing gateway's Referer and Next.js fallbacks are legacy compatibility behavior; new apps must work without those guesses. Current gateway code does not rewrite HTML despite older documentation.

## Enforcement

Root AGENTS.md guides coding agents. `npm run check:namespaces` validates manifests, starter base configuration and common origin-root URL mistakes. CI runs checks, build, unit tests and browser smoke tests. The browser harness uses the actual gateway handler with an in-memory route store and local static upstreams; it is not a live Cloudflare test. It rejects app requests outside their assigned prefix. Tests exercise configured names, renamed builds and standalone `/` builds.

The scanner cannot prove arbitrary computed JavaScript URLs correct. Agents must extend behavioral tests for APIs, auth, routing, service workers and persistence added to an app. The starter is static: backend provisioning, credentials and registration remain explicit operations. CI checks become a merge requirement only when repository branch protection is configured.

## Portability and boundaries

Build with `APPGARDN_BASE_PATH=/` for standalone hosting. Only `/` is accepted as an override; garden builds derive their path from the manifest. Different garden app names are represented by changing the manifest and rebuilding, not scattered replacements in source.

All apps within a namespace share origin storage and browser privileges. Namespace storage keys, but do not host mutually untrusted apps together. Existing platform authentication has broader cookie/CORS concerns and is not redesigned by this starter change.

## Publishing

The starter includes a Cloudflare static asset deployment config and SPA fallback. Run its deploy command after checks, authenticate Wrangler once, then register the returned upstream origin in the signed-in appgardn dashboard using `default` mode. No production changes occur from generation or tests. Future automation can combine deployment and authenticated registration without exposing a browser session token in source or shell history.

Each app owns `smoke.mjs`. Replace its sample counter interaction with the real user flow as the app evolves, while preserving prefix-relative navigation and deep-link refresh coverage. The shared harness runs it under all three URL configurations.
