import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Fix 8: offline PWA precaches built JS/CSS and shows last score in header', () => {
  it('built web/dist/sw.js precaches the actual hashed JS and CSS files from web/dist/assets', () => {
    const assetsDir = path.resolve(process.cwd(), 'web/dist/assets');
    const swPath = path.resolve(process.cwd(), 'web/dist/sw.js');
    expect(fs.existsSync(swPath)).toBe(true);

    const swSrc = fs.readFileSync(swPath, 'utf8');
    const assetFiles = fs
      .readdirSync(assetsDir)
      .filter((f) => f.endsWith('.js') || f.endsWith('.css'));
    expect(assetFiles.length).toBeGreaterThanOrEqual(2);

    for (const file of assetFiles) {
      expect(swSrc, `sw.js missing precache entry for /assets/${file}`).toContain(`/assets/${file}`);
    }
  });

  it('sw.js never caches auth, chat, or WebSocket traffic', () => {
    const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'web/public/sw.js'), 'utf8');
    expect(swSrc).toContain("'/ws'");
    expect(swSrc).toContain("'/api/auth'");
    expect(swSrc).toContain("'/chat'");
  });

  it('App.tsx renders the last cached scorecard score in the header when match snapshot is unavailable offline', () => {
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'web/src/App.tsx'), 'utf8');
    expect(appSrc).toContain('headerScore');
    expect(appSrc).toContain('Offline — last updated at');
  });
});
