import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const store = fileURLToPath(new URL('../../.appgardn/research/dataforseo/', import.meta.url));
export function keyFor(endpoint, task) {
  const fields = Object.entries(task).sort(([a], [b]) => a.localeCompare(b));
  const normalized = fields.map(([k, v]) => [k, k === 'keywords' ? [...v].sort() : v]);
  return createHash('sha256')
    .update(JSON.stringify([endpoint, normalized]))
    .digest('hex');
}
const options = { flag: 'wx', mode: 0o600 };
export async function savePrior(record, dir = store) {
  const dest = path.join(dir, keyFor(record.endpoint, record.task));
  await mkdir(dir, { recursive: true, mode: 0o700 });
  try {
    await mkdir(dest, { mode: 0o700 });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    await readFile(path.join(dest, 'result.json'));
    return;
  }
  await writeFile(path.join(dest, 'result.json'), JSON.stringify(record, null, 2), options);
}
export async function fetchOnce(endpoint, task, purchase, dir = store) {
  const key = keyFor(endpoint, task);
  const dest = path.join(dir, key);
  const result = path.join(dest, 'result.json');
  try {
    const record = JSON.parse(await readFile(result, 'utf8'));
    if (keyFor(record.endpoint, record.task) !== key) throw Error('Mismatched cache key. Check archive.');
    return { cached: true, record };
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  if (!purchase) return null;
  await mkdir(dir, { recursive: true, mode: 0o700 });
  // Exclusive directory doubles as a lock. Never retry an ambiguous charge.
  try {
    await mkdir(dest, { mode: 0o700 });
  } catch (e) {
    if (e.code === 'EEXIST')
      throw Error(
        'In progress or interrupted. Review ' + dest + ' and provider billing before retrying.',
      );
    throw e;
  }
  const at = new Date().toISOString();
  await writeFile(
    path.join(dest, 'request.json'),
    JSON.stringify({ at, endpoint, body: [task] }, null, 2),
    options,
  );
  const response = await purchase();
  const bytes = Buffer.from(await response.arrayBuffer());
  await writeFile(path.join(dest, 'response.json'), bytes, options);
  await writeFile(
    path.join(dest, 'status.json'),
    JSON.stringify({
      at: new Date(),
      status: response.status,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    }),
    options,
  );
  if (!response.ok) throw Error('DataForSEO HTTP ' + response.status);
  const data = JSON.parse(bytes);
  const row = data.tasks?.[0];
  if (row?.status_code !== 20000)
    throw Error(
      'DataForSEO status ' +
        (row?.status_code ?? data.status_code) +
        ' ' +
        (row?.status_message ?? data.status_message) +
        ' cost ' +
        data.cost,
    );
  const record = { task, endpoint, at, cost: data.cost, result: row.result };
  await writeFile(result, JSON.stringify(record, null, 2), options);
  return { record, cached: false };
}
