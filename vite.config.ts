import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';

function precacheSwAssets(): Plugin {
  return {
    name: 'precache-sw-assets',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'web/dist');
      const assetsDir = path.join(distDir, 'assets');
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(assetsDir) || !fs.existsSync(swPath)) return;

      const assetUrls = fs
        .readdirSync(assetsDir)
        .filter((f) => f.endsWith('.js') || f.endsWith('.css'))
        .sort()
        .map((f) => `'/assets/${f}'`);

      const swSrc = fs.readFileSync(swPath, 'utf8');
      const updated = swSrc.replace('/*__PRECACHE_ASSETS__*/', assetUrls.join(',\n  '));
      fs.writeFileSync(swPath, updated, 'utf8');
    },
  };
}

export default defineConfig({
  root: path.resolve(__dirname, 'web'),
  plugins: [react(), precacheSwAssets()],
  build: {
    outDir: path.resolve(__dirname, 'web/dist'),
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:3000',
        ws: true,
      },
    },
  },
});
