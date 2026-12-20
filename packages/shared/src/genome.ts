import { z } from 'zod';
import { SCHEMA_VERSION } from './config.js';
import type { Vec2 } from './units.js';

/**
 * Fixed 92-gene morphology layout matching docs/03-genome.md §2.1–2.6 (schemaVersion = 1).
 * Dormant gene families remain allocated from generation 0 (ADR-009, ADR-012).
 */
export const CHASSIS_VERTEX_COUNT = 8 as const;
export const WHEEL_SLOT_COUNT = 4 as const;
export const PRIMITIVE_SLOT_COUNT = 4 as const;
export const AERO_SLOT_COUNT = 1 as const;
export const THRUSTER_SLOT_COUNT = 2 as const;

export const CHASSIS_ANGLE_OFFSET = 0 as const;
export const CHASSIS_RADIUS_OFFSET = 8 as const;
export const CHASSIS_DENSITY_INDEX = 16 as const;

export const WHEEL_GENE_OFFSET = 17 as const;
export const WHEEL_GENE_STRIDE = 9 as const;
export const WHEEL_LOCAL_ACTIVE = 0 as const;
export const WHEEL_LOCAL_VERTEX = 1 as const;
export const WHEEL_LOCAL_RADIUS = 2 as const;
export const WHEEL_LOCAL_AXLE_ANGLE = 3 as const;
export const WHEEL_LOCAL_DENSITY = 4 as const;
export const WHEEL_LOCAL_SIDES = 5 as const;
export const WHEEL_LOCAL_STIFFNESS_MUL = 6 as const;
export const WHEEL_LOCAL_DAMPING_MUL = 7 as const;
export const WHEEL_LOCAL_FRICTION = 8 as const;

export const PRIMITIVE_GENE_OFFSET = 53 as const;
export const PRIMITIVE_GENE_STRIDE = 6 as const;

export const AERO_GENE_OFFSET = 77 as const;
export const AERO_GENE_STRIDE = 4 as const;

export const POWERTRAIN_GENE_OFFSET = 81 as const;
export const POWERTRAIN_GENE_COUNT = 3 as const;

export const THRUSTER_GENE_OFFSET = 84 as const;
export const THRUSTER_GENE_STRIDE = 4 as const;

export const MORPH_GENE_COUNT = 92 as const;

export const WHEEL_SIDES_VALUES = [0, 5, 6, 7, 8] as const;
export const PRIMITIVE_TYPE_VALUES = [
  'wedge',
  'fin',
  'capsule',
  'hexagon',
  'crescent',
  'spring',
] as const;
export const POWERTRAIN_PRESET_VALUES = ['petrol', 'diesel', 'lpg', 'ev', 'hybrid'] as const;

export type GeneKind = 'continuous' | 'discrete' | 'flag';
export type GeneFamily = 'chassis' | 'wheel' | 'primitive' | 'aero' | 'powertrain' | 'thruster';

export interface GeneSpec {
  readonly index: number;
  readonly name: string;
  readonly family: GeneFamily;
  readonly slot: number;
  readonly kind: GeneKind;
  readonly min: number;
  readonly max: number;
  readonly options?: readonly (string | number)[];
  readonly activeFromPhase: number;
  readonly activeFromEra: 1 | 2 | 3;
}

