import { MORPH_GENE_COUNT, SCHEMA_VERSION, type Genome } from '@evodrive/shared';
import type { Rng } from '@evodrive/sim-core';
import { repairMorph, type RepairConfig } from './repair.js';

export function formatGenomeId(generation: number, carIndex: number): string {
  const genStr = String(generation).padStart(6, '0');
  const idxStr = String(carIndex).padStart(4, '0');
  return `g-${genStr}-${idxStr}`;
}

export function randomGenome(
  rng: Rng,
  repairCfg: RepairConfig,
  generation = 0,
  carIndex = 0,
): Genome {
  const raw = new Float32Array(MORPH_GENE_COUNT);
  for (let i = 0; i < MORPH_GENE_COUNT; i += 1) {
    raw[i] = rng.nextFloat();
  }
  const morph = repairMorph(raw, repairCfg);
  return {
    meta: {
      id: formatGenomeId(generation, carIndex),
      parentIds: [],
      birthGeneration: generation,
      morphAge: 0,
      speciesId: 0,
      schemaVersion: SCHEMA_VERSION,
    },
    morph,
    brain: null,
  };
}
