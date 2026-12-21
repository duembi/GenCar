import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RunManifestSchema, type GenerationSummaryLine } from '@evodrive/shared';
import { REPO_ROOT } from '../src/hello.js';
import { runRandomGeneration } from '../src/run-random.js';

describe('apps/lab run-random command', () => {
  it('writes valid manifest.json + generations.jsonl and matches across workers 1 vs 2', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'evodrive-random-'));
    try {
      mkdirSync(resolve(tmp, 'config'), { recursive: true });
      copyFileSync(
        resolve(REPO_ROOT, 'config/sim.default.json'),
        resolve(tmp, 'config/sim.default.json'),
      );

      const r1 = await runRandomGeneration({ cars: 10, seed: 7, workers: 1, repoRoot: tmp });
      const r2 = await runRandomGeneration({ cars: 10, seed: 7, workers: 2, repoRoot: tmp });

      expect(r1.distancesDigest).toBe(r2.distancesDigest);
      const manifest = RunManifestSchema.parse(
        JSON.parse(readFileSync(r1.manifestPath, 'utf8')) as unknown,
      );
      expect(manifest.distancesDigest).toBe(r1.distancesDigest);
      expect(manifest.expId).toBe('run-random');

      const lines = readFileSync(r1.generationsPath, 'utf8').trim().split('\n');
      expect(lines).toHaveLength(1);
      const gen0 = JSON.parse(lines[0] ?? '{}') as GenerationSummaryLine;
      expect(gen0.gen).toBe(0);
      expect(gen0.era).toBe(1);
      expect(gen0.diversity.meanDMorph).toBeNull();
      expect(gen0.efficiency.meanMPerKJ).toBeNull();
      expect(gen0.pdm.failureRate).toBeNull();
      expect(gen0.surrogate.enabled).toBe(false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 30_000);
});
