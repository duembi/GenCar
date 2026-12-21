import {
  CHASSIS_ANGLE_OFFSET,
  CHASSIS_DENSITY_INDEX,
  CHASSIS_DENSITY_MAX_KG_M2,
  CHASSIS_DENSITY_MIN_KG_M2,
  CHASSIS_RADIUS_MAX_M,
  CHASSIS_RADIUS_MIN_M,
  CHASSIS_RADIUS_OFFSET,
  CHASSIS_VERTEX_COUNT,
  MORPH_GENE_COUNT,
  WHEEL_DENSITY_MAX_KG_M2,
  WHEEL_DENSITY_MIN_KG_M2,
  WHEEL_LOCAL_ACTIVE,
  WHEEL_LOCAL_DENSITY,
  WHEEL_LOCAL_RADIUS,
  WHEEL_RADIUS_MAX_M,
  WHEEL_RADIUS_MIN_M,
  WHEEL_SLOT_COUNT,
  clamp01,
  mapContinuous,
  unmapContinuous,
  wheelGeneBase,
  type VehicleConfig,
} from '@evodrive/shared';
import { detCos, detSin } from '@evodrive/sim-core';

export type RepairConfig = Pick<VehicleConfig, 'minChassisAreaM2' | 'maxMassRatio'>;

const MAX_REPAIR_ITERATIONS = 80;
const AREA_SAFETY_MARGIN = 1.01;
const RATIO_SAFETY_FACTOR = 0.985;
const TWO_PI_OVER_N = (2 * Math.PI) / CHASSIS_VERTEX_COUNT;

// Reusable scratch arrays for zero-allocation area/mass computation inside repairMorph.
const SCRATCH_X = new Float64Array(CHASSIS_VERTEX_COUNT);
const SCRATCH_Y = new Float64Array(CHASSIS_VERTEX_COUNT);
const SCRATCH_WHEEL_MASS = new Float64Array(WHEEL_SLOT_COUNT);
const SCRATCH_WHEEL_RADIUS = new Float64Array(WHEEL_SLOT_COUNT);
const SCRATCH_WHEEL_DENSITY = new Float64Array(WHEEL_SLOT_COUNT);
const SCRATCH_WHEEL_ACTIVE = new Uint8Array(WHEEL_SLOT_COUNT);

function computeChassisArea(out: Float32Array): number {
  for (let i = 0; i < CHASSIS_VERTEX_COUNT; i += 1) {
    const gAngle = out[CHASSIS_ANGLE_OFFSET + i] ?? 0.5;
    const gRadius = out[CHASSIS_RADIUS_OFFSET + i] ?? 0.5;
    const alpha = TWO_PI_OVER_N * (i + 0.9 * (gAngle - 0.5));
    const radius = mapContinuous(gRadius, CHASSIS_RADIUS_MIN_M, CHASSIS_RADIUS_MAX_M);
    SCRATCH_X[i] = radius * detCos(alpha);
    SCRATCH_Y[i] = radius * detSin(alpha);
  }
  let twiceArea = 0;
  for (let i = 0; i < CHASSIS_VERTEX_COUNT; i += 1) {
    const next = (i + 1) % CHASSIS_VERTEX_COUNT;
    twiceArea +=
      (SCRATCH_X[i] ?? 0) * (SCRATCH_Y[next] ?? 0) - (SCRATCH_X[next] ?? 0) * (SCRATCH_Y[i] ?? 0);
  }
  return Math.abs(twiceArea) * 0.5;
}

function scaleChassisRadii(out: Float32Array, scale: number): boolean {
  let changed = false;
  for (let i = 0; i < CHASSIS_VERTEX_COUNT; i += 1) {
    const idx = CHASSIS_RADIUS_OFFSET + i;
    const prev = out[idx] ?? 0.5;
    const currentR = mapContinuous(prev, CHASSIS_RADIUS_MIN_M, CHASSIS_RADIUS_MAX_M);
    const nextR = Math.min(CHASSIS_RADIUS_MAX_M, Math.max(CHASSIS_RADIUS_MIN_M, currentR * scale));
    const next = Math.fround(unmapContinuous(nextR, CHASSIS_RADIUS_MIN_M, CHASSIS_RADIUS_MAX_M));
    if (next !== prev) {
      out[idx] = next;
      changed = true;
    }
  }
  return changed;
}

