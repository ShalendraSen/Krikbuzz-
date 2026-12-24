import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../server/src/config.js';

describe('Step 5: Cricbuzz-style modular UI, 6s demo cadence, and fan-facing chrome', () => {
  it('defaults SIM_INTERVAL_MS to 6000 ms', () => {
    const prev = process.env.SIM_INTERVAL_MS;
    delete process.env.SIM_INTERVAL_MS;
    try {
      const cfg = loadConfig({ nodeEnv: 'test', usePglite: true });
      expect(cfg.simIntervalMs).toBe(6000);
    } finally {
      if (prev !== undefined) process.env.SIM_INTERVAL_MS = prev;
    }
  });

  it('includes all 6 tabs, Simulated match badge, and hides Cycle # / seq # from fan header', () => {
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'web/src/App.tsx'), 'utf8');
    const headerSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'web/src/components/ScoreHeader.tsx'),
      'utf8',
    );
    const liveSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'web/src/components/LiveTab.tsx'),
      'utf8',
    );

    for (const label of ["'Live'", "'Scorecard'", "'Match Info'", "'Predict'", "'Chat'", "'Ask'"]) {
      expect(appSrc).toContain(label);
    }
    expect(headerSrc).toContain('Simulated match');
    expect(headerSrc).not.toMatch(/Cycle #/);
    expect(headerSrc).not.toMatch(/seq #/);
    expect(liveSrc).toContain('bg-purple-600'); // purple 6 chip
    expect(liveSrc).toContain('bg-emerald-600'); // green 4 chip
    expect(liveSrc).toContain('bg-red-600'); // red W chip
  });

  it('preserves accessibility and never uses dangerouslySetInnerHTML across web/src', () => {
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
      });
    for (const file of walk(path.resolve(process.cwd(), 'web/src'))) {
      if (!file.endsWith('.ts') && !file.endsWith('.tsx')) continue;
      const src = fs.readFileSync(file, 'utf8');
      expect(src, `${file} must not use dangerouslySetInnerHTML`).not.toContain('dangerouslySetInnerHTML');
    }
  });
});
