import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomGenome } from '@evodrive/evo';
import { parseSimConfig, type EliminationCause } from '@evodrive/shared';
import {
  createCarRng,
  createCarSim,
  createInitRng,
  createTrack,
  createTrackRng,
} from '@evodrive/sim-core';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export const GOLDEN_PHASE1_SEEDS = [0, 1, 2] as const;
export const GOLDEN_PHASE1_CARS = 20 as const;

export interface GoldenPhase1Entry {
  readonly seed: number;
  readonly cars: number;
  readonly distancesDigest: string;
  readonly top5: readonly {
    readonly id: string;
    readonly maxDistanceM: number;
    readonly cause: EliminationCause;
  }[];
}

export interface GoldenPhase1File {
  readonly version: 1;
  readonly scenario: 'phase1-random-gen0';
  readonly trackId: 0;
  readonly scenarios: Record<string, GoldenPhase1Entry>;
}

export function runGoldenPhase1Scenario(
  seed: number,
  cars: number = GOLDEN_PHASE1_CARS,
): GoldenPhase1Entry {
  const cfg = parseSimConfig(
    JSON.parse(readFileSync(resolve(repoRoot, 'config/sim.default.json'), 'utf8')) as unknown,
  );
  const track = createTrack(cfg, createTrackRng(seed, 0), 0);
  const initRng = createInitRng(seed);

  const records: { id: string; maxDistanceM: number; cause: EliminationCause }[] = [];
  const distBuf = new Float64Array(cars);

  for (let i = 0; i < cars; i += 1) {
    const genome = randomGenome(initRng, cfg.vehicle, 0, i);
    const sim = createCarSim(track, genome, cfg, createCarRng(seed, 0, i), i);
    while (sim.status === 'alive') {
      sim.step();
    }
    const maxDist = sim.maxDistanceM;
    distBuf[i] = maxDist;
    records.push({
      id: genome.meta.id,
      maxDistanceM: maxDist,
      cause: sim.cause ?? 'timeout',
    });
  }

  const distancesDigest = createHash('sha256')
    .update(new Uint8Array(distBuf.buffer, distBuf.byteOffset, distBuf.byteLength))
    .digest('hex');

  const top5 = [...records]
    .sort((a, b) =>
      b.maxDistanceM !== a.maxDistanceM
        ? b.maxDistanceM - a.maxDistanceM
        : a.id.localeCompare(b.id),
    )
    .slice(0, 5);

  return { seed, cars, distancesDigest, top5 };
}

export async function runGoldenPhase1ScenarioAsync(
  seed: number,
  cars: number = GOLDEN_PHASE1_CARS,
): Promise<GoldenPhase1Entry> {
  const cfg = parseSimConfig(
    JSON.parse(readFileSync(resolve(repoRoot, 'config/sim.default.json'), 'utf8')) as unknown,
  );
  const track = createTrack(cfg, createTrackRng(seed, 0), 0);
  const initRng = createInitRng(seed);

  const records: { id: string; maxDistanceM: number; cause: EliminationCause }[] = [];
  const distBuf = new Float64Array(cars);

  for (let i = 0; i < cars; i += 1) {
    const genome = randomGenome(initRng, cfg.vehicle, 0, i);
    const sim = createCarSim(track, genome, cfg, createCarRng(seed, 0, i), i);
    while (sim.status === 'alive') {
      sim.step();
    }
    const maxDist = sim.maxDistanceM;
    distBuf[i] = maxDist;
    records.push({
      id: genome.meta.id,
      maxDistanceM: maxDist,
      cause: sim.cause ?? 'timeout',
    });
    await new Promise<void>((resolveTick) => setImmediate(resolveTick));
  }

  const distancesDigest = createHash('sha256')
    .update(new Uint8Array(distBuf.buffer, distBuf.byteOffset, distBuf.byteLength))
    .digest('hex');

  const top5 = [...records]
    .sort((a, b) =>
      b.maxDistanceM !== a.maxDistanceM
        ? b.maxDistanceM - a.maxDistanceM
        : a.id.localeCompare(b.id),
    )
    .slice(0, 5);

  return { seed, cars, distancesDigest, top5 };
}

export function buildGoldenPhase1Fixture(): GoldenPhase1File {
  const scenarios: Record<string, GoldenPhase1Entry> = {};
  for (const seed of GOLDEN_PHASE1_SEEDS) {
    scenarios[String(seed)] = runGoldenPhase1Scenario(seed, GOLDEN_PHASE1_CARS);
  }
  return {
    version: 1,
    scenario: 'phase1-random-gen0',
    trackId: 0,
    scenarios,
  };
}