function ensureMinChassisArea(out: Float32Array, minAreaM2: number): number {
  let area = computeChassisArea(out);
  for (let iter = 0; iter < 12 && area < minAreaM2; iter += 1) {
    const targetArea = minAreaM2 * AREA_SAFETY_MARGIN;
    const scale = Math.sqrt(targetArea / Math.max(area, 1e-6));
    if (!scaleChassisRadii(out, Math.max(scale, 1.02))) {
      break;
    }
    area = computeChassisArea(out);
  }
  return area;
}

interface MassSummary {
  chassisAreaM2: number;
  chassisDensity: number;
  chassisMass: number;
  totalMass: number;
  minPartMass: number;
  massRatio: number;
  heaviestIsChassis: boolean;
  heaviestWheelSlot: number;
  heaviestMass: number;
  lightestIsChassis: boolean;
  lightestWheelSlot: number;
  lightestMass: number;
}

function measureMasses(out: Float32Array): MassSummary {
  const chassisAreaM2 = computeChassisArea(out);
  const chassisDensity = mapContinuous(
    out[CHASSIS_DENSITY_INDEX] ?? 0.5,
    CHASSIS_DENSITY_MIN_KG_M2,
    CHASSIS_DENSITY_MAX_KG_M2,
  );
  const chassisMass = chassisAreaM2 * chassisDensity;
  let totalMass = chassisMass;
  let heaviestIsChassis = true;
  let heaviestWheelSlot = -1;
  let heaviestMass = chassisMass;
  let lightestIsChassis = true;
  let lightestWheelSlot = -1;
  let lightestMass = chassisMass;

  for (let w = 0; w < WHEEL_SLOT_COUNT; w += 1) {
    const base = wheelGeneBase(w);
    const active = (out[base + WHEEL_LOCAL_ACTIVE] ?? 0) > 0.5;
    SCRATCH_WHEEL_ACTIVE[w] = active ? 1 : 0;
    if (!active) continue;

    const r = mapContinuous(
      out[base + WHEEL_LOCAL_RADIUS] ?? 0.5,
      WHEEL_RADIUS_MIN_M,
      WHEEL_RADIUS_MAX_M,
    );
    const d = mapContinuous(
      out[base + WHEEL_LOCAL_DENSITY] ?? 0.5,
      WHEEL_DENSITY_MIN_KG_M2,
      WHEEL_DENSITY_MAX_KG_M2,
    );
    const m = Math.PI * r * r * d;
    SCRATCH_WHEEL_RADIUS[w] = r;
    SCRATCH_WHEEL_DENSITY[w] = d;
    SCRATCH_WHEEL_MASS[w] = m;
    totalMass += m;

    if (m > heaviestMass) {
      heaviestMass = m;
      heaviestIsChassis = false;
      heaviestWheelSlot = w;
    }
    if (m < lightestMass) {
      lightestMass = m;
      lightestIsChassis = false;
      lightestWheelSlot = w;
    }
  }

  return {
    chassisAreaM2,
    chassisDensity,
    chassisMass,
    totalMass,
    minPartMass: lightestMass,
    massRatio: lightestMass > 0 ? totalMass / lightestMass : Infinity,
    heaviestIsChassis,
    heaviestWheelSlot,
    heaviestMass,
    lightestIsChassis,
    lightestWheelSlot,
    lightestMass,
  };
}

/**
 * Deterministic, idempotent morphology repair (docs/03-genome.md §3, ADR-013):
 * 1. Replace non-finite entries with 0.5 and clamp all genes to [0, 1].
 * 2. Ensure at least one wheel slot is active (activate slot 0 if none).
 * 3. Scale chassis radii up proportionally if area < minChassisAreaM2.
 * 4. Enforce totalMass / minPartMass <= maxMassRatio by adjusting the heaviest
 *    and lightest active parts (density first, then radius within bounds).
 */
