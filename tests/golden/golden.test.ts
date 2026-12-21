import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  GOLDEN_PHASE1_SEEDS,
  runGoldenPhase1ScenarioAsync,
  type GoldenPhase1File,
} from './phase1-runner.js';
import { GOLDEN_PRNG_SEEDS, computeGoldenPrngDigest, type GoldenPrngFile } from './prng-digest.js';

const goldenDir = fileURLToPath(new URL('.', import.meta.url));

describe('golden seed regression (Phase 0 PRNG)', () => {
  it('matches committed SHA-256 digests for seeds 0, 1, 2', () => {
    const expected = JSON.parse(
      readFileSync(resolve(goldenDir, 'prng-v1.json'), 'utf8'),
    ) as GoldenPrngFile;

    expect(expected.version).toBe(1);
    expect(expected.scenario).toBe('prng-streams');

    for (const seed of GOLDEN_PRNG_SEEDS) {
      const actualDigest = computeGoldenPrngDigest(seed, expected.samplesPerStream);
      expect(actualDigest).toBe(expected.digests[String(seed)]);
    }
  });
});

describe('golden seed regression (Phase 1 physics — 3 seeds x 20 random cars)', () => {
  const expected = JSON.parse(
    readFileSync(resolve(goldenDir, 'phase1-v1.json'), 'utf8'),
  ) as GoldenPhase1File;

  it.each(GOLDEN_PHASE1_SEEDS)(
    'matches committed distance SHA-256 digest and top-5 cars for seed %i',
    async (seed) => {
      expect(expected.version).toBe(1);
      expect(expected.scenario).toBe('phase1-random-gen0');

      const expectedEntry = expected.scenarios[String(seed)];
      expect(expectedEntry).toBeDefined();
      if (!expectedEntry) return;

      const actual = await runGoldenPhase1ScenarioAsync(seed, expectedEntry.cars);
      expect(actual.distancesDigest).toBe(expectedEntry.distancesDigest);
      expect(actual.top5).toEqual(expectedEntry.top5);
    },
    60_000,
  );
});
