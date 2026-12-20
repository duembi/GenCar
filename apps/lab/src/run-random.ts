import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { randomGenome } from '@evodrive/evo';
import { WorkerPool, createNodeWorkerFactory, defaultWorkerCount } from '@evodrive/runner';
import {
  ELIMINATION_CAUSES,
  RunManifestSchema,
  SCHEMA_VERSION,
  parseSimConfig,
  type CarStats,
  type EliminationCause,
  type GenerationSummaryLine,
  type RunManifest,
} from '@evodrive/shared';
import { createInitRng } from '@evodrive/sim-core';
import { REPO_ROOT, computeRngDigest } from './hello.js';

export function computeDistancesDigest(results: readonly CarStats[]): string {
  const buf = new Float64Array(results.length);
  for (let i = 0; i < results.length; i += 1) {
    buf[i] = results[i]?.maxDistanceM ?? Number.NaN;
  }
  return createHash('sha256')
    .update(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength))
    .digest('hex');
}

function readGitHash(cwd: string): string {
  try {
    const out = execSync('git rev-parse --short HEAD', {
      cwd,
      stdio: ['ignore', 'pipe', 'ignore'],
      encoding: 'utf8',
    }).trim();
    return out.length > 0 ? out : 'uncommitted';
  } catch {
    return 'uncommitted';
  }
}

export interface RunRandomOptions {
  readonly cars: number;
  readonly seed: number;
  readonly workers?: number | undefined;
  readonly trackId?: number | undefined;
  readonly repoRoot?: string | undefined;
}

export interface RunRandomResult {
  readonly manifestPath: string;
  readonly generationsPath: string;
  readonly manifest: RunManifest;
  readonly summary: GenerationSummaryLine;
  readonly distancesDigest: string;
  readonly workers: number;
}

export async function runRandomGeneration(options: RunRandomOptions): Promise<RunRandomResult> {
  const { cars, seed } = options;
  if (!Number.isInteger(cars) || cars < 1) {
    throw new RangeError(`--cars must be a positive integer, got ${String(cars)}`);
  }
  if (!Number.isInteger(seed) || seed < 0) {
    throw new RangeError(`--seed must be a non-negative integer, got ${String(seed)}`);
  }

  const workers = options.workers ?? defaultWorkerCount(cpus().length);
  if (!Number.isInteger(workers) || workers < 1) {
    throw new RangeError(`--workers must be a positive integer, got ${String(workers)}`);
  }

  const trackId = options.trackId ?? 0;
  const root = options.repoRoot ?? REPO_ROOT;
  const startedAt = new Date().toISOString();

  const configPath = resolve(root, 'config/sim.default.json');
  const rawConfig = JSON.parse(readFileSync(configPath, 'utf8')) as unknown;
  const config = parseSimConfig(rawConfig);

  const initRng = createInitRng(seed);
  const genomes = Array.from({ length: cars }, (_, i) =>
    randomGenome(initRng, config.vehicle, 0, i),
  );

  const pool = new WorkerPool(createNodeWorkerFactory(), workers);
  let simSteps = 0;
  let results: readonly CarStats[] = [];
  const t0 = performance.now();
  try {
    await pool.init(config, seed, trackId);
    const genRes = await pool.runGeneration(0, genomes, { speed: { kind: 'unlimited' } });
    simSteps = genRes.simSteps;
    results = genRes.results;
  } finally {
    await pool.dispose();
  }
  const wallMs = performance.now() - t0;

  const distancesDigest = computeDistancesDigest(results);
  const sortedDists = results.map((r) => r.maxDistanceM).sort((a, b) => b - a);
  const best = sortedDists[0] ?? 0;
  const top10Slice = sortedDists.slice(0, Math.min(10, sortedDists.length));
  const top10 = top10Slice.reduce((acc, v) => acc + v, 0) / Math.max(1, top10Slice.length);
  const mean = sortedDists.reduce((acc, v) => acc + v, 0) / Math.max(1, sortedDists.length);
  const mid = Math.floor(sortedDists.length / 2);
  const median =
    sortedDists.length === 0
      ? 0
      : sortedDists.length % 2 === 1
        ? (sortedDists[mid] ?? 0)
        : ((sortedDists[mid - 1] ?? 0) + (sortedDists[mid] ?? 0)) * 0.5;

  const causes: Record<EliminationCause, number> = {
    flipped: 0,
    stuck: 0,
    energy: 0,
    mechanical: 0,
    fell: 0,
    timeout: 0,
    finished: 0,
    physics_error: 0,
  };
  for (const r of results) {
    if (ELIMINATION_CAUSES.includes(r.cause)) {
      causes[r.cause] += 1;
    }
  }

  const summary: GenerationSummaryLine = {
    gen: 0,
    simSteps,
    wallMs: Math.round(wallMs),
    dist: { best, top10, mean, median },
    species: [{ id: 0, size: results.length, best }],
    diversity: { meanDMorph: null },
    causes,
    efficiency: { meanMPerKJ: null },
    pdm: { failureRate: null, modelVersion: null },
    surrogate: { enabled: false, spearman: null },
    era: 1,
  };

  const finishedAt = new Date().toISOString();
  const manifest = RunManifestSchema.parse({
    expId: 'run-random',
    seed,
    schemaVersion: SCHEMA_VERSION,
    gitHash: readGitHash(root),
    config,
    modelHashes: {},
    rngDigest: computeRngDigest(seed),
    distancesDigest,
    startedAt,
    finishedAt,
  });

  const outDir = resolve(root, 'runs', 'run-random', String(seed));
  mkdirSync(outDir, { recursive: true });
  const manifestPath = resolve(outDir, 'manifest.json');
  const generationsPath = resolve(outDir, 'generations.jsonl');
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  writeFileSync(generationsPath, `${JSON.stringify(summary)}\n`, 'utf8');

  return {
    manifestPath,
    generationsPath,
    manifest,
    summary,
    distancesDigest,
    workers,
  };
}
