import { createHash } from 'node:crypto';
import {
  createCarRng,
  createEvoRng,
  createInitRng,
  createTrackRng,
  createWindRng,
} from '@evodrive/sim-core';

export const GOLDEN_PRNG_SEEDS = [0, 1, 2] as const;
export const GOLDEN_PRNG_SAMPLES = 512;

export interface GoldenPrngFile {
  readonly version: 1;
  readonly scenario: 'prng-streams';
  readonly samplesPerStream: number;
  readonly digests: Record<string, string>;
}

export function computeGoldenPrngDigest(
  seed: number,
  samplesPerStream = GOLDEN_PRNG_SAMPLES,
): string {
  const streams = [
    createTrackRng(seed, 0),
    createWindRng(seed, 0),
    createInitRng(seed),
    createEvoRng(seed, 0),
    createCarRng(seed, 0, 0),
  ];

  const buffer = new ArrayBuffer(streams.length * samplesPerStream * 20);
  const view = new DataView(buffer);
  let offset = 0;

  for (const rng of streams) {
    for (let i = 0; i < samplesPerStream; i += 1) {
      view.setUint32(offset, rng.nextUint32(), true);
      offset += 4;
      view.setFloat64(offset, rng.nextFloat(), true);
      offset += 8;
      view.setFloat64(offset, rng.nextGaussian(), true);
      offset += 8;
    }
  }

  return createHash('sha256').update(new Uint8Array(buffer)).digest('hex');
}

export function buildGoldenPrngFixture(): GoldenPrngFile {
  const digests: Record<string, string> = {};
  for (const seed of GOLDEN_PRNG_SEEDS) {
    digests[String(seed)] = computeGoldenPrngDigest(seed, GOLDEN_PRNG_SAMPLES);
  }
  return {
    version: 1,
    scenario: 'prng-streams',
    samplesPerStream: GOLDEN_PRNG_SAMPLES,
    digests,
  };
}
