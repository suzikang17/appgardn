import { blank, slugify, palettes, motifs, address, validate } from './model.mjs';
import { esc } from './render.mjs';
const $ = (s) => document.querySelector(s);
const form = $('#form'),
  dialog = $('dialog'),
  frame = $('#preview');
let sites,
  site,
  tab = 'site',
  timer,
  notice,
  previewId,
  version = 0,
  action,
  pending = false;
const current = () => sites.find((s) => s.slug === site.slug);
const dirty = () => JSON.stringify(site) !== JSON.stringify(current());
const input = (label, key, value, placeholder = '', type = 'text') =>
  `<label>${label}<input name="${key}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}"></label>`;
const area = (label, key, value, rows) =>
  `<label>${label}<textarea rows="${rows}" name="${key}">${esc(value)}</textarea></label>`;
const select = (label, key, value, choices) =>
  `<label>${label}<select name="${key}">${Object.entries(choices)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === value ? 'selected' : ''}>${esc(v)}</option>`)
    .join('')}</select></label>`;
function toast(message, warn = false) {
  const box = $('.toast');
  box.hidden = false;
  box.classList.toggle('warn', warn);
  box.textContent = message;
  clearTimeout(notice);
  notice = setTimeout(() => (box.hidden = true), warn ? 6500 : 3500);
}
async function post(route, payload) {
  const r = await fetch('/api/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error);
  return data;
}
function projectList() {
  $('#projects').innerHTML = sites
    .map((s) => `<option value="${esc(s.slug)}">${esc(s.name)}</option>`)
    .join('');
  $('#projects').value = site.slug;
}
function update(page = '') {
  $('#saved').textContent = dirty() ? 'Unsaved changes' : 'Saved locally';
  $('#address').textContent = address(site).url.slice(8);
  if ($('#url')) $('#url').textContent = address(site).url;
  const rev = ++version;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try {
      validate(site);
      const data = await post('preview', { site, id: previewId });
      if (rev !== version) return;
      previewId = data.id;
      frame.src = $('#open').href = data.url + page;
      $('#home').title = 'Return to preview homepage';
    } catch (e) {
      if (rev === version) {
        $('#address').textContent = e.message;
        $('#home').title = e.message;
      }
    }
  }, 180);
}
async function save() {
  validate(site);
  if (!dirty()) return;
  const snapshot = structuredClone(site);
  await post('save', { site: snapshot, previous: current() });
  sites = sites.map((s) => (s.slug === snapshot.slug ? snapshot : s));
  projectList();
  $('#saved').textContent = dirty() ? 'Unsaved changes' : 'Saved locally';
}
function switchTo(s) {
  localStorage.lastSite = s.slug;
  site = structuredClone(s);
  previewId = undefined;
  tab = 'site';
  projectList();
  draw();
  update();
}
function modal(title, fields, submit, handler) {
  $('#title').textContent = title;
  $('#fields').innerHTML = fields;
  $('#submit').textContent = submit;
  $('.error').textContent = '';
  action = handler;
  dialog.showModal();
}
$('#close').onclick = () => dialog.close();
$('#modal').onsubmit = async (e) => {
  e.preventDefault();
  $('#submit').disabled = true;
  try {
    await action(Object.fromEntries(new FormData(e.target)));
    dialog.close();
  } catch (err) {
    $('.error').textContent = err.message;
  } finally {
    $('#submit').disabled = false;
  }
};
function slugFromTitle(selector, key, manual) {
  const holder = $(selector),
    slug = holder.querySelector('[name=slug]');
  slug.oninput = () => (manual = Boolean(slug.value));
  holder.querySelector('[name=' + key + ']').oninput = (e) => {
    if (!manual) slug.value = slugify(e.target.value);
  };
}
function create(seed, boardDate) {
  const first = boardDate
    ? 'blank'
    : seed?.slug === 'vinyl-console-finder'
      ? 'vinyl'
      : seed
        ? 'guide'
        : 'blank';
  modal(
    seed ? 'Start a site from this idea' : 'New site',
    input('Site name', 'name', seed?.title ?? '', 'e.g. The Listening Room') +
      input('URL slug', 'slug', seed?.slug ?? '', 'the-listening-room') +
      area('What will visitors find here?', 'description', seed?.summary ?? '', 3) +
      select('Start with', 'template', first, {
        guide: 'Generate a decision guide with AI',
        vinyl: 'Vinyl finder · 30 stands + setup guides',
        blank: 'Blank landing page',
        style: 'Current design, empty pages',
        ...(!seed && site.slug !== 'niche-explorer' ? { copy: 'Duplicate all pages and tools' } : {}),
      }) +
      '<p class="hint" id="generator-info"></p>',
    'Create site',
    async (data) => {
      const next = blank(data.name.trim(), data.description.trim());
      next.slug = data.slug.trim();
      next.account = site.account;
      next.namespace = site.namespace;
      if (seed) {
        const style = {
          Audio: ['Records', 'Clay'],
          Plants: ['Leaves', 'Fern'],
          Travel: ['Landscape', 'Pool'],
        }[seed.category];
        if (Array.isArray(style)) [next.motif, next.palette] = style;
      }
      if (['copy', 'style'].includes(data.template))
        Object.assign(next, { palette: site.palette, motif: site.motif, heading: site.heading });
      if (data.template === 'copy')
        Object.assign(next, {
          pages: structuredClone(site.pages),
          finder: structuredClone(site.finder),
          ladder: structuredClone(site.ladder),
          nordic: structuredClone(site.nordic),
          question: site.question,
        });
      if (sites.some((s) => s.slug === next.slug))
        throw Error('That site already exists. Choose a different URL slug.');
      validate(next);
      if (current() && dirty()) await save();
      if (['vinyl', 'guide'].includes(data.template)) {
        const label = $('#submit').textContent;
        $('#submit').textContent = 'Creating draft…';
        $('#close').disabled = true;
        dialog.oncancel = (e) => e.preventDefault();
        try {
          const result = await post('generate', {
            site: next,
            kind: data.template,
            confirm: data.template === 'guide' ? 'generate-guide' : undefined,
          });
          Object.assign(next, result.site);
        } finally {
          $('#submit').textContent = label;
          $('#close').disabled = false;
          if (sites.length) dialog.oncancel = null;
        }
      } else await post('save', { site: next });
      sites.push(next);
      $('#close').hidden = false;
      dialog.oncancel = null;
      switchTo(next);
      if (boardDate && next.slug === seed.slug && next.name === seed.title && data.template === 'blank') {
        try {
          const plan = await post('demand', {
            slug: next.slug,
            rev: 0,
            action: 'keywords',
            data: { keywords: seed.keywords, source: 'DataForSEO · US English · ' + boardDate },
          });
          await post('demand', {
            slug: next.slug,
            rev: plan.rev,
            action: 'plan',
            data: {
              hypothesis: seed.test,
              sample: plan.sample,
              engage: plan.engage,
              convert: plan.convert,
            },
          });
        } catch (e) {
          toast('Draft saved. Check the demand plan. ' + e.message, true);
          return;
        }
      }
      toast('Created ' + next.name);
    },
  );
  const choice = $('#fields select[name=template]');
  function explain() {
    $('#generator-info').textContent = {
      guide:
        'Sends only your site name and brief to the OpenAI API. Usage charges apply. Creates six draft articles with topic filters. Review before publishing. Custom apps and live product research require separate work.',
      vinyl:
        'Includes a measurement tool, 30 stands, eight turntable presets and six guides. Runs locally without AI.',
      blank: 'Start with a title and description only.',
      style: 'Reuse the design. Write your own content.',
      copy: 'Copies all existing pages and tools, even when you change the name.',
    }[choice.value];
    $('#submit').textContent = choice.value === 'guide' ? 'Generate with OpenAI API' : 'Create site';
  }
  choice.onchange = explain;
  explain();
  slugFromTitle('#fields', 'name', false);
  if (!seed) {
    let selected = false;
    choice.onchange = () => {
      selected = true;
      explain();
    };
    $('#fields [name=name]').addEventListener('input', (e) => {
      if (selected) return;
      choice.value = /vinyl console finder/i.test(e.target.value) ? 'vinyl' : 'blank';
      explain();
    });
  }
}
function importPages() {
  modal(
    'Import pages',
    '<p>Paste a JSON array to add multiple entries. Existing pages stay in place. Each title needs a unique URL slug.</p>' +
      area('Pages as JSON', 'entries', '', 8) +
      '<details><summary>Show example</summary><pre id="example"></pre></details>',
    'Add to draft',
    ({ entries }) => {
      let rows;
      try {
        rows = JSON.parse(entries);
      } catch {
        throw Error('Paste valid JSON without Markdown code fences.');
      }
      if (!Array.isArray(rows) || !rows.length) throw Error('Provide an array of one or more pages.');
      const pages = rows.map(({ title, summary, category, body = '', link = '', slug }) => ({
        title,
        summary,
        category,
        body,
        link,
        slug: slug ?? slugify(title ?? ''),
      }));
      const next = { ...site, pages: [...site.pages, ...pages] };
      validate(next);
      site = next;
      draw();
      update();
      toast('Added ' + pages.length + ' pages to the draft.');
    },
  );
  $('#example').textContent = JSON.stringify(
    [
      {
        title: 'Small listening rooms',
        category: 'Audio',
        summary: 'A guide to fitting speakers into a small room.',
        body: 'Start with the dimensions of your space.',
      },
    ],
    null,
    2,
  );
}
function edit(i) {
  const p = site.pages[i] ?? { title: '', slug: '', category: '', summary: '', body: '', link: '' };
  modal(
    i < 0 ? 'Add page' : 'Edit page',
    input('Page title', 'title', p.title) +
      input('URL slug', 'slug', p.slug) +
      input('Category', 'category', p.category, 'e.g. Audio') +
      area('Short description', 'summary', p.summary, 3) +
      area('Page text', 'body', p.body, 7) +
      '<p class="hint">Separate paragraphs with a blank line. Start a paragraph with ## for a heading.</p>' +
      input('Resource link (optional)', 'link', p.link, 'https://', 'url') +
      (i >= 0 ? '<button type="button" id="remove" class="danger quiet">Remove page</button>' : ''),
    i < 0 ? 'Add page' : 'Apply changes',
    (data) => {
      const next = structuredClone(site);
      if (i < 0) next.pages.push(data);
      else next.pages[i] = data;
      validate(next);
      site = next;
      draw();
      update(data.slug);
    },
  );
  slugFromTitle('#fields', 'title', i >= 0);
  if (i >= 0)
    $('#remove').onclick = () => {
      if (!confirm('Remove this page from the draft?')) return;
      site.pages.splice(i, 1);
      dialog.close();
      draw();
      update();
    };
}
function draw() {
  for (const b of document.querySelectorAll('[data-tab]'))
    b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  form.scrollTop = 0;
  if (tab === 'site') {
    form.innerHTML =
      '<h2>Site details</h2>' +
      input('Site name', 'name', site.name) +
      area('Description', 'description', site.description, 4) +
      '<hr><h3>Appearance</h3>Color palette<div class="swatches">' +
      Object.entries(palettes)
        .map(
          ([key, colors]) =>
            `<button title="${key}" aria-label="${key}" data-color="${key}" aria-pressed="${key === site.palette}" style="--color:${colors[0]};--fg:${colors[1]}">${key === site.palette ? '✓' : ''}</button>`,
        )
        .join('') +
      '</div>' +
      select('Illustration', 'motif', site.motif, Object.fromEntries(motifs.map((m) => [m, m]))) +
      '<details ' +
      (site.link ? 'open' : '') +
      '><summary>Call to action</summary>' +
      input('Button label', 'cta', site.cta, 'Join the list') +
      input('Destination URL', 'link', site.link, 'https://', 'url') +
      '</details>';
  } else if (tab === 'pages') {
    form.innerHTML =
      `<div class="row"><h2>Pages (${site.pages.length})</h2><button id="add">＋ Add page</button></div>` +
      (site.ladder
        ? '<button class="full" id="catalog">Edit ladder catalog</button><p class="hint">Use inches and USD. Leave unverified measurements null.</p>'
        : site.finder
          ? '<button class="full" id="catalog">Edit console catalog</button><p class="hint">These measurements drive the finder. The pages below are separate setup guides.</p>'
          : '') +
      (site.nordic ? '<button class="full" id="gear">Edit rings, parallettes and bars</button>' : '') +
      (site.question !== undefined ? input('Filter question', 'question', site.question) : '') +
      input('Section title', 'heading', site.heading) +
      (site.nordic ? '<p class="hint">Keep the section and exercise URLs. Add articles here to include them in Guides.</p>' : '<p class="hint">Each entry gets its own page. Categories become filters on the homepage.</p>') +
      site.pages
        .map(
          (p, i) =>
            `<div class="entryRow"><button class="entry" data-index="${i}"><span>${esc(p.title)}<small>${esc(p.category)} · /${p.slug}</small></span></button><button data-seed="${i}" title="Start a site from this page" class="seed">New site ↗</button></div>`,
        )
        .join('') +
      '<button id="import" class="full">Import pages from JSON</button>';
  } else {
    form.innerHTML =
      '<h2>Launch settings</h2>' +
      select('Destination', 'target', site.target, {
        workers: 'Cloudflare · workers.dev',
        domain: 'Custom domain',
        garden: 'Appgardn · /' + site.slug + '/',
      }) +
      input('Workers subdomain', 'account', site.account) +
      (site.target === 'domain'
        ? '<div class="domain-box"><button type="button" class="full" id="zones">Find my Cloudflare domains</button><div id="zoneList"></div>' +
          input('Public hostname', 'domain', site.domain, 'guide.example.com') +
          '<p class="hint">Enter the exact root domain or subdomain. DNS and HTTPS are set up only when you publish. <a target="_blank" rel="noopener" href="https://dash.cloudflare.com/">Manage Cloudflare zones ↗</a></p>' +
          '<label class="redirect"><input name="redirectWww" type="checkbox" ' + (site.redirectWww ? 'checked' : '') + '> Redirect www to this root domain</label>' +
          '<label class="redirect"><input name="redirectWorkers" type="checkbox" ' +
          (site.redirectWorkers ? 'checked' : '') +
          '>Redirect the previous workers.dev URL</label><p class="hint">Preserves paths and queries with a 301 redirect. This runs a Worker on every request.</p>' +
          '<button class="full" id="checkDomain">Check domain</button><div class="output" role="status" id="domainStatus" hidden></div></div>'
        : '') +
      (site.target === 'garden'
        ? input('Garden namespace', 'namespace', site.namespace) +
          '<p class="hint">After upload, register the upstream in the <a href="https://appgardn.com" target="_blank" rel="noopener">signed-in garden</a> using default mode. Use the sitemap link directly since robots.txt belongs to the host.</p>'
        : '') +
      '<small>Public URL</small><div id="url" class="output">' +
      esc(address(site).url) +
      '</div>' +
      '<p class="hint">' +
      (site.pages.length + 1) +
      ' HTML pages · canonical links · sitemap · structured data</p>' +
      '<button class="full" id="build">Build static files</button><button class="full" id="check">Run deployment check</button>' +
      '<div id="report" class="output" role="status" hidden></div><p class="hint">Both actions save your edits locally. Use Publish to upload. Set up your account once with npx wrangler login.</p>';
  }
}
async function release(kind) {
  if (pending) throw Error('A build is already running.');
  const snapshot = structuredClone(site);
  if (kind !== 'build') validate(snapshot, true);
  pending = true;
  const running = 'Working…';
  const report = $('#report');
  if (report) {
    report.hidden = false;
    report.textContent = running;
  }
  try {
    await save();
    const result = await post(kind, { site: snapshot, confirm: address(snapshot).url });
    if (report) report.textContent = result.message;
    toast(result.message);
  } catch (e) {
    if (report) report.textContent = e.message;
    throw e;
  } finally {
    pending = false;
  }
}
form.oninput = (e) => {
  if (!e.target.name) return;
  site[e.target.name] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (e.target.name === 'domain')
    site.domain = site.domain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/$/, '');
  if ($('#domainStatus')) $('#domainStatus').hidden = true;
  if (e.target.name === 'account' && $('#zoneList')) $('#zoneList').replaceChildren();
  if (e.target.name === 'target') draw();
  if ($('#report')) $('#report').hidden = true;
  update();
};
async function domainAction(b) {
  const status = $('#domainStatus'),
    snapshot = structuredClone(site);
  status.hidden = false;
  status.textContent = 'Checking Cloudflare…';
  b.disabled = true;
  try {
    if (b.id === 'zones') {
      const { zones } = await post('zones', { site: snapshot });
      if (!status.isConnected || site.account !== snapshot.account) return;
      $('#zoneList').innerHTML =
        '<label>Choose a zone<select id="zone"><option value="">Select a domain…</option>' +
        zones
          .map(
            (z) =>
              '<option value="' + esc(z.name) + '">' + esc(z.name) + ' · ' + esc(z.status) + '</option>',
          )
          .join('') +
        '</select></label>';
      $('#zone').onchange = (e) => {
        if (!e.target.value) return;
        const field = $('input[name=domain]');
        field.value = e.target.value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.focus();
        field.setSelectionRange(0, 0);
      };
      status.textContent = zones.length
        ? 'Choose a zone, then add a subdomain if needed. appgardn.com is reserved for garden addresses.'
        : 'No eligible zones in this account.';
    } else {
      validate(snapshot);
      const { message } = await post('domain', { site: snapshot });
      status.textContent = message;
    }
  } catch (error) {
    status.textContent = error.message;
  } finally {
    b.disabled = false;
  }
}
form.onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (['zones', 'checkDomain'].includes(b.id)) return domainAction(b);
  if (b.dataset.color) {
    site.palette = b.dataset.color;
    draw();
    update();
  }
  if (b.dataset.seed !== undefined) create(site.pages[Number(b.dataset.seed)]);
  if (b.dataset.index !== undefined) edit(Number(b.dataset.index));
  if (b.id === 'add') edit(-1);
  if (b.id === 'catalog' || b.id === 'gear') {
    const key = b.id === 'gear' ? 'nordic' : site.ladder ? 'ladder' : 'finder';
    modal(
      key === 'nordic' ? 'Equipment catalog' : site.ladder ? 'Ladder catalog' : 'Console catalog',
      area(
        key === 'nordic' ? 'Product groups, grips, dimensions, listed prices and sources' : site.ladder
          ? 'Models, measurements, prices and source links'
          : 'Product dimensions in inches, record capacities and source links',
        'products',
        JSON.stringify(site[key].products, null, 2),
        18,
      ),
      'Apply changes',
      ({ products }) => {
        const next = { ...site, [key]: { ...site[key], products: JSON.parse(products) } };
        validate(next);
        site = next;
        draw();
        update();
      },
    );
  }
  if (b.id === 'import') importPages();
  if (['build', 'check'].includes(b.id)) release(b.id).catch((e) => toast(e.message, true));
};
$('#tabs').onclick = (e) => {
  if (e.target.dataset.tab) {
    tab = e.target.dataset.tab;
    draw();
    update();
  }
};
$('#new').onclick = () => create();
$('#projects').onchange = (e) => {
  if (dirty() && !confirm('Discard unsaved changes and switch sites?')) {
    projectList();
    return;
  }
  switchTo(sites.find((s) => s.slug === e.target.value));
};
$('#save').onclick = () =>
  save()
    .then(() => toast('Saved locally'))
    .catch((e) => toast(e.message, true));
$('#publish').onclick = () => {
  tab = 'launch';
  draw();
  try {
    validate(site, true);
    const { url, worker } = address(site);
    modal(
      'Publish this site?',
      `<p>Upload ${site.pages.length + 1} pages to Cloudflare and create or update the Worker <b>${worker}</b>.</p><p class="output">${esc(url)}</p><p>${site.target === 'domain' ? 'This attaches the custom domain and configures DNS. ' + (site.redirectWww ? 'The www address will redirect to the root domain. ' : '') + (site.redirectWorkers ? 'The workers.dev URL will redirect to this hostname.' : 'The workers.dev URL will be disabled.') : site.target === 'garden' ? 'You’ll need to register the upstream in your garden after upload.' : 'Use the Workers subdomain of your signed-in account.'}</p><p>Any existing deployment of this Worker will be replaced.</p>`,
      'Publish to Cloudflare',
      () => release('publish'),
    );
  } catch (e) {
    toast(e.message, true);
  }
};
$('#home').onclick = () => update();
for (const id of ['desktop', 'mobile'])
  $('#' + id).onclick = () => {
    frame.classList.toggle('mobile', id === 'mobile');
    for (const b of document.querySelectorAll('.devices button'))
      b.setAttribute('aria-pressed', String(b.id === id));
  };
window.onbeforeunload = (e) => {
  if (site && dirty()) {
    e.preventDefault();
    e.returnValue = true;
  }
};
try {
  const records = await (await fetch('/api/sites')).json();
  sites = records.filter((s) => !s.error);
  if (records.length !== sites.length)
    toast('Some site files need repair. Run npm run site -- list for details.', true);
  const idea = new URLSearchParams(location.search).get('idea');
  const existing = sites.find((s) => s.slug === idea);
  const board = idea && !existing ? await (await fetch('/api/ideas')).json() : null;
  const seed = board?.ideas.find((x) => x.slug === idea);
  if (!sites.length) {
    site = blank('New site');
    create(seed, seed && board.date);
    $('#close').hidden = true;
    dialog.oncancel = (e) => e.preventDefault();
  } else
    switchTo(
      existing ??
        sites.find((s) => s.slug === new URLSearchParams(location.search).get('site')) ??
        sites.find((s) => s.slug === localStorage.lastSite) ??
        sites.find((s) => s.slug === 'niche-explorer') ??
        sites[0],
    );
  if (seed && sites.length) create(seed, board.date);
  if (new URLSearchParams(location.search).get('tab') === 'launch') {
    tab = 'launch';
    draw();
  }
} catch (e) {
  toast(e.message, true);
}
