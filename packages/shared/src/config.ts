import { z } from 'zod';

/** Current genome & manifest schema version (AGENTS.md §2.5, docs/11-data-formats.md). */
export const SCHEMA_VERSION = 1 as const;

export const Vec2Schema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

export const TrackConfigSchema = z.object({
  startFlatLengthM: z.number().finite().positive(),
  spawnXM: z.number().finite().nonnegative(),
  spawnHeightOffsetM: z.number().finite().positive(),
  segmentLengthM: z.number().finite().positive(),
  totalLengthM: z.number().finite().positive(),
  difficultyScaleM: z.number().finite().positive(),
  arCoeff: z.number().finite().min(0).max(1),
  sigmaBaseRad: z.number().finite().nonnegative(),
  sigmaMaxAddRad: z.number().finite().nonnegative(),
  maxAngleBaseRad: z.number().finite().positive(),
  maxAngleMaxAddRad: z.number().finite().nonnegative(),
  lookaheadDistancesM: z.tuple([
    z.number().finite().positive(),
    z.number().finite().positive(),
    z.number().finite().positive(),
    z.number().finite().positive(),
    z.number().finite().positive(),
  ]),
});

export type TrackConfig = z.infer<typeof TrackConfigSchema>;

export const VehicleConfigSchema = z.object({
  controlPeriodSteps: z.number().int().positive(),
  autoClimbAngleRad: z
    .number()
    .finite()
    .positive()
    .max(Math.PI / 2),
  autoTargetWheelSpeedRadPerSec: z.number().finite().positive(),
  baseSuspensionFreqHz: z.number().finite().positive(),
  baseSuspensionDampingRatio: z.number().finite().nonnegative(),
  minChassisAreaM2: z.number().finite().positive(),
  maxMassRatio: z.number().finite().positive(),
  groundRayLengthM: z.number().finite().positive(),
});

export type VehicleConfig = z.infer<typeof VehicleConfigSchema>;

export const EliminationConfigSchema = z.object({
  flippedDotThreshold: z.number().finite().min(-1).max(1),
  flippedDurationS: z.number().finite().positive(),
  stuckWindowS: z.number().finite().positive(),
  stuckMinAdvanceM: z.number().finite().nonnegative(),
  fellYM: z.number().finite(),
  timeoutS: z.number().finite().positive(),
});

export type EliminationConfig = z.infer<typeof EliminationConfigSchema>;

export const ObservationConfigSchema = z.object({
  speedNormMps: z.number().finite().positive(),
  angularVelNormRadPerSec: z.number().finite().positive(),
  groundDistNormM: z.number().finite().positive(),
  windNormMps: z.number().finite().positive(),
});

export type ObservationConfig = z.infer<typeof ObservationConfigSchema>;

export const SimConfigSchema = z.object({
  dt: z.number().finite().positive(),
  gravity: Vec2Schema,
  velocityIterations: z.number().int().positive(),
  positionIterations: z.number().int().positive(),
  allowSleep: z.boolean(),
  trackFriction: z.number().finite().nonnegative(),
  trackRestitution: z.number().finite().min(0).max(1),
  maxSpeedMps: z.number().finite().positive(),
  track: TrackConfigSchema,
  vehicle: VehicleConfigSchema,
  elimination: EliminationConfigSchema,
  observation: ObservationConfigSchema,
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
  distancesDigest: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime(),
});

export type RunManifest = z.infer<typeof RunManifestSchema>;

export function parseSimConfig(raw: unknown): SimConfig {
  return SimConfigSchema.parse(raw);
}

export type SimConfigOverrides = Partial<
  Omit<SimConfig, 'gravity' | 'track' | 'vehicle' | 'elimination' | 'observation'>
> & {
  gravity?: Partial<SimConfig['gravity']> | undefined;
  track?: Partial<TrackConfig> | undefined;
  vehicle?: Partial<VehicleConfig> | undefined;
  elimination?: Partial<EliminationConfig> | undefined;
  observation?: Partial<ObservationConfig> | undefined;
};

export function mergeSimConfig(base: SimConfig, overrides: SimConfigOverrides): SimConfig {
  return SimConfigSchema.parse({
    ...base,
    ...overrides,
    gravity: overrides.gravity ? { ...base.gravity, ...overrides.gravity } : base.gravity,
    track: overrides.track ? { ...base.track, ...overrides.track } : base.track,
    vehicle: overrides.vehicle ? { ...base.vehicle, ...overrides.vehicle } : base.vehicle,
    elimination: overrides.elimination
      ? { ...base.elimination, ...overrides.elimination }
      : base.elimination,
    observation: overrides.observation
      ? { ...base.observation, ...overrides.observation }
      : base.observation,
  });
}
