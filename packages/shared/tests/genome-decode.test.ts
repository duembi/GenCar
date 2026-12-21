import { describe, expect, it } from 'vitest';
import {
  GENE_TABLE,
  MORPH_GENE_COUNT,
  WHEEL_GENE_OFFSET,
  WHEEL_LOCAL_SIDES,
  WHEEL_SLOT_COUNT,
  computeChassisPolygonAreaM2,
  decodeMorph,
  mapContinuous,
  mapDiscrete,
  mapFlag,
  unmapContinuous,
  wheelGeneBase,
} from '../src/index.js';

describe('92-gene genome table and pure decoder', () => {
  it('defines exactly 92 uniquely indexed genes matching docs/03-genome.md', () => {
    expect(MORPH_GENE_COUNT).toBe(92);
    expect(GENE_TABLE).toHaveLength(92);
    GENE_TABLE.forEach((spec, idx) => {
      expect(spec.index).toBe(idx);
    });
    expect(GENE_TABLE.filter((g) => g.family === 'chassis')).toHaveLength(17);
    expect(GENE_TABLE.filter((g) => g.family === 'wheel')).toHaveLength(36);
    expect(GENE_TABLE.filter((g) => g.family === 'primitive')).toHaveLength(24);
    expect(GENE_TABLE.filter((g) => g.family === 'aero')).toHaveLength(4);
    expect(GENE_TABLE.filter((g) => g.family === 'powertrain')).toHaveLength(3);
    expect(GENE_TABLE.filter((g) => g.family === 'thruster')).toHaveLength(8);
  });

  it('maps continuous, discrete, and flag genes accurately and clamps bounds', () => {
    expect(mapContinuous(0, 10, 20)).toBe(10);
    expect(mapContinuous(1, 10, 20)).toBe(20);
    expect(mapContinuous(0.5, 10, 20)).toBe(15);
    expect(mapContinuous(Number.NaN, 10, 20)).toBe(15);
    expect(unmapContinuous(15, 10, 20)).toBeCloseTo(0.5, 10);
    expect(mapDiscrete(0, 5)).toBe(0);
    expect(mapDiscrete(1, 5)).toBe(4);
    expect(mapDiscrete(0.999999, 5)).toBe(4);
    expect(mapFlag(0.5)).toBe(false);
    expect(mapFlag(0.51)).toBe(true);
  });

  it('decodes uniform 0.5 genome into strictly CCW octagon with era-gated wheel sides', () => {
    const morph = new Float32Array(MORPH_GENE_COUNT).fill(0.5);
    // Force polygonal wheel gene to index 4 (8 sides)
    morph[wheelGeneBase(0) + WHEEL_LOCAL_SIDES] = 0.99;

    const trig = { sin: Math.sin, cos: Math.cos };
    const era1 = decodeMorph(morph, trig, { era: 1 });
    expect(era1.chassisVertices).toHaveLength(8);
    expect(era1.chassisAreaM2).toBeGreaterThan(0.5);
    expect(computeChassisPolygonAreaM2(era1.chassisVertices)).toBeCloseTo(era1.chassisAreaM2, 8);
    expect(era1.wheels).toHaveLength(WHEEL_SLOT_COUNT);
    expect(era1.wheels[0]?.sides).toBe(0); // Era 1 forces circular wheels

    // Verify strictly CCW ordering around origin
    for (let i = 0; i < 8; i += 1) {
      const a = era1.chassisVertices[i];
      const b = era1.chassisVertices[(i + 1) % 8];
      expect(a).toBeDefined();
      expect(b).toBeDefined();
      if (a && b) {
        const cross = a.x * b.y - a.y * b.x;
        expect(cross).toBeGreaterThan(0);
      }
    }

    const era2 = decodeMorph(morph, trig, { era: 2 });
    expect(era2.wheels[0]?.sides).toBe(8); // Era 2 unlocks polygonal wheels
    expect(WHEEL_GENE_OFFSET).toBe(17);
  });

  it('throws RangeError for wrong genome length', () => {
    expect(() => decodeMorph(new Float32Array(10), { sin: Math.sin, cos: Math.cos })).toThrow(
      RangeError,
    );
  });
});