function buildGeneTable(): readonly GeneSpec[] {
  const table: GeneSpec[] = [];
  const add = (spec: Omit<GeneSpec, 'index'>): void => {
    table.push({ index: table.length, ...spec });
  };

  // 0..7: chassis vertex angle jitter
  for (let i = 0; i < CHASSIS_VERTEX_COUNT; i += 1) {
    add({
      name: `vAngleJitter[${i}]`,
      family: 'chassis',
      slot: i,
      kind: 'continuous',
      min: -0.45,
      max: 0.45,
      activeFromPhase: 1,
      activeFromEra: 1,
    });
  }
  // 8..15: chassis vertex radii (m)
  for (let i = 0; i < CHASSIS_VERTEX_COUNT; i += 1) {
    add({
      name: `vRadius[${i}]`,
      family: 'chassis',
      slot: i,
      kind: 'continuous',
      min: 0.2,
      max: 3.0,
      activeFromPhase: 1,
      activeFromEra: 1,
    });
  }
  // 16: chassis density (kg/m^2)
  add({
    name: 'chassisDensity',
    family: 'chassis',
    slot: 0,
    kind: 'continuous',
    min: 30,
    max: 300,
    activeFromPhase: 1,
    activeFromEra: 1,
  });

  // 17..52: 4 wheel slots x 9 genes
  for (let w = 0; w < WHEEL_SLOT_COUNT; w += 1) {
    add({
      name: `w${w}.active`,
      family: 'wheel',
      slot: w,
      kind: 'flag',
      min: 0,
      max: 1,
      activeFromPhase: 1,
      activeFromEra: 1,
    });
    add({
      name: `w${w}.vertex`,
      family: 'wheel',
      slot: w,
      kind: 'discrete',
      min: 0,
      max: 7,
      options: [0, 1, 2, 3, 4, 5, 6, 7],
      activeFromPhase: 1,
      activeFromEra: 1,
    });
    add({
      name: `w${w}.radius`,
      family: 'wheel',
      slot: w,
      kind: 'continuous',
      min: 0.2,
      max: 1.5,
      activeFromPhase: 1,
      activeFromEra: 1,
    });
    add({
      name: `w${w}.axleAngle`,
      family: 'wheel',
      slot: w,
      kind: 'continuous',
      min: 0,
      max: Math.PI * 2,
      activeFromPhase: 1,
      activeFromEra: 1,
    });
    add({
      name: `w${w}.density`,
      family: 'wheel',
      slot: w,
      kind: 'continuous',
      min: 40,
      max: 150,
      activeFromPhase: 1,
      activeFromEra: 1,
    });
    add({
      name: `w${w}.sides`,
      family: 'wheel',
      slot: w,
      kind: 'discrete',
      min: 0,
      max: WHEEL_SIDES_VALUES.length - 1,
      options: WHEEL_SIDES_VALUES,
      activeFromPhase: 1,
      activeFromEra: 2,
    });
    add({
      name: `w${w}.stiffnessMul`,
      family: 'wheel',
      slot: w,
      kind: 'continuous',
      min: 0.5,
      max: 2.0,
      activeFromPhase: 1,
      activeFromEra: 1,
    });
    add({
      name: `w${w}.dampingMul`,
      family: 'wheel',
      slot: w,
      kind: 'continuous',
      min: 0.3,
      max: 1.4,
      activeFromPhase: 1,
      activeFromEra: 1,
    });
    add({
      name: `w${w}.friction`,
      family: 'wheel',
      slot: w,
      kind: 'continuous',
      min: 0.6,
      max: 1.2,
      activeFromPhase: 1,
      activeFromEra: 1,
    });
  }

  // 53..76: 4 symbolic primitive slots x 6 genes (dormant in Phase 1)
  for (let p = 0; p < PRIMITIVE_SLOT_COUNT; p += 1) {
    add({
      name: `p${p}.active`,
      family: 'primitive',
      slot: p,
      kind: 'flag',
      min: 0,
      max: 1,
      activeFromPhase: 3,
      activeFromEra: 1,
    });
    add({
      name: `p${p}.type`,
      family: 'primitive',
      slot: p,
      kind: 'discrete',
      min: 0,
      max: PRIMITIVE_TYPE_VALUES.length - 1,
      options: PRIMITIVE_TYPE_VALUES,
      activeFromPhase: 3,
      activeFromEra: 1,
    });
    add({
      name: `p${p}.vertex`,
      family: 'primitive',
      slot: p,
      kind: 'discrete',
      min: 0,
      max: 7,
      options: [0, 1, 2, 3, 4, 5, 6, 7],
      activeFromPhase: 3,
      activeFromEra: 1,
    });
    add({
      name: `p${p}.angle`,
      family: 'primitive',
      slot: p,
      kind: 'continuous',
      min: 0,
      max: Math.PI * 2,
      activeFromPhase: 3,
      activeFromEra: 1,
    });
    add({
      name: `p${p}.scale`,
      family: 'primitive',
      slot: p,
      kind: 'continuous',
      min: 0.2,
      max: 1.5,
      activeFromPhase: 3,
      activeFromEra: 1,
    });
    add({
      name: `p${p}.density`,
      family: 'primitive',
      slot: p,
      kind: 'continuous',
      min: 30,
      max: 300,
      activeFromPhase: 3,
      activeFromEra: 1,
    });
  }

  // 77..80: aero wing slot x 4 genes (dormant in Phase 1)
  add({
    name: 'a0.active',
    family: 'aero',
    slot: 0,
    kind: 'flag',
    min: 0,
    max: 1,
    activeFromPhase: 4,
    activeFromEra: 2,
  });
  add({
    name: 'a0.vertex',
    family: 'aero',
    slot: 0,
    kind: 'discrete',
    min: 0,
    max: 7,
    options: [0, 1, 2, 3, 4, 5, 6, 7],
    activeFromPhase: 4,
    activeFromEra: 2,
  });
  add({
    name: 'a0.angle',
    family: 'aero',
    slot: 0,
    kind: 'continuous',
    min: -0.6,
    max: 0.6,
    activeFromPhase: 4,
    activeFromEra: 2,
  });
  add({
    name: 'a0.chord',
    family: 'aero',
    slot: 0,
    kind: 'continuous',
    min: 0.2,
    max: 1.2,
    activeFromPhase: 4,
    activeFromEra: 2,
  });

  // 81..83: powertrain genes (dormant in Phase 1)
  add({
    name: 'pt.preset',
    family: 'powertrain',
    slot: 0,
    kind: 'discrete',
    min: 0,
    max: POWERTRAIN_PRESET_VALUES.length - 1,
    options: POWERTRAIN_PRESET_VALUES,
    activeFromPhase: 4,
    activeFromEra: 1,
  });
  add({
    name: 'pt.tankScale',
    family: 'powertrain',
    slot: 0,
    kind: 'continuous',
    min: 0.6,
    max: 1.4,
    activeFromPhase: 4,
    activeFromEra: 1,
  });
  add({
    name: 'pt.gearRatio',
    family: 'powertrain',
    slot: 0,
    kind: 'continuous',
    min: 0.6,
    max: 1.6,
    activeFromPhase: 4,
    activeFromEra: 1,
  });

  // 84..91: 2 thruster slots x 4 genes (dormant in Phase 1 / Era III)
  for (let t = 0; t < THRUSTER_SLOT_COUNT; t += 1) {
    add({
      name: `t${t}.active`,
      family: 'thruster',
      slot: t,
      kind: 'flag',
      min: 0,
      max: 1,
      activeFromPhase: 7,
      activeFromEra: 3,
    });
    add({
      name: `t${t}.vertex`,
      family: 'thruster',
      slot: t,
      kind: 'discrete',
      min: 0,
      max: 7,
      options: [0, 1, 2, 3, 4, 5, 6, 7],
      activeFromPhase: 7,
      activeFromEra: 3,
    });
    add({
      name: `t${t}.angle`,
      family: 'thruster',
      slot: t,
      kind: 'continuous',
      min: 0,
      max: Math.PI * 2,
      activeFromPhase: 7,
      activeFromEra: 3,
    });
    add({
      name: `t${t}.maxThrustN`,
      family: 'thruster',
      slot: t,
      kind: 'continuous',
      min: 200,
      max: 2000,
      activeFromPhase: 7,
      activeFromEra: 3,
    });
  }

  return table;
}

