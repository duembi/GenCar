import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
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
