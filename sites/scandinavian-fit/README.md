# scandinavian.fit

A static guide to bodyweight training and home equipment built with Appgardn. The public site is [scandinavian.fit](https://scandinavian.fit/).

| File | Purpose |
| --- | --- |
| `site.json` | Pages, product catalogs, sources, pricing snapshots and domain settings |
| `nordic.mjs` | Site layout, navigation, page rendering and validation |
| `nordic.css` | Responsive styles and print layouts |
| `nordic.js` | Workout reader, printable cards and budget planner |
| `nordic.room.webp` | Original room illustration |

Appgardn supplies the shared catalog controls, journal PDF, HTML metadata, sitemap and Cloudflare build. All commands run from the repository root.

```sh
npm ci
npm run studio
```

Open the [draft](http://127.0.0.1:4317/draft/scandinavian-fit/) or [editor](http://127.0.0.1:4317/?site=scandinavian-fit). Studio edits this folder’s `site.json`. Keep the section URLs intact when editing. New articles appear in Guides.

```sh
npm run site -- build scandinavian-fit
npm run site -- check scandinavian-fit
```

The first command writes the static site to `dist/sites/scandinavian-fit/dist/`. The second checks the Worker configuration without uploading. Publishing is a separate, explicit action. A Git push runs CI and leaves the deployed version unchanged.

The catalog works without seller photos. Local preview images, credentials and raw research archives stay outside version control. Direct product links go to the seller. Review the [Studio guide](../../docs/studio.md) for domain, testing and publishing instructions.
