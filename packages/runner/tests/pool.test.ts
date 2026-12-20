import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { randomGenome } from '@evodrive/evo';
import {
  SNAPSHOT_CAR_FLOATS,
  SNAPSHOT_HEADER_FLOATS,
  parseSimConfig,
  type CarStats,
} from '@evodrive/shared';
import { createInitRng } from '@evodrive/sim-core';
import { WorkerPool, createNodeWorkerFactory } from '../src/index.js';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
const baseCfg = parseSimConfig(
  JSON.parse(readFileSync(resolve(repoRoot, 'config/sim.default.json'), 'utf8')) as unknown,
);

function digestDistances(results: readonly CarStats[]): string {
  const buf = new Float64Array(results.length);
  for (let i = 0; i < results.length; i += 1) {
    buf[i] = results[i]?.distanceM ?? Number.NaN;
  }
  return createHash('sha256')
    .update(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength))
    .digest('hex');
}

describe('WorkerPool determinism and speed modes', () => {
  it('produces bit-identical results across Worker count 1 vs 4', async () => {
    const rng = createInitRng(7);
    const genomes = Array.from({ length: 20 }, (_, i) => randomGenome(rng, baseCfg.vehicle, 0, i));
    const factory = createNodeWorkerFactory();

    const pool1 = new WorkerPool(factory, 1);
    const pool4 = new WorkerPool(factory, 4);
    try {
      await pool1.init(baseCfg, 7, 0);
      await pool4.init(baseCfg, 7, 0);

      const res1 = await pool1.runGeneration(0, genomes, { maxSteps: 300 });
      const res4 = await pool4.runGeneration(0, genomes, { maxSteps: 300 });

      expect(res1.results).toHaveLength(20);
      expect(res4.results).toHaveLength(20);
      expect(digestDistances(res4.results)).toBe(digestDistances(res1.results));
      expect(res4.results).toEqual(res1.results);
    } finally {
      await pool1.dispose();
      await pool4.dispose();
    }
  }, 20_000);

  it('emits valid 24-float snapshot buffers in stepsPerFrame mode and matches unlimited results', async () => {
    const rng = createInitRng(99);
    const genomes = Array.from({ length: 8 }, (_, i) => randomGenome(rng, baseCfg.vehicle, 0, i));
    const factory = createNodeWorkerFactory();

    const poolUnlimited = new WorkerPool(factory, 2);
    const poolStepped = new WorkerPool(factory, 2);
    const snapshots: Float32Array[] = [];
    poolStepped.onSnapshot((buf) => {
      snapshots.push(buf);
    });

    try {
      await poolUnlimited.init(baseCfg, 99, 0);
      await poolStepped.init(baseCfg, 99, 0);

      const resU = await poolUnlimited.runGeneration(0, genomes, {
        maxSteps: 120,
        speed: { kind: 'unlimited' },
      });
      const resS = await poolStepped.runGeneration(0, genomes, {
        maxSteps: 120,
        speed: { kind: 'stepsPerFrame', steps: 20 },
      });

      expect(snapshots.length).toBeGreaterThan(0);
      for (const snap of snapshots) {
        const recordCount = snap[3] ?? -1;
        expect(snap.length).toBe(SNAPSHOT_HEADER_FLOATS + recordCount * SNAPSHOT_CAR_FLOATS);
      }
      expect(resS.results).toEqual(resU.results);
    } finally {
      await poolUnlimited.dispose();
      await poolStepped.dispose();
    }
  }, 20_000);
});
