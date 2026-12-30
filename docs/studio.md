# Going from an idea to a site

Launch **Open Studio.command** on macOS, or run `npm ci` once and `npm run studio` from this folder with Node 22.12 or later. Open http://127.0.0.1:4317/. Studio runs locally. Keep the terminal open while editing.

1. Choose **New site**, type a name and a sentence about the audience, and create the draft. You can also open **Niche Explorer → Pages** and use **New site ↗** next to an idea. This copies its title and summary and gives it its own address.
2. Choose a palette and illustration. For a landing page, add a link under **Call to action**. For a guide, add pages. Each entry gets a category, URL, search description, optional text and an optional external link. Use blank lines between paragraphs and put section headings in their own paragraph starting with `## `.
3. Select **Save** to keep your changes on disk. Switch between sites with the menu at the top. Preview links are local, temporary and marked noindex. A preview uses the current draft and updates when you edit it.
4. In **Launch**, choose a destination. **Build static files** exports the site. **Run deployment check** runs a Wrangler dry run. Both save the draft locally.
5. When ready, use **Publish** and review the Worker and public address. Confirming uploads your site, replacing any existing deployment with that Worker name in the selected account. Verify the public page, one deep link and the sitemap before sharing.

## Choose an address

- **Cloudflare** is the fastest route. The default is `https://ag-sk-<slug>.appgardn.workers.dev/`. The Workers subdomain identifies the Cloudflare account. Run `npx wrangler login` once if needed. Check the match with `npm run site -- account appgardn`. Studio uses Wrangler's login on the server to verify the subdomain before uploading. An optional CLOUDFLARE_ACCOUNT_ID further limits the selection.
- **Custom domain** attaches the hostname to the Worker and configures DNS. Use an available hostname in your own active Cloudflare zone. Review [Cloudflare's domain requirements](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) first. Existing DNS or Worker assignments can conflict. By default the workers.dev endpoint is disabled. Select the redirect option before publishing if you want to carry forward links from that Worker.
- **Appgardn** builds for `https://sk.appgardn.com/<slug>/`. Use a namespace you control. After publishing, sign in at [Appgardn](https://appgardn.com), register the returned upstream origin under that namespace and slug in default mode, then open the garden URL. The upstream alone serves a prefixed build. Only place trusted apps on a shared origin. The host owns /robots.txt, so submit the prefixed sitemap directly.

Switching destinations rebuilds links and metadata. The optional redirect only covers the same Worker's previous workers.dev address. Other domains and garden paths need a separate migration. A new namespace changes the Worker name.

## Work from the terminal

```sh
npm run site -- new "Vinyl furniture" --description "Measure a cabinet for your turntable and records."
npm run site -- list
npm run site -- build vinyl-furniture
npm run site -- check vinyl-furniture
# Upload only when ready
npm run site -- publish vinyl-furniture
```

For a single command, append `--publish` to the new command. Use `--domain guide.example.com` or `--garden sk` to choose another destination. For non-Latin names supply a lowercase ASCII `--slug`. Running `npm run deploy` at the repository root deploys the original gateway. Use the site commands above for individual sites.

## Add several pages at once

Choose **Pages → Import pages from JSON**. The import appends to the draft after validating the whole batch. Save when ready. Supply original, reviewed material. The sample ideas are editorial prompts and contain no measured search volume or revenue data.

```json
[
  {
    "title": "Checking lid clearance",
    "category": "Turntables",
    "summary": "Measure the space a hinged lid needs behind a cabinet.",
    "body": "Open the lid fully and measure how far it extends past the back edge.\n\n## Before ordering\nCompare that distance with the space behind your cabinet."
  }
]
```

An optional `slug` overrides the URL generated from the title. An optional `link` adds a resource button. Existing slugs should stay stable after publication. The editor accepts up to 500 entries, with a 4 MB request limit.

## Files and portability

The source of truth is `sites/<slug>.json`. Keep a backup or commit your drafts privately. File edits made outside Studio require a refresh. Generated files in `dist/sites/<slug>/dist/` are disposable. Each rebuild replaces that output directory. The adjacent wrangler.json targets that site alone. A different static host needs extensionless routes serving matching .html files and a real 404 response.

Search, category filters and links run in the browser. The published site contains HTML, CSS, JavaScript, an SVG icon, sitemap and robots file. No Studio service, API key, database or paid content model is required to serve it. Search engines decide whether and when to index pages. To build an interactive React app, follow the app starter in the root README.

## Creating from an idea

From Niche Explorer, choose **Pages → New site ↗** on a single idea. The six idea-library pages never come along. Use a new URL slug if you already created that site.

- **Vinyl finder** builds locally from a curated catalog and three guides. Edit product measurements and maker links under **Pages → Edit console catalog**. Capacities are approximate. Most published dimensions describe the exterior. Verify usable shelf space separately.
- **Generate a decision guide with AI** sends the title and brief to the OpenAI Responses API when you click **Generate with OpenAI API**. This uses a separately billed API account. Set OPENAI_API_KEY in the server environment. APPGARDN_MODEL can override the default gpt-6.3-astra model. Review the six articles before publishing. It generates topical articles and filters. It does not research current inventory, invent custom software or deploy the draft.
- **Blank landing page** and **Current design, empty pages** start with zero entries. Duplicating content is a separate option outside the idea library.

The CLI supports `npm run site -- new "My record console" --generate vinyl` and `--generate guide` (billable). Open `/draft/<slug>/` in Studio to review a saved draft. Check the site title, preview, destinations and every page before publishing.

## Check a domain without publishing

Open **Launch → Custom domain → Find my Cloudflare domains**. Pick a zone and edit the public hostname to use the root or a subdomain. Appgardn reserves appgardn.com for garden addresses. Selecting a zone does not buy, transfer, register or attach a domain.

**Check domain** uses Wrangler to read active zones and existing Worker assignments. It also checks public A, AAAA and CNAME answers for new addresses. DNS-only checks cannot detect every private record or recently changed hostname. The check runs again during a real custom-domain publish. Existing Worker bindings on another domain require review. No hostname attaches until the publish confirmation. A local dry run only checks the build.

For a move from a standalone workers.dev site in the same account, select **Redirect the previous workers.dev URL**. This opts into a Worker on every request. The old hostname issues a 301 to the custom hostname with the same path and query string. Check HTTPS and old links after the move.

## Experiments

Go to [Experiments](http://127.0.0.1:4317/experiments.html) to see local drafts, last recorded uploads and unpublished changes. Launch history lives in .appgardn/launches on this Mac and is excluded from Git. A recorded upload is not a live uptime check. To track search performance manually, import the Dates.csv file from an English Search Console performance export for the last published URL. The dashboard stores totals locally in this browser. There is no automatic Google connection or submission.
