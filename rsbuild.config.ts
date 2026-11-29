import { defineConfig } from '@rsbuild/core';
import { pluginBasicSsl } from '@rsbuild/plugin-basic-ssl';
import { pluginReact } from '@rsbuild/plugin-react';

// Set when the app is served from a sub-path, e.g. ASSET_PREFIX=/vispop/ for GitHub Pages.
const assetPrefix = process.env.ASSET_PREFIX;

// Docs: https://rsbuild.rs/config/
export default defineConfig({
  // pluginBasicSsl serves the dev/preview server over HTTPS with a generated self-signed certificate.
  plugins: [pluginReact(), pluginBasicSsl()],
  output: assetPrefix ? { assetPrefix } : {},
});
