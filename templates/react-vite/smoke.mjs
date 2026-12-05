import assert from 'node:assert/strict';

// Replace the sample interaction with the app's real primary user flow.
// Preserve navigation and direct-refresh coverage under the supplied prefix.
export default async function smoke({ page, origin, prefix }) {
  // Deliberately no Referer: direct loads must work without legacy asset guesses.
  await page.goto(origin + prefix);
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.getByRole('button', { name: 'Count: 0', exact: true }).click();
  await page.getByRole('button', { name: 'Count: 1', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Details', exact: true }).click();
  assert.equal(new URL(page.url()).pathname, prefix + 'details');
  await page.reload();
  await page.getByText('Deep links work here too.', { exact: true }).waitFor();
  await page.goto(origin + prefix + 'details');
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  assert.equal(new URL(page.url()).pathname, prefix);
}
