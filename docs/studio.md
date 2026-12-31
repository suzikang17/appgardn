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

The source of truth is `sites/<slug>.json` or `sites/<slug>/site.json` for a site with its own folder. Use one definition per slug. Studio detects both layouts and saves to the original location. Keep a backup or commit your drafts privately. File edits made outside Studio require a refresh. Generated files in `dist/sites/<slug>/dist/` are disposable. Each rebuild replaces that output directory. The adjacent wrangler.json targets that site alone. A different static host needs extensionless routes serving matching .html files and a real 404 response.

Search, category filters and links run in the browser. The published site contains HTML, CSS, JavaScript, an SVG icon, sitemap and robots file. No Studio service, API key, database or paid content model is required to serve it. Search engines decide whether and when to index pages. To build an interactive React app, follow the app starter in the root README.

## Creating from an idea

From Niche Explorer, choose **Pages → New site ↗** on a single idea. The six idea-library pages never come along. Use a new URL slug if you already created that site.

- **Vinyl finder** builds locally from 30 stands, eight turntable presets and six guides. Edit product measurements and maker links under **Pages → Edit console catalog**. Capacities are approximate. Most published dimensions describe the exterior. Verify usable shelf space separately. The optional filter requires both topWidth and topDepth in inches. The editor accepts up to 500 stands.
- **Generate a decision guide with AI** sends the title and brief to the OpenAI Responses API when you click **Generate with OpenAI API**. This uses a separately billed API account. Set OPENAI_API_KEY in the server environment. APPGARDN_MODEL can override the default gpt-6.3-astra model. Review the six articles before publishing. It generates topical articles and filters. It does not research current inventory, invent custom software or deploy the draft.
- **Blank landing page** and **Current design, empty pages** start with zero entries. Duplicating content is a separate option outside the idea library.

The CLI supports `npm run site -- new "My record console" --generate vinyl` and `--generate guide` (billable). Open `/draft/<slug>/` in Studio to review a saved draft. Check the site title, preview, destinations and every page before publishing.

## Check a domain without publishing

Open **Launch → Custom domain → Find my Cloudflare domains**. Pick a zone and edit the public hostname to use the root or a subdomain. Appgardn reserves appgardn.com for garden addresses. Selecting a zone does not buy, transfer, register or attach a domain.

**Check domain** uses Wrangler to read active zones and existing Worker assignments. It also checks public A, AAAA and CNAME answers for new addresses. DNS-only checks cannot detect every private record or recently changed hostname. The check runs again during a real custom-domain publish. Existing Worker bindings on another domain require review. No hostname attaches until the publish confirmation. A local dry run only checks the build.

For a move from a standalone workers.dev site in the same account, select **Redirect the previous workers.dev URL**. This opts into a Worker on every request. The old hostname issues a 301 to the custom hostname with the same path and query string. Check HTTPS and old links after the move.

For a root domain, **Redirect www to this root domain** adds a second Worker custom domain. The publishing check verifies both names for existing bindings and DNS records. The Worker redirects www with a 301 and preserves paths and query strings. This option runs the Worker on every request. Leave it off if www already serves a different site.

## Bodyweight equipment site

See the [site folder](../sites/scandinavian-fit/) for the page renderer, stylesheet, interactive tools and illustration. A clean checkout runs in specs mode. The optional local gallery opens when the seller photos are present in `studio/`.

