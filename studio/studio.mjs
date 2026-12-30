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
function create(seed) {
  modal(
    seed ? 'Start a site from this idea' : 'New site',
    input('Site name', 'name', seed?.title ?? '', 'e.g. The Listening Room') +
      input('URL slug', 'slug', seed?.slug ?? '', 'the-listening-room') +
      area('What will visitors find here?', 'description', seed?.summary ?? '', 3) +
      select('Start with', 'template', 'blank', {
        blank: 'Blank site',
        style: 'Current design, empty pages',
        copy: 'Copy current site and pages',
      }) +
      '<p class="hint">A single page is enough to start. Add entries to turn it into a searchable directory. Saved locally until you publish.</p>',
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
      if (data.template !== 'blank')
        Object.assign(next, { palette: site.palette, motif: site.motif, heading: site.heading });
      if (data.template === 'copy') next.pages = structuredClone(site.pages);
      validate(next);
      if (current() && dirty()) await save();
      await post('save', { site: next });
      sites.push(next);
      $('#close').hidden = false;
      dialog.oncancel = null;
      switchTo(next);
      toast('Created ' + next.name);
    },
  );
  slugFromTitle('#fields', 'name', false);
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
      input('Section title', 'heading', site.heading) +
      '<p class="hint">Each entry gets its own page. Categories become filters on the homepage.</p>' +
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
        ? input('Cloudflare hostname', 'domain', site.domain, 'guide.example.com')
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
  site[e.target.name] = e.target.value;
  if (e.target.name === 'target') draw();
  if ($('#report')) $('#report').hidden = true;
  update();
};
form.onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.color) {
    site.palette = b.dataset.color;
    draw();
    update();
  }
  if (b.dataset.seed !== undefined) create(site.pages[Number(b.dataset.seed)]);
  if (b.dataset.index !== undefined) edit(Number(b.dataset.index));
  if (b.id === 'add') edit(-1);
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
      `<p>Upload ${site.pages.length + 1} pages to Cloudflare and create or update the Worker <b>${worker}</b>.</p><p class="output">${esc(url)}</p><p>${site.target === 'domain' ? 'This also attaches the custom domain and configures DNS.' : site.target === 'garden' ? 'You’ll need to register the upstream in your garden after upload.' : 'Use the Workers subdomain of your signed-in account.'}</p><p>Any existing deployment of this Worker will be replaced.</p>`,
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
  if (!sites.length) {
    site = blank('New site');
    create();
    $('#close').hidden = true;
    dialog.oncancel = (e) => e.preventDefault();
  } else
    switchTo(
      sites.find((s) => s.slug === localStorage.lastSite) ??
        sites.find((s) => s.slug === 'niche-explorer') ??
        sites[0],
    );
} catch (e) {
  toast(e.message, true);
}
