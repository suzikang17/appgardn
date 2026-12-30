# Developing in appgardn

## Product contract

The garden is `https://<namespace>.appgardn.com`; apps live at `/<app>/`. Preserve this URL structure. Apps must also support a rebuild at `/` without source edits. Read `docs/namespaces.md` and the target app README before work.

## Create an experiment

Use `npm run new:app -- <namespace> <app>`, then `npm install`. React + TypeScript + Vite is the supported starter. New frameworks need a native base-path configuration and passing namespace integration tests before becoming supported starters. Do not put experiments into the routing Worker's source or change other apps casually.

## Required implementation conventions

- `appgardn.json` is the source of namespace/app identity. Derive Vite base from it.
- Use `appUrl('relative/path')` for internal links, fetches, redirects and public assets; prefer importing bundled assets. Never hardcode `/api`, `/assets`, the app slug or a production origin for internal operations.
- Configure router basename, service-worker scope, cookie paths and login callbacks explicitly if introduced. Do not add a service worker by default.
- Apps on a garden share an origin. Prefix storage keys; paths are not authentication or security boundaries. Keep platform cookies and privileged APIs out of app code.
- Use server-side endpoints for secrets. The static starter has no backend. Never solve a missing backend by putting private credentials into browser code.
- The supplied static starter uses gateway mode `default` (strip prefix). Do not switch to `basepath` unless the upstream actually serves the full prefix. Never depend on Referer/cookie-based asset guessing.
- Before adding a dependency or shared package, identify the concrete requirement. Keep application logic local; share only demonstrated reuse.

## Verification and review

Run `npm run check`, `npm test`, `npm run build --workspaces`, and `npm run test:browser`. Browser checks must cover assets, navigation, direct deep-link refresh and the primary interaction under the configured prefix, another app name and `/`. Extend smoke tests with the actual app's important flow, API requests and auth callbacks when those exist. Static scanning is a guardrail, not proof: computed URLs can escape it.

Do not bypass checks or weaken tests to make a change pass. Explain any unavoidable exception and add a behavioral test for it. Report commands/results and update docs when behavior changes. Never claim deployment, registration or production verification unless actually performed.

Each app owns `smoke.mjs`. Replace its sample counter interaction with the real user flow as the app evolves, while preserving prefix-relative navigation and deep-link refresh coverage. The shared harness runs it under all three URL configurations.

## Static sites

For an SEO landing page or searchable guide, use `npm run site -- new "Name" --description "Useful description"`. Edit `sites/<slug>.json` and run `npm run site -- check <slug>`. The site generator builds HTML directly and is separate from the React app starter. Keep sites portable across the garden prefix and standalone origins. Only upload to a public destination when requested. See docs/studio.md.
