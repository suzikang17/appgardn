export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function validateManifest(manifest) {
  for (const field of ['namespace', 'app']) {
    const value = manifest[field];
    if (typeof value !== 'string' || value.length < 2 || value.length > 39 || !slugPattern.test(value)) {
      throw new Error(`${field} must be 2–39 lowercase letters/digits with single internal hyphens`);
    }
  }
  if (`${manifest.namespace}-${manifest.app}`.length > 63) {
    throw new Error('Combined namespace and app name must fit the 63-character deployment name limit');
  }
  if (['api', 'www', 'appgardn', 'admin', 'app', 'help', 'support'].includes(manifest.namespace)) {
    throw new Error('Reserved namespace');
  }
  if (manifest.framework !== 'react-vite' || manifest.proxyMode !== 'default') {
    throw new Error('This starter supports react-vite with prefix-stripping proxy mode only');
  }
  return manifest;
}
export function basePath(manifest, override) {
  validateManifest(manifest);
  if (override !== undefined && override !== '/') {
    throw new Error('APPGARDN_BASE_PATH may only override the manifest with / for standalone deployment');
  }
  return override ?? `/${manifest.app}/`;
}
export function rootUrlViolations(source) {
  // Fast guardrail, not a complete JavaScript/CSS security or correctness analysis.
  const patterns = [
    /(?:href|src|action|poster)\s*=\s*\{?\s*["'`]\/(?!\/)/g,
    /(?:fetch|new\s+WebSocket|new\s+EventSource|\.register|\.assign|\.replace|navigate)\s*\(\s*["'`]\/(?!\/)/g,
    /url\(\s*["']?\/(?!\/)/g,
    /(?:location\.href|location\.pathname)\s*=\s*["'`]\/(?!\/)/g,
  ];
  return patterns.flatMap(pattern => [...source.matchAll(pattern)].map(match => ({
    line: source.slice(0, match.index).split('\n').length,
    text: match[0],
  })));
}
