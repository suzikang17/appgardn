/** Internal URLs use the build-time base, never a hardcoded app name. */
export function appUrl(path = ''): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith('/') || path.includes('\\')) {
    throw new Error('appUrl expects an app-relative path without a leading slash');
  }
  const base = new URL(import.meta.env.BASE_URL, 'https://app.invalid');
  const result = new URL(path, base);
  if (result.origin !== base.origin || !result.pathname.startsWith(base.pathname)) {
    throw new Error('URL escapes the app namespace');
  }
  return result.pathname + result.search + result.hash;
}
/** Same-origin apps share storage: namespace keys, but do not treat this as isolation. */
export function storageKey(key: string): string {
  return `${import.meta.env.BASE_URL}:${key}`;
}
