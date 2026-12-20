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
  });

  it('merges partial overrides and re-validates', () => {
    const base = loadDefaultSimConfig();
    const moon = mergeSimConfig(base, { gravity: { x: 0, y: -1.62 } });
    expect(moon.gravity).toEqual({ x: 0, y: -1.62 });
    expect(moon.dt).toBe(base.dt);
  });

  it('rejects non-positive dt, zero iterations, or negative maxSpeedMps', () => {
    const base = loadDefaultSimConfig();
    expect(SimConfigSchema.safeParse({ ...base, dt: 0 }).success).toBe(false);
    expect(SimConfigSchema.safeParse({ ...base, velocityIterations: 0 }).success).toBe(false);
    expect(SimConfigSchema.safeParse({ ...base, maxSpeedMps: -10 }).success).toBe(false);
    expect(SimConfigSchema.safeParse({ ...base, trackRestitution: 1.5 }).success).toBe(false);
  });

  it('validates a well-formed RunManifest', () => {
    const base = loadDefaultSimConfig();
    const manifest = RunManifestSchema.parse({
      expId: 'hello',
      seed: 7,
      schemaVersion: SCHEMA_VERSION,
      gitHash: '0000000',
      config: base,
      modelHashes: {},
      rngDigest: 'a'.repeat(64),
      startedAt: '2026-12-20T00:00:00.000Z',
      finishedAt: '2026-12-20T00:00:00.010Z',
    });
    expect(manifest.seed).toBe(7);
    expect(manifest.schemaVersion).toBe(1);
  });
});
