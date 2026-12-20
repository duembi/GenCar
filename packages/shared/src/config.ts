import { z } from 'zod';

/** Current genome & manifest schema version (AGENTS.md §2.5, docs/11-data-formats.md). */
export const SCHEMA_VERSION = 1 as const;

export const Vec2Schema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

export const SimConfigSchema = z.object({
  dt: z.number().finite().positive(),
  gravity: Vec2Schema,
  velocityIterations: z.number().int().positive(),
  positionIterations: z.number().int().positive(),
  allowSleep: z.boolean(),
  trackFriction: z.number().finite().nonnegative(),
  trackRestitution: z.number().finite().min(0).max(1),
  maxSpeedMps: z.number().finite().positive(),
});

export type SimConfig = z.infer<typeof SimConfigSchema>;

export const RunManifestSchema = z.object({
  expId: z.string().min(1),
  seed: z.number().int().nonnegative(),
  schemaVersion: z.number().int().positive(),
  gitHash: z.string().min(1),
  config: SimConfigSchema,
  modelHashes: z.record(z.string(), z.string()),
  rngDigest: z.string().regex(/^[0-9a-f]{64}$/),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime(),
});

export type RunManifest = z.infer<typeof RunManifestSchema>;

export function parseSimConfig(raw: unknown): SimConfig {
  return SimConfigSchema.parse(raw);
}

export function mergeSimConfig(base: SimConfig, overrides: Partial<SimConfig>): SimConfig {
  return SimConfigSchema.parse({
    ...base,
    ...overrides,
    gravity: overrides.gravity ? { ...base.gravity, ...overrides.gravity } : base.gravity,
  });
}
