import { defineConfig } from 'vite';
import manifest from './appgardn.json';
import { basePath } from '../../scripts/namespace.mjs';
export default defineConfig({
  base: basePath(manifest, process.env.APPGARDN_BASE_PATH),
  esbuild: { jsx: 'automatic' },
});
