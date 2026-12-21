import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MORPH_GENE_COUNT,
  SCHEMA_VERSION,
  WHEEL_LOCAL_ACTIVE,
  decodeMorph,
  parseSimConfig,
  wheelGeneBase,
} from '@evodrive/shared';
import {
  DET_TRIG,
  createCarRng,
  createCarSim,
  createInitRng,
  createTrack,
  createTrackRng,
} from '@evodrive/sim-core';
import {
  deserializeGenome,
  formatGenomeId,
  randomGenome,
  repairMorph,
  serializeGenome,
} from '../src/index.js';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
const baseCfg = parseSimConfig(
  JSON.parse(readFileSync(resolve(repoRoot, 'config/sim.default.json'), 'utf8')) as unknown,
);
const REPAIR_CFG = { minChassisAreaM2: 0.5, maxMassRatio: 10 };

describe('genome generation, repair, and serialization', () => {
  it('formats genome IDs per docs/11-data-formats.md', () => {
    expect(formatGenomeId(123, 45)).toBe('g-000123-0045');
    expect(formatGenomeId(0, 0)).toBe('g-000000-0000');
  });

  it('repairs and constructs 10,000 random genomes in real Planck CarSim worlds', async () => {
    const rng = createInitRng(1337);
    const track = createTrack(baseCfg, createTrackRng(1337, 0), 0);
    const failures: string[] = [];
    for (let i = 0; i < 10_000; i += 1) {
      const genome = randomGenome(rng, REPAIR_CFG, 0, i);
      if (
        genome.meta.schemaVersion !== SCHEMA_VERSION ||
        genome.morph.length !== MORPH_GENE_COUNT
      ) {
        failures.push(`meta/length failed at ${i}`);
        continue;
      }
      for (let g = 0; g < MORPH_GENE_COUNT; g += 1) {
        const val = genome.morph[g] ?? -1;
        if (!Number.isFinite(val) || val < 0 || val > 1) {
          failures.push(`gene[${g}]=${val} out of bounds at ${i}`);
          break;
        }
      }
      const decoded = decodeMorph(genome.morph, DET_TRIG, { era: 1 });
      if (
        !Number.isFinite(decoded.chassisAreaM2) ||
        decoded.chassisAreaM2 < REPAIR_CFG.minChassisAreaM2 ||
        decoded.activeWheelCount < 1 ||
        !Number.isFinite(decoded.totalMassKg) ||
        decoded.massRatio > REPAIR_CFG.maxMassRatio
      ) {
        failures.push(
          `invalid decoded at ${i}: area=${decoded.chassisAreaM2} wheels=${decoded.activeWheelCount} ratio=${decoded.massRatio}`,
        );
        continue;
      }

      const sim = createCarSim(track, genome, baseCfg, createCarRng(1337, 0, i), i);
      sim.step();
      if (sim.cause === 'physics_error') {
        failures.push(`physics_error on step 1 at ${i}`);
      }
      sim.dispose();
      if (i % 500 === 499) {
        await new Promise<void>((resolveTick) => setImmediate(resolveTick));
      }
    }
    expect(failures).toEqual([]);
  }, 60_000);

  it('enforces idempotence and invariants across arbitrary fast-check inputs', () => {
    const geneArb = fc.oneof(
      fc.float({ min: -100, max: 100, noNaN: false, noDefaultInfinity: false }),
      fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, 1, 0.5),
    );
    const morphArb = fc.float32Array({
      minLength: MORPH_GENE_COUNT,
      maxLength: MORPH_GENE_COUNT,
    });

    fc.assert(
      fc.property(morphArb, geneArb, geneArb, (arr, v0, v1) => {
        arr[0] = v0;
        arr[wheelGeneBase(0) + WHEEL_LOCAL_ACTIVE] = v1;

        const once = repairMorph(arr, REPAIR_CFG);
        const twice = repairMorph(once, REPAIR_CFG);

        // Bit-for-bit idempotent
        for (let i = 0; i < MORPH_GENE_COUNT; i += 1) {
          expect(twice[i]).toBe(once[i]);
          const val = once[i] ?? -1;
          expect(Number.isFinite(val)).toBe(true);
          expect(val).toBeGreaterThanOrEqual(0);
          expect(val).toBeLessThanOrEqual(1);
        }

        const decoded = decodeMorph(once, DET_TRIG, { era: 1 });
        expect(decoded.activeWheelCount).toBeGreaterThanOrEqual(1);
        expect(decoded.chassisAreaM2).toBeGreaterThanOrEqual(REPAIR_CFG.minChassisAreaM2);
        expect(decoded.massRatio).toBeLessThanOrEqual(REPAIR_CFG.maxMassRatio);
      }),
      { numRuns: 500 },
    );
  }, 30_000);

  it('activates wheel 0 when all wheel flags are disabled', () => {
    const raw = new Float32Array(MORPH_GENE_COUNT).fill(0.2);
    const repaired = repairMorph(raw, REPAIR_CFG);
    expect(decodeMorph(repaired, DET_TRIG).activeWheelCount).toBeGreaterThanOrEqual(1);
  });

  it('round-trips genomes losslessly through f32-base64 JSON', () => {
    const rng = createInitRng(7);
    const original = randomGenome(rng, REPAIR_CFG, 4, 12);
    const json = serializeGenome(original);
    expect(json.schemaVersion).toBe(1);
    expect(json.morph.encoding).toBe('f32-base64');
    expect(json.morph.length).toBe(MORPH_GENE_COUNT);

    const restored = deserializeGenome(JSON.parse(JSON.stringify(json)) as unknown);
    expect(restored.meta).toEqual(original.meta);
    expect(restored.brain).toBeNull();
    expect(Array.from(restored.morph)).toEqual(Array.from(original.morph));
  });
});