export const GENE_TABLE: readonly GeneSpec[] = buildGeneTable();

export const CHASSIS_RADIUS_MIN_M = 0.2 as const;
export const CHASSIS_RADIUS_MAX_M = 3.0 as const;
export const CHASSIS_DENSITY_MIN_KG_M2 = 30 as const;
export const CHASSIS_DENSITY_MAX_KG_M2 = 300 as const;
export const WHEEL_RADIUS_MIN_M = 0.2 as const;
export const WHEEL_RADIUS_MAX_M = 1.5 as const;
export const WHEEL_DENSITY_MIN_KG_M2 = 40 as const;
export const WHEEL_DENSITY_MAX_KG_M2 = 150 as const;

export function clamp01(g: number): number {
  if (!Number.isFinite(g)) {
    return 0.5;
  }
  if (g < 0) return 0;
  if (g > 1) return 1;
  return g;
}

export function mapContinuous(g: number, lo: number, hi: number): number {
  return lo + clamp01(g) * (hi - lo);
}

export function unmapContinuous(value: number, lo: number, hi: number): number {
  if (hi <= lo) return 0;
  return clamp01((value - lo) / (hi - lo));
}

export function mapDiscrete(g: number, count: number): number {
  const idx = Math.floor(clamp01(g) * count);
  return idx >= count ? count - 1 : idx;
}

