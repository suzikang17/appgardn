import { validateResearch } from '../../studio/market.mjs';
import { readFile, mkdir, appendFile } from 'node:fs/promises';
import path from 'node:path';
import { validSlug } from '../../studio/model.mjs';
import { initial } from '../../studio/demand-model.mjs';
function location(site, dir) {
  if (!validSlug(site.slug)) throw Error('Invalid site.');
  return path.join(dir, site.slug + '.jsonl');
}
export async function readPlan(site, dir) {
  try {
    return JSON.parse((await readFile(location(site, dir), 'utf8')).trim().split('\n').at(-1));
  } catch (e) {
    if (e.code === 'ENOENT') return initial(site);
    throw e;
  }
}
function str(value, max = 1000, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
    throw Error('Check the text fields and lengths.');
  return value.trim();
}
function count(n, min = 0, max = 1000000000) {
  if (!Number.isSafeInteger(n) || n < min || n > max)
    throw Error('Check the counts, percentages and sample size.');
  return n;
}
export async function changePlan(site, dir, { rev, action, data: d }) {
  const plan = await readPlan(site, dir);
  if (rev !== plan.rev) throw Error('Another tab saved this experiment. Reload before editing.');
  const at = new Date().toISOString();
  if (action === 'plan') {
    plan.hypothesis = str(d.hypothesis);
    plan.sample = count(d.sample, 1);
    plan.engage = count(d.engage, 1, 100);
    plan.convert = count(d.convert, 1, plan.engage);
  } else if (action === 'keywords') {
    if (!Array.isArray(d.keywords) || !d.keywords.length || d.keywords.length > 3000)
      throw Error('Use 1 to 3,000 terms.');
    const words = new Map(
      d.keywords.map(([word, n]) => [str(word, 300).toLowerCase(), n === null ? null : count(n)]),
    );
    plan.keywords = [...words].sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1));
    plan.source = str(d.source, 250);
    plan.research = validateResearch(d.research ?? plan.research ?? [], words);
  } else if (action === 'session') {
    if (typeof d.engaged !== 'boolean' || typeof d.converted !== 'boolean' || (d.converted && !d.engaged))
      throw Error('Invalid session.');
    plan.sessions.push({
      at,
      engaged: d.engaged,
      converted: d.converted,
      empty: d.empty === true,
      note: str(d.note, 1000, false),
    });
  } else if (action === 'traffic') {
    const visits = count(d.visits, 1),
      actions = count(d.actions, 0, visits),
      clicks = count(d.clicks, 0, actions);
    plan.reports.push({ at, source: str(d.source, 200), visits, actions, clicks });
  } else if (action === 'lead' || action === 'partner') {
    const list = action === 'lead' ? 'leads' : 'partners';
    const name = str(d.name, 180);
    const u = new URL(str(d.url, 1800));
    if (u.protocol !== 'https:' || u.username || u.password)
      throw Error('Use an HTTPS source without credentials.');
    const entry = { name, url: u.href, note: str(d.note, 800), at };
    if (action === 'lead') entry.query = str(d.query, 300).toLowerCase();
    else {
      if (!['fixed', 'ceiling', 'unknown'].includes(d.kind)) throw Error('Choose a rate type.');
      entry.kind = d.kind;
      entry.rate = d.kind === 'unknown' ? null : count(Math.round(d.rate * 100), 0, 10000) / 100;
    }
    plan[list] = [
      ...(plan[list] ?? []).filter((x) => x.name.toLowerCase() !== name.toLowerCase()),
      entry,
    ];
  } else if (action === 'decision') {
    if (!['Expand', 'Iterate', 'Pause', 'Keep testing'].includes(d.choice))
      throw Error('Choose a decision.');
    plan.decisions.push({
      at,
      choice: d.choice,
      note: str(d.note),
      report: plan.reports.length,
      sessions: plan.sessions.length,
    });
  } else throw Error('Unknown experiment action.');
  return persist(site, dir, plan);
}
export async function persist(site, dir, plan) {
  plan.rev++;
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await appendFile(location(site, dir), JSON.stringify(plan) + '\n', { mode: 0o600 });
  return plan;
}
