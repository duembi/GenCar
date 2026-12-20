import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SCHEMA_VERSION,
  RunManifestSchema,
  parseSimConfig,
  type RunManifest,
} from '@evodrive/shared';
import {
  createCarRng,
  createEvoRng,
  createInitRng,
  createTrackRng,
  createWindRng,
} from '@evodrive/sim-core';

export const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));

/**
 * Computes a deterministic SHA-256 digest over all five named sim-core PRNG
 * streams for a given run seed.
 */
export function computeRngDigest(seed: number, samplesPerStream = 256): string {
  const streams = [
    createTrackRng(seed, 0),
    createWindRng(seed, 0),
    createInitRng(seed),
    createEvoRng(seed, 0),
    createCarRng(seed, 0, 0),
  ];

  // 4 bytes uint32 + 8 bytes float64 + 8 bytes gaussian per sample per stream
  const buffer = new ArrayBuffer(streams.length * samplesPerStream * 20);
  const view = new DataView(buffer);
  let byteOffset = 0;

  for (const rng of streams) {
    for (let i = 0; i < samplesPerStream; i += 1) {
      view.setUint32(byteOffset, rng.nextUint32(), true);
      byteOffset += 4;
      view.setFloat64(byteOffset, rng.nextFloat(), true);
      byteOffset += 8;
      view.setFloat64(byteOffset, rng.nextGaussian(), true);
      byteOffset += 8;
    }
  }

  return createHash('sha256').update(new Uint8Array(buffer)).digest('hex');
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

export interface RunHelloOptions {
  readonly seed: number;
  readonly repoRoot?: string;
}

export interface RunHelloResult {
  readonly manifestPath: string;
  readonly manifest: RunManifest;
}

export function runHello(options: RunHelloOptions): RunHelloResult {
  const { seed } = options;
  if (!Number.isInteger(seed) || seed < 0) {
    throw new RangeError(`--seed must be a non-negative integer, got ${String(seed)}`);
  }

  const root = options.repoRoot ?? REPO_ROOT;
  const startedAt = new Date().toISOString();

  const configPath = resolve(root, 'config/sim.default.json');
  const rawConfig = JSON.parse(readFileSync(configPath, 'utf8')) as unknown;
  const config = parseSimConfig(rawConfig);

  const rngDigest = computeRngDigest(seed);
  const gitHash = readGitHash(root);
  const finishedAt = new Date().toISOString();

  const manifest = RunManifestSchema.parse({
    expId: 'hello',
    seed,
    schemaVersion: SCHEMA_VERSION,
    gitHash,
    config,
    modelHashes: {},
    rngDigest,
    startedAt,
    finishedAt,
  });

  const outDir = resolve(root, 'runs', 'hello', String(seed));
  mkdirSync(outDir, { recursive: true });
  const manifestPath = resolve(outDir, 'manifest.json');
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return { manifestPath, manifest };
}
