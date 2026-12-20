import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  SCHEMA_VERSION,
  SimConfigSchema,
  RunManifestSchema,
  mergeSimConfig,
  parseSimConfig,
} from '../src/index.js';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

function loadDefaultSimConfig() {
  const raw = JSON.parse(
    readFileSync(resolve(repoRoot, 'config/sim.default.json'), 'utf8'),
  ) as unknown;
  return parseSimConfig(raw);
}

describe('SimConfigSchema and config/sim.default.json', () => {
  it('validates config/sim.default.json with expected SI defaults', () => {
    const parsed = loadDefaultSimConfig();
    expect(parsed.dt).toBeCloseTo(1 / 60, 12);
    expect(parsed.gravity).toEqual({ x: 0, y: -9.81 });
    expect(parsed.velocityIterations).toBe(8);
    expect(parsed.positionIterations).toBe(3);
    expect(parsed.allowSleep).toBe(false);
    expect(parsed.trackFriction).toBe(0.9);
    expect(parsed.trackRestitution).toBe(0);
    expect(parsed.maxSpeedMps).toBe(80);
    expect(parsed.track.totalLengthM).toBe(3000);
    expect(parsed.track.lookaheadDistancesM).toEqual([2, 4, 6, 8, 10]);
    expect(parsed.vehicle.controlPeriodSteps).toBe(3);
    expect(parsed.vehicle.maxMassRatio).toBe(10);
    expect(parsed.elimination.flippedDurationS).toBe(2);
    expect(parsed.elimination.stuckWindowS).toBe(4);
    expect(parsed.elimination.timeoutS).toBe(90);
    expect(parsed.observation.speedNormMps).toBe(30);
  });

  it('merges nested partial overrides and re-validates', () => {
    const base = loadDefaultSimConfig();
    const moon = mergeSimConfig(base, {
      gravity: { y: -1.62 },
      track: { totalLengthM: 1200 },
    });
    expect(moon.gravity).toEqual({ x: 0, y: -1.62 });
    expect(moon.track.totalLengthM).toBe(1200);
    expect(moon.track.segmentLengthM).toBe(base.track.segmentLengthM);
    expect(moon.dt).toBe(base.dt);
  });

  it('rejects non-positive dt, zero iterations, or negative maxSpeedMps', () => {
    const base = loadDefaultSimConfig();
    expect(SimConfigSchema.safeParse({ ...base, dt: 0 }).success).toBe(false);
    expect(SimConfigSchema.safeParse({ ...base, velocityIterations: 0 }).success).toBe(false);
    expect(SimConfigSchema.safeParse({ ...base, maxSpeedMps: -10 }).success).toBe(false);
    expect(SimConfigSchema.safeParse({ ...base, trackRestitution: 1.5 }).success).toBe(false);
    expect(
      SimConfigSchema.safeParse({ ...base, vehicle: { ...base.vehicle, maxMassRatio: 0 } }).success,
    ).toBe(false);
  });

  it('validates a well-formed RunManifest with optional distancesDigest', () => {
    const base = loadDefaultSimConfig();
    const manifest = RunManifestSchema.parse({
      expId: 'run-random',
      seed: 7,
      schemaVersion: SCHEMA_VERSION,
      gitHash: '0000000',
      config: base,
      modelHashes: {},
      rngDigest: 'a'.repeat(64),
      distancesDigest: 'b'.repeat(64),
      startedAt: '2026-12-20T00:00:00.000Z',
      finishedAt: '2026-12-20T00:00:00.010Z',
    });
    expect(manifest.seed).toBe(7);
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.distancesDigest).toBe('b'.repeat(64));
  });
});