export function mapFlag(g: number): boolean {
  return clamp01(g) > 0.5;
}

export function wheelGeneBase(slot: number): number {
  return WHEEL_GENE_OFFSET + slot * WHEEL_GENE_STRIDE;
}

export function computeChassisPolygonAreaM2(vertices: readonly Vec2[]): number {
  let twiceArea = 0;
  const n = vertices.length;
  for (let i = 0; i < n; i += 1) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    if (a && b) {
      twiceArea += a.x * b.y - b.x * a.y;
    }
  }
  return Math.abs(twiceArea) * 0.5;
}

export interface DecodedWheel {
  readonly slot: number;
  readonly active: boolean;
  readonly vertexIndex: number;
  readonly radiusM: number;
  readonly axleAngleRad: number;
  readonly densityKgM2: number;
  readonly sides: number;
  readonly stiffnessMul: number;
  readonly dampingMul: number;
  readonly friction: number;
  readonly massKg: number;
}

export interface DecodedMorph {
  /** Strictly CCW-ordered polar vertices around the local origin. */
  readonly chassisVertices: readonly Vec2[];
  readonly chassisAreaM2: number;
  readonly chassisDensityKgM2: number;
  readonly chassisMassKg: number;
  readonly wheels: readonly DecodedWheel[];
  readonly activeWheelCount: number;
  readonly totalMassKg: number;
  readonly minPartMassKg: number;
  readonly massRatio: number;
}

export interface TrigProvider {
  readonly sin: (x: number) => number;
  readonly cos: (x: number) => number;
}

export interface DecodeMorphOptions {
  readonly era?: 1 | 2 | 3 | undefined;
}

function geneAt(morph: Float32Array, index: number): number {
  return clamp01(morph[index] ?? 0.5);
}

/**
 * Pure decoder mapping a normalized 92-gene Float32Array into physical
 * chassis and wheel dimensions (docs/03-genome.md §2.1–2.2).
 */
