import { mkdir, readFile, appendFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { address, validSlug } from '../../studio/model.mjs';
import { files } from '../../studio/render.mjs';
import path from 'node:path';

const folder = fileURLToPath(new URL('../../.appgardn/launches/', import.meta.url));
function logPath(slug, dir) {
  if (!validSlug(slug)) throw Error('Invalid site');
  return path.join(dir, slug + '.jsonl');
}
function fingerprint(s, assets) {
  return createHash('sha256')
    .update(JSON.stringify([...files(s, assets)]))
    .digest('hex');
}
export async function recordLaunch(s, assets, output, dir = folder, date = new Date()) {
  const { url, upstream } = address(s);
  const entry = {
    date: date.toISOString(),
    url,
    upstream,
    hash: fingerprint(s, assets),
    target: s.target,
    pages: s.pages.length + 1,
    version: output.match(/Current Version ID:\s*([\da-f-]+)/i)?.[1] ?? null,
  };
  await mkdir(dir, { recursive: true });
  await appendFile(logPath(s.slug, dir), JSON.stringify(entry) + '\n');
}
export async function experiment(s, assets, dir = folder) {
  let launches = [];
  try {
    launches = (await readFile(logPath(s.slug, dir), 'utf8'))
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((row) => JSON.parse(row));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const last = launches.at(-1);
  const { url } = address(s);
  return {
    slug: s.slug,
    name: s.name,
    url,
    pages: s.pages.length + 1,
    target: s.target,
    launched: launches[0]?.date ?? null,
    last: last ?? null,
    changed: last ? last.hash !== fingerprint(s, assets) : false,
  };
}