export function repairMorph(input: Float32Array, cfg: RepairConfig): Float32Array {
  if (input.length !== MORPH_GENE_COUNT) {
    throw new RangeError(
      `Expected morph genome length ${String(MORPH_GENE_COUNT)}, got ${String(input.length)}`,
    );
  }

  const out = new Float32Array(MORPH_GENE_COUNT);
  for (let i = 0; i < MORPH_GENE_COUNT; i += 1) {
    out[i] = clamp01(input[i] ?? 0.5);
  }

  // Rule 2: at least one active wheel
  let hasActiveWheel = false;
  for (let w = 0; w < WHEEL_SLOT_COUNT; w += 1) {
    if ((out[wheelGeneBase(w) + WHEEL_LOCAL_ACTIVE] ?? 0) > 0.5) {
      hasActiveWheel = true;
      break;
    }
  }
  if (!hasActiveWheel) {
    out[wheelGeneBase(0) + WHEEL_LOCAL_ACTIVE] = 1.0;
  }

  // Rule 3: minimum chassis area
  ensureMinChassisArea(out, cfg.minChassisAreaM2);

  // Rule 4: total mass / lightest part mass <= maxMassRatio
  const targetRatio = cfg.maxMassRatio * RATIO_SAFETY_FACTOR;
  for (let iter = 0; iter < MAX_REPAIR_ITERATIONS; iter += 1) {
    const m = measureMasses(out);
    if (m.massRatio <= cfg.maxMassRatio) {
      break;
    }

    const otherMass = m.totalMass - m.heaviestMass;
    const maxAllowedHeaviestMass = Math.max(
      m.lightestMass,
      targetRatio * m.lightestMass - otherMass,
    );
    let changed = false;

    // Step 4a: lower heaviest part's density (then radius if density already at 0)
    if (m.heaviestIsChassis) {
      const prevD = out[CHASSIS_DENSITY_INDEX] ?? 0.5;
      if (prevD > 0) {
        const targetD = maxAllowedHeaviestMass / Math.max(m.chassisAreaM2, 1e-6);
        const nextD = Math.fround(
          Math.max(
            0,
            Math.min(
              prevD - 1e-3,
              unmapContinuous(targetD, CHASSIS_DENSITY_MIN_KG_M2, CHASSIS_DENSITY_MAX_KG_M2),
            ),
          ),
        );
        if (nextD < prevD) {
          out[CHASSIS_DENSITY_INDEX] = nextD;
          changed = true;
        }
      } else if (m.chassisAreaM2 > cfg.minChassisAreaM2 * AREA_SAFETY_MARGIN) {
        const shrinkFactor = Math.max(
          0.85,
          Math.sqrt((cfg.minChassisAreaM2 * AREA_SAFETY_MARGIN) / Math.max(m.chassisAreaM2, 1e-6)),
        );
        if (scaleChassisRadii(out, shrinkFactor)) {
          ensureMinChassisArea(out, cfg.minChassisAreaM2);
          changed = true;
        }
      }
    } else if (m.heaviestWheelSlot >= 0) {
      const wSlot = m.heaviestWheelSlot;
      const wBase = wheelGeneBase(wSlot);
      const prevD = out[wBase + WHEEL_LOCAL_DENSITY] ?? 0.5;
      const wRadius = SCRATCH_WHEEL_RADIUS[wSlot] ?? WHEEL_RADIUS_MIN_M;
      const wDensity = SCRATCH_WHEEL_DENSITY[wSlot] ?? WHEEL_DENSITY_MIN_KG_M2;
      if (prevD > 0) {
        const area = Math.PI * wRadius * wRadius;
        const targetD = maxAllowedHeaviestMass / Math.max(area, 1e-6);
        const nextD = Math.fround(
          Math.max(
            0,
            Math.min(
              prevD - 1e-3,
              unmapContinuous(targetD, WHEEL_DENSITY_MIN_KG_M2, WHEEL_DENSITY_MAX_KG_M2),
            ),
          ),
        );
        if (nextD < prevD) {
          out[wBase + WHEEL_LOCAL_DENSITY] = nextD;
          changed = true;
        }
      } else {
        const prevR = out[wBase + WHEEL_LOCAL_RADIUS] ?? 0.5;
        if (prevR > 0) {
          const targetR = Math.sqrt(Math.max(0.01, maxAllowedHeaviestMass) / (Math.PI * wDensity));
          const nextR = Math.fround(
            Math.max(
              0,
              Math.min(
                prevR - 0.02,
                unmapContinuous(targetR, WHEEL_RADIUS_MIN_M, WHEEL_RADIUS_MAX_M),
              ),
            ),
          );
          if (nextR < prevR) {
            out[wBase + WHEEL_LOCAL_RADIUS] = nextR;
            changed = true;
          }
        }
      }
    }

    const afterHeavy = measureMasses(out);
    if (afterHeavy.massRatio <= cfg.maxMassRatio) {
      break;
    }

    // Step 4b: raise lightest part's density (then radius if density already at 1)
    const neededMass = afterHeavy.totalMass / targetRatio;
    if (afterHeavy.lightestIsChassis) {
      const prevD = out[CHASSIS_DENSITY_INDEX] ?? 0.5;
      if (prevD < 1) {
        const targetD = Math.min(
          CHASSIS_DENSITY_MAX_KG_M2,
          Math.max(
            afterHeavy.chassisDensity,
            neededMass / Math.max(afterHeavy.chassisAreaM2, 1e-6),
          ),
        );
        const nextD = Math.fround(
          Math.min(
            1,
            Math.max(
              prevD + 1e-3,
              unmapContinuous(targetD, CHASSIS_DENSITY_MIN_KG_M2, CHASSIS_DENSITY_MAX_KG_M2),
            ),
          ),
        );
        if (nextD > prevD) {
          out[CHASSIS_DENSITY_INDEX] = nextD;
          changed = true;
        }
      } else {
        const scaleUp = Math.min(
          1.2,
          Math.sqrt(neededMass / Math.max(afterHeavy.chassisMass, 1e-6)),
        );
        if (scaleChassisRadii(out, Math.max(scaleUp, 1.03))) {
          changed = true;
        }
      }
    } else if (afterHeavy.lightestWheelSlot >= 0) {
      const wSlot = afterHeavy.lightestWheelSlot;
      const wBase = wheelGeneBase(wSlot);
      const prevD = out[wBase + WHEEL_LOCAL_DENSITY] ?? 0.5;
      const wRadius = SCRATCH_WHEEL_RADIUS[wSlot] ?? WHEEL_RADIUS_MIN_M;
      const wDensity = SCRATCH_WHEEL_DENSITY[wSlot] ?? WHEEL_DENSITY_MIN_KG_M2;
      if (prevD < 1) {
        const area = Math.PI * wRadius * wRadius;
        const targetD = Math.min(
          WHEEL_DENSITY_MAX_KG_M2,
          Math.max(wDensity, neededMass / Math.max(area, 1e-6)),
        );
        const nextD = Math.fround(
          Math.min(
            1,
            Math.max(
              prevD + 1e-3,
              unmapContinuous(targetD, WHEEL_DENSITY_MIN_KG_M2, WHEEL_DENSITY_MAX_KG_M2),
            ),
          ),
        );
        if (nextD > prevD) {
          out[wBase + WHEEL_LOCAL_DENSITY] = nextD;
          changed = true;
        }
      } else {
        const prevR = out[wBase + WHEEL_LOCAL_RADIUS] ?? 0.5;
        if (prevR < 1) {
          const targetR = Math.sqrt(neededMass / (Math.PI * wDensity));
          const nextR = Math.fround(
            Math.min(
              1,
              Math.max(
                prevR + 0.02,
                unmapContinuous(targetR, WHEEL_RADIUS_MIN_M, WHEEL_RADIUS_MAX_M),
              ),
            ),
          );
          if (nextR > prevR) {
            out[wBase + WHEEL_LOCAL_RADIUS] = nextR;
            changed = true;
          }
        }
      }
    }

    if (!changed) {
      break;
    }
  }

  return out;
}
