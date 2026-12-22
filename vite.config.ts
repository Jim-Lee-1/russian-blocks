import { createRequire } from 'node:module';
import { defineConfig } from 'vite';
import { seastarChannels } from '@seastar/seastar-runtime/vite';

const { gameAssetManifestPlugin } = createRequire(import.meta.url)('@seastar/game-asset-manifest/vite');

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [seastarChannels(), gameAssetManifestPlugin()],
  define: mode === 'playtest' ? { __AIPA_PLAYTEST_SEED__: '1' } : {},
}));
