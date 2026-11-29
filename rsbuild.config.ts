import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

// Set when the app is served from a sub-path, e.g. ASSET_PREFIX=/vispop/ for GitHub Pages.
const assetPrefix = process.env.ASSET_PREFIX;

// Docs: https://rsbuild.rs/config/
export default defineConfig({
  plugins: [pluginReact()],
  output: assetPrefix ? { assetPrefix } : {},
});