Open the [scandinavian.fit editor](http://127.0.0.1:4317/?site=scandinavian-fit). The project in `sites/scandinavian-fit/site.json` has its own copy of the Swedish ladder catalog. Its Pages panel offers separate editing for that catalog and for rings, parallettes and pull-up bars. Keep the section and movement slugs used by the navigation and practice cards. New articles appear in Guides. Editing or duplicating this project leaves the original finder unchanged.

The [draft](http://127.0.0.1:4317/draft/scandinavian-fit/) uses local files for seller photos. The public build excludes those images and their filenames while retaining the original room illustration, journal PDF and direct manufacturer links. Review image permissions before changing this behavior. The budget planner totals USD and EUR separately and flags unlisted prices. It does not certify compatible parts. The movement reader passes numeric sets and reps to the practice card. Both printable tools run in the browser without an account.

Run `npm run site -- check scandinavian-fit` to validate a draft. A successful check does not deploy it. Review the page count and both hosts in Studio before a new release.

## Experiments

Go to [Experiments](http://127.0.0.1:4317/experiments.html) to see local drafts, last recorded uploads and unpublished changes. Launch history lives in .appgardn/launches on this Mac and is excluded from Git. A recorded upload is not a live uptime check. To track search performance manually, import the Dates.csv file from an English Search Console performance export for the last published URL. The dashboard stores totals locally in this browser. There is no automatic Google connection or submission.

Verify the published property in [Search Console](https://search.google.com/search-console/) and submit its sitemap.xml. Check the indexing report before drawing conclusions about demand. Use a consistent date range and export the Performance report. Import Pages.csv alongside Dates.csv to compare clicks, impressions and click-through rate by page. Appgardn groups variants by path, strips URL parameters and ignores other sites. Reports are replaced independently and may reflect different filters. Retain the original exports separately for historical comparisons. Sales, affiliate earnings and outbound clicks are separate from Google search traffic.

## Test demand for any site

In **Experiments → Test demand**, save a hypothesis and traffic targets. Add a keyword list manually or import saved DataForSEO volume and suggestion JSON together. Importing never calls a paid API. Keep the original files for reuse. Exact duplicates merge and related terms can overlap.

**Start local session** opens the saved draft. Observe a participant, then save anonymous notes or discard the session. Each step counts once across pages. A normal draft preview never logs a session. Guides count searches, filters, card opens and CTA clicks as engagement. A CTA click is also a conversion. A blank landing page needs a link to convert. The finder counts fit checks and subsequent candidate listing clicks. A five-person pilot uses provisional targets of three engagements and two conversions.

**Record traffic** takes cumulative totals for one source and time window. The newest snapshot alone drives the recommendation. Earlier reports and decisions stay available. Rates use visits as the denominator. The suggested 100 visits, 25% engagement and 10% conversion are adjustable assumptions. Use the decision log to record the next step and evidence. Export results before moving machines. The revision history lives in `.appgardn/demand/<slug>.jsonl` outside published assets.

Generated pages dispatch `appgardn:demand` events on the document with `detail.step` equal to `visit`, `engaged`, `empty` or `converted`. Visit fires per page load. To collect public analytics, attach a listener before the deferred signals script, deduplicate by visit across pages and filter internal traffic. No external collector is installed.

## Testing demand for the finder

Start with shoppers who have a turntable and an actual space to furnish. Ask them to choose a stand without walking them through the controls. Record whether they check dimensions, find a candidate and open a product listing. Track a missing model or an empty result separately.

The finder dispatches local document events named `appgardn:finder`. Read `event.detail.step` for `match` or `no_match` after a model selection or a committed filter change with valid deck width and depth. The main listing link emits `matched_click` with those dimensions set or `browse_click` otherwise. Spec links do not count. A saved local session records step flags and notes only. To measure actual traffic, connect an analytics listener before launch. Count each step once per visit, exclude internal tests, and separate traffic sources. A product click indicates interest only. Sales require separate retailer conversion data.

## Reusing paid research

Run `node scripts/research/market.mjs --input seeds.json --dir .appgardn/exports/vinyl` with a JSON array containing one object with location_code, language_code and keywords. The default checks volume and difficulty. Use `--stage discovery` for suggestions on the second seed or `--stage serp --serp "record player stand"` for a named seed. Omit `--run` to check the cache without purchasing. Only add it for approved spending. Credentials come from DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD or the configured 1Password entry.

Keep the private exports and .appgardn/research/dataforseo backed up outside published files. Equivalent requests reuse the cache, including reordered keyword lists. Changed batches can incur new charges. New purchases save the request and complete response body before parsing. Check billing before resolving an interrupted request. To restore an exported result, put the matching JSON file in the export directory and rerun the matching command without --run. For public product leads, run `python3 scripts/research/collect.py research/vinyl/sources.json .appgardn/leads`. Check dimensions manually before editing the catalog.

### Reading search demand

In **Test demand**, expand a keyword to see included phrases, historical estimates, the source of the intent label and any saved organic competitors. Use **Research coverage** to include unreported phrases or limit rows to queries checked in Google. Opportunity cards recommend experiments. They are editorial suggestions or prompts based on intent, with no forecast of sales or ranking.

Import the saved Google Ads volume and Labs suggestions JSON together with optional difficulty and organic result JSON for one market. Select all relevant files in the same import. Saving replaces the active set and keeps the previous revision locally. Exact phrases merge, with reported direct volume preferred. A DataForSEO core keyword joins variants. Equal volume alone never joins two rows. Seed-only phrases lack synonym data and can still overlap other estimates. Conflicting values appear as mixed. Ad competition, organic difficulty and the first ten organic results describe different things. A missing estimate is unknown. Export results includes the grouped view and its underlying phrases. Retain the separate provider archive for the original responses.


## Research a niche

Open **Experiments → Research niche** on any saved draft. Research, evidence links and partner notes stay local. Use a separate site for each topic. Live DataForSEO queries currently cover US English and desktop Google. Domain link counts are worldwide. Use a separate draft for imported data from another market.

1. Under **Get data**, start with a product category, one buyer constraint and the question a buyer still has after looking at the best existing pages. The variation generator is free. Try model compatibility, size limits or a time-consuming comparison. Edit the suggested phrases.
2. Use **Preview cost and cache** before each batch. Preview never authenticates or buys results. Running requires the matching preview, and the price shown is an estimate based on observed rates. The local server uses DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD or your 1Password CLI. Studio cannot borrow a chat connector login. A cached lookup works offline. New results merge into the site's saved research. Reused reports retain their original dates and may become stale. Raw responses are stored under .appgardn/research/dataforseo. Keep this directory when moving the app to preserve duplicate checks.
3. Inspect up to ten searches at a time. In **Find gaps**, look for discussions, repeated constraints and current tools. Open the result titles and review the real pages before concluding anything is underserved. The discussion filter uses titles and hostnames. The small link profile filter flags a measured domain with at most 100 referring domains in the top ten. It is an adjustable research assumption in the code, not a ranking prediction.
4. Under **Competitors**, select specialist sites and preview a bulk lookup. Check which queries and positions each one appears in. Whole-domain organic traffic estimates are not page traffic or actual visitor counts. Total backlinks can include repeated links from the same domain.
5. Save a source and a testable improvement. Use **Affiliate options** to record official terms and explore scenarios with your own assumptions. Programs require independent verification, eligibility and approval. The calculator does not submit applications, add links or calculate actual revenue.

The dashboard only adds a saved keyword or domain once per list. Matching cached batch rows can be reused for a subset. A failed or ambiguous paid task locks that exact request. Check its response files and provider billing before retrying. Separate suggestion requests can overlap. Keep original provider exports when importing files manually.

### Local niche ideas

Open Experiments → Niche ideas to browse the private collection in `.appgardn/ideas/board.json`. Studio reads the local file without making paid requests. Each entry includes its origin, a brief, a proposed test and keyword estimates. Shortlist order reflects editorial judgment. A missing volume is unknown.

Open in Studio opens an existing site by slug or prefills a new draft. Confirm Create site with the original name, slug and blank template to copy its terms and test into the private demand plan. The public draft starts with only a name and description. Building an interactive tool is a separate step. The library, private plans and research cache stay out of generated sites. Keep backups containing this data private.

## Find and test the next experiment

Start Studio with `npm run studio`. Open **Experiments → Find experiments**. The local discovery screen uses saved US English data only. It does not publish, spend credits or contact a merchant.

1. **Find a decision.** Search the archive by topic. Filter for growth, specific needs, discussion results or a tool that already ranks. Try a different type of site if a directory, calendar, calculator or checklist would answer the question better. For an unfamiliar topic, enter a phrase and use **Add variations**. Edit the suggestions to reflect the actual task.
2. **Check the shortlist.** Keep a head term, an alternative name, purchase or action queries, two constraints and a few informational controls. Volume is an estimate per query. Synonyms overlap. Read the ranking pages and recurring questions. Identify what users still have to work out themselves. A low difficulty estimate, few links or a missing word in a title is weak evidence by itself.
3. **Write the experiment.** Record the missing decision and one observable action. Save to an existing draft or create a new local draft. A new draft starts empty so private research stays off the website. The shortlist and available results go to **Niche research**. Use **Review missing volumes** and **Review next rankings** to prepare a batch. Check the price and uncached targets in **Get data** before running anything. Reopen discovery for the refreshed evidence. Review domain profiles separately from the pages that actually rank.
4. **Test data quality.** For a data-backed tool, choose three public sources with different failure modes. Under **Prepare a three-page Apify pilot**, paste their HTTPS URLs and download the JSON. A download makes no API call. For a non-catalog idea, use three representative records or tasks and check their accuracy by hand. Record sources, update frequency and what a missing value means. Leave uncertain claims unresolved.
5. **Test usefulness.** Build a minimal decision and one action. Start with five observed sessions in **Test demand**. Ask participants to solve their own problem without help. Record missing answers and where they leave. Decide whether to iterate, pause or expand. Traffic thresholds in the demand plan are editable assumptions. A click is evidence of interest. Verify sales and partner eligibility separately.

### Reproduce the ladder study

Run these from the Appgardn root. The discovery commands and pilot preview can work offline with saved data.

```sh
npm run research:discover
npm run research:discover -- experiments/swedish-ladder-finder.json --save
npm run research:pilot -- experiments/swedish-ladder-finder.pilot.json
npm run site -- check swedish-ladder-finder
```

The first command lists candidates across the saved archive. The second builds a versioned private report in `.appgardn/opportunities/<slug>/`, checks the pilot text against the expected details and loads the research plan. Omit `--save` to skip writing the plan. Copy the experiment JSON for another saved site. Use its slug, terms, gap and hypothesis. Sources, checks and partners are optional. Each check is a short literal value expected in that page's extracted text. Review each match in context to distinguish the listed product from related products and other options.

To run an authorized new pilot, provide `APIFY_TOKEN` in the environment or ignored local `.env` file. Use `npm run research:pilot -- path/to/input.json --run` only after reviewing the three target URLs. This can incur Apify charges. The runner fixes the actor to apify/website-content-crawler with depth zero, three pages, three results, one concurrent request, no retries, robots checking and a 180-second timeout. These are scope limits. They do not cap the dollar cost. The input only supplies URLs. See the [crawler documentation](https://apify.com/apify/website-content-crawler/input-schema).

Run inputs, the submission receipt, final run, complete dataset and transformed HTML stay in `.appgardn/research/apify/<key>/`. Reordered inputs reuse the same key. Repeating the command after a download failure retrieves the same run. An ambiguous submission blocks further spending. Verify the run in Apify Console and recover the matching response before continuing. Never remove a lock just to retry. Do not publish the private archive, which includes account and dataset metadata. A saved snapshot may be out of date.

### Swedish Ladder Finder

Edit **Pages → Edit ladder catalog** in Studio or edit `sites/swedish-ladder-finder.json`. Dimensions use inches and prices use USD. The width check considers the largest documented span across the frame, base and attached bar. The finder accepts inches or centimeters and uses each input’s original unit for model-specific minimums. A display change preserves the decision. A component depth can rule a model out but cannot establish that the full setup fits. The height check uses an installation minimum when available. Unknown dimensions, series estimates and starting prices require verification. The shorter variant is used for the VitaBarre screen. Confirm every model against its current manual. The four guides are edited separately from the listings. Open Installation & sources for hardware, linked manuals and a seller question based on the measurements. No message is sent.

The local demand test counts a ceiling and width check as engagement. A candidate listing click after the check counts as a conversion even when details still need verification. The unchanged 8-foot example, excluded listings, price-only filters and source links do not count. No external analytics are installed by this change.


### Follow-up data collection

Three pages remain the default. For a separate reviewed list of 1 to 11 new URLs, set an exact count. The count sets both page and result limits. Timeout is 60 seconds per page with a three-minute minimum. The same cache protects the pilot and follow-up. Overlapping URLs block a new submission, and an exact match returns the archive.

```sh
npm run research:pilot -- experiments/swedish-ladder-finder.remaining.json --count=11
npm run site -- check swedish-ladder-finder
```

The preview is offline. Only add `--run` for an authorized purchase or to recover an existing submission. The follow-up and original pilot are already saved on this machine. Confirm a useful body for each response, match variants by the page heading and read the specification block before related items. Record missing ceiling values as null. Check drawings and manuals separately from the shopping description. Include the exact links under each item's `sources`. Keep conflicting claims visible and avoid inferring a wall type or working clearance.

### Research shortlists and the ladder gallery

Open /discover.html?study=bodyweight, /discover.html?study=design-gym or /discover.html?study=minimalist-home-gym in local Studio. The dropdown reads research/shortlists.json. The shortlist filter starts with the saved terms, flags provider grouping and reuses cached searches. Opening a study has no cost and creates no site. Creating a draft is a separate action.

Ladder catalogs can set coverModel, materials, a local ladder.<id>.webp photo, optionalWidth for an accessory and feedback with sample, listed and summary. Read the exact listing, check variant boundaries and exclude related reviews, repeats and merchant replies. Feedback never changes fit or ranking. Keep usage rights and photo source records with the research. The gallery opens first. Select Specs for measurements or expand the room check to apply the filters. A component depth only rules out smaller spaces. The downloadable practice journal uses a local PDF. Both photos and journal are excluded from other sites.