export function decodeMorph(
  morph: Float32Array,
  trig: TrigProvider,
  opts?: DecodeMorphOptions,
): DecodedMorph {
  if (morph.length !== MORPH_GENE_COUNT) {
    throw new RangeError(
      `Expected morph genome length ${String(MORPH_GENE_COUNT)}, got ${String(morph.length)}`,
    );
  }

  const era = opts?.era ?? 1;
  const chassisVertices: Vec2[] = [];
  for (let i = 0; i < CHASSIS_VERTEX_COUNT; i += 1) {
    const gAngle = geneAt(morph, CHASSIS_ANGLE_OFFSET + i);
    const gRadius = geneAt(morph, CHASSIS_RADIUS_OFFSET + i);
    const alpha = (2 * Math.PI * (i + 0.9 * (gAngle - 0.5))) / CHASSIS_VERTEX_COUNT;
    const radius = mapContinuous(gRadius, CHASSIS_RADIUS_MIN_M, CHASSIS_RADIUS_MAX_M);
    chassisVertices.push({
      x: radius * trig.cos(alpha),
      y: radius * trig.sin(alpha),
    });
  }

  const chassisAreaM2 = computeChassisPolygonAreaM2(chassisVertices);
  const chassisDensityKgM2 = mapContinuous(
    geneAt(morph, CHASSIS_DENSITY_INDEX),
    CHASSIS_DENSITY_MIN_KG_M2,
    CHASSIS_DENSITY_MAX_KG_M2,
  );
  const chassisMassKg = chassisAreaM2 * chassisDensityKgM2;

  const wheels: DecodedWheel[] = [];
  let activeWheelCount = 0;
  let totalMassKg = chassisMassKg;
  let minPartMassKg = chassisMassKg;

  for (let w = 0; w < WHEEL_SLOT_COUNT; w += 1) {
    const base = wheelGeneBase(w);
    const active = mapFlag(geneAt(morph, base + WHEEL_LOCAL_ACTIVE));
    const vertexIndex = mapDiscrete(geneAt(morph, base + WHEEL_LOCAL_VERTEX), CHASSIS_VERTEX_COUNT);
    const radiusM = mapContinuous(
      geneAt(morph, base + WHEEL_LOCAL_RADIUS),
      WHEEL_RADIUS_MIN_M,
      WHEEL_RADIUS_MAX_M,
    );
    const axleAngleRad = mapContinuous(
      geneAt(morph, base + WHEEL_LOCAL_AXLE_ANGLE),
      0,
      Math.PI * 2,
    );
    const densityKgM2 = mapContinuous(
      geneAt(morph, base + WHEEL_LOCAL_DENSITY),
      WHEEL_DENSITY_MIN_KG_M2,
      WHEEL_DENSITY_MAX_KG_M2,
    );
    const sidesIdx = mapDiscrete(
      geneAt(morph, base + WHEEL_LOCAL_SIDES),
      WHEEL_SIDES_VALUES.length,
    );
    // Polygonal wheels unlock in Era II (docs/03-genome.md §4).
    const sides = era >= 2 ? (WHEEL_SIDES_VALUES[sidesIdx] ?? 0) : 0;
    const stiffnessMul = mapContinuous(geneAt(morph, base + WHEEL_LOCAL_STIFFNESS_MUL), 0.5, 2.0);
    const dampingMul = mapContinuous(geneAt(morph, base + WHEEL_LOCAL_DAMPING_MUL), 0.3, 1.4);
    const friction = mapContinuous(geneAt(morph, base + WHEEL_LOCAL_FRICTION), 0.6, 1.2);
    const massKg = Math.PI * radiusM * radiusM * densityKgM2;

    if (active) {
      activeWheelCount += 1;
      totalMassKg += massKg;
      if (massKg < minPartMassKg) {
        minPartMassKg = massKg;
      }
    }

    wheels.push({
      slot: w,
      active,
      vertexIndex,
      radiusM,
      axleAngleRad,
      densityKgM2,
      sides,
      stiffnessMul,
      dampingMul,
      friction,
      massKg,
    });
  }

  const massRatio = minPartMassKg > 0 ? totalMassKg / minPartMassKg : Infinity;

  return {
    chassisVertices,
    chassisAreaM2,
    chassisDensityKgM2,
    chassisMassKg,
    wheels,
    activeWheelCount,
    totalMassKg,
    minPartMassKg,
    massRatio,
  };
}

export const BrainNodeGeneSchema = z.object({
  id: z.number().int().nonnegative(),
  kind: z.enum(['input', 'hidden', 'output']),
  act: z.enum(['tanh', 'sigmoid', 'relu', 'linear']).optional(),
});

export const BrainConnGeneSchema = z.object({
  innov: z.number().int().nonnegative(),
  from: z.number().int().nonnegative(),
  to: z.number().int().nonnegative(),
  w: z.number().finite(),
  enabled: z.boolean(),
});

export const BrainGenomeSchema = z.object({
  nodes: z.array(BrainNodeGeneSchema),
  conns: z.array(BrainConnGeneSchema),
});

export type BrainNodeGene = z.infer<typeof BrainNodeGeneSchema>;
export type BrainConnGene = z.infer<typeof BrainConnGeneSchema>;
export type BrainGenome = z.infer<typeof BrainGenomeSchema>;

export const GenomeMetaSchema = z.object({
  id: z.string().min(1),
  parentIds: z.array(z.string()),
  birthGeneration: z.number().int().nonnegative(),
  morphAge: z.number().int().nonnegative(),
  speciesId: z.number().int().nonnegative(),
  schemaVersion: z.literal(SCHEMA_VERSION),
});

export type GenomeMeta = z.infer<typeof GenomeMetaSchema>;

export const GenomeJsonSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: z.string().min(1),
  parentIds: z.array(z.string()),
  birthGeneration: z.number().int().nonnegative(),
  morphAge: z.number().int().nonnegative(),
  speciesId: z.number().int().nonnegative(),
  morph: z.object({
    encoding: z.literal('f32-base64'),
    length: z.literal(MORPH_GENE_COUNT),
    data: z.string().min(1),
  }),
  brain: BrainGenomeSchema.nullable(),
});

export type GenomeJson = z.infer<typeof GenomeJsonSchema>;

export interface Genome {
  readonly meta: GenomeMeta;
  readonly morph: Float32Array;
  readonly brain: BrainGenome | null;
}
