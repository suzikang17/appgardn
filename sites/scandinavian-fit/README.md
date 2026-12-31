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

## Everyday movement

The site builder adds three spaces and one detail page per catalog model at build time. Existing page addresses remain unchanged. Edit room selections in `collection.mjs` and the original room, guides and equipment data in `site.json`. Product paths follow model names, so review inbound links before renaming a model. The new office, studio and bedroom assets are AI concept illustrations. The linked pieces are suggestions, not exact depictions.

For a product photo cleared for publication, place an approved WebP in this folder with the generated product path in its name, for example `nordic.item-benchk-700.webp`. Without a file, the gallery uses a schematic drawing. Private Studio photos stay preview-only.

The production scandinavian.fit Worker uses the CATALOG Workers Analytics Engine binding. After deployment, the first valid click creates the dataset. Staging and local previews emit the scandinavian:catalog event only. The aggregate counter stores product, seller hostname and page. Room dimensions travel in a temporary fragment and are stripped when the finder reads them. No user or session IDs are recorded. Counts can include repeat clicks and automated traffic and exclude blocked requests. They cannot establish purchases or unique visitors.

Example for the Cloudflare Analytics Engine SQL API

```sql
SELECT blob2 AS seller, blob1 AS product, blob3 AS page, SUM(_sample_interval) AS clicks
FROM scandinavian_fit_clicks
WHERE timestamp > NOW() - INTERVAL '30' DAY
GROUP BY seller, product, page
ORDER BY clicks DESC
```

## Photo permissions

See the [photo register](photos.md) for candidate sources, affiliate programs and a permission request. For a private Studio review, use a file such as `studio/nordic.review-item-benchk-700.webp`. These files are ignored by Git and excluded from production. Only add the corresponding publication asset under `sites/scandinavian-fit/` after recording commercial clearance. Replace expired assets or remove them to restore the drawing.

## Checking demand

After deploying the domain Worker, the TRAFFIC binding receives a view once when a document is visible. It also counts at most one of each action per document. A room check needs a ceiling and width and excludes the unchanged example. A budget action needs a product selection. A journal download counts a link activation. Staff visits, repeat views and bots can affect results. The source describes the immediate referring page, with common search hosts grouped as search and missing referrers grouped as unknown. Only the coarse category is sent. No identifiers connect events across pages. The private review emits local events only.

Use this query in the Cloudflare Analytics Engine SQL API for an initial 28-day read. The table appears after the first accepted event.

```sql
SELECT blob1 AS page, blob2 AS action, blob3 AS channel, SUM(_sample_interval) AS events
FROM scandinavian_fit_traffic
WHERE timestamp > NOW() - INTERVAL '28' DAY
GROUP BY page, action, channel
ORDER BY events DESC
```

Compare page views and actions with seller clicks over the same window. Use Search Console impressions and clicks to check discovery by query and page. Search Console and the counters measure different events. Check indexing first. Repeated attention to an equipment category and clicks through to more than one seller are reasons to request quotes or test a small collection. They do not establish purchase intent or revenue.
