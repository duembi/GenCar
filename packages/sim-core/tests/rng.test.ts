import { describe, expect, it } from 'vitest';
import {
  createCarRng,
  createEvoRng,
  createInitRng,
  createRng,
  createTrackRng,
  createWindRng,
  deriveStream,
  hashSeed,
  splitmix32,
} from '../src/rng.js';

describe('sim-core deterministic PRNG (splitmix32 + xoshiro128**)', () => {
  it('splitmix32 produces deterministic non-zero 32-bit unsigned outputs', () => {
    const a = splitmix32(42);
    const b = splitmix32(42);
    const seqA = Array.from({ length: 8 }, () => a());
    const seqB = Array.from({ length: 8 }, () => b());
    expect(seqA).toEqual(seqB);
    for (const v of seqA) {
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(0xffffffff);
    }
  });

  it('produces identical pinned first 10 values for known seed 42', () => {
    const EXPECTED_SEED_42 = [
      2837322924, 544945897, 479756282, 3500138142, 339756180, 113173290, 65323186, 1112262688,
      3782522214, 1395801302,
    ];
    const rngA = createRng(42);
    const rngB = createRng(42);
    const seqA = Array.from({ length: 10 }, () => rngA.nextUint32());
    const seqB = Array.from({ length: 10 }, () => rngB.nextUint32());
    expect(seqA).toEqual(EXPECTED_SEED_42);
    expect(seqB).toEqual(EXPECTED_SEED_42);
  });

  it('guarantees stream independence: consuming one stream never shifts another', () => {
    const track1 = createTrackRng(12345, 0);
    const wind1 = createWindRng(12345, 0);
    const car1 = createCarRng(12345, 3, 17);

    // Heavily consume track1 and unrelated streams
    for (let i = 0; i < 500; i += 1) {
      track1.nextFloat();
    }
    const init = createInitRng(12345);
    const evo = createEvoRng(12345, 3);
    for (let i = 0; i < 200; i += 1) {
      init.nextGaussian();
      evo.nextInt(100);
    }

    // Re-derive wind and car freshly and compare element-by-element
    const wind2 = createWindRng(12345, 0);
    const car2 = createCarRng(12345, 3, 17);

    for (let i = 0; i < 20; i += 1) {
      expect(wind1.nextUint32()).toBe(wind2.nextUint32());
      expect(car1.nextFloat()).toBe(car2.nextFloat());
    }
  });

  it('avoids hash collisions across argument boundaries', () => {
    expect(hashSeed(1, 'ab')).not.toBe(hashSeed(1, 'a', 'b'));
    expect(hashSeed(1, 23)).not.toBe(hashSeed(12, 3));
    expect(deriveStream(7, 'car', 0, 1).nextUint32()).not.toBe(
      deriveStream(7, 'car', 1, 0).nextUint32(),
    );
  });

  it('nextFloat always stays in [0, 1)', () => {
    const rng = createRng(999);
    let sum = 0;
    const count = 10_000;
    for (let i = 0; i < count; i += 1) {
      const f = rng.nextFloat();
      expect(Number.isFinite(f)).toBe(true);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      sum += f;
    }
    const mean = sum / count;
    expect(mean).toBeGreaterThan(0.47);
    expect(mean).toBeLessThan(0.53);
  });

  it('nextInt returns integers in [0, n) and rejects invalid bounds', () => {
    const rng = createRng(77);
    const buckets = new Int32Array(7);
    for (let i = 0; i < 7_000; i += 1) {
      const v = rng.nextInt(7);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
      const current = buckets[v];
      if (current !== undefined) {
        buckets[v] = current + 1;
      }
    }
    for (let i = 0; i < buckets.length; i += 1) {
      expect(buckets[i]).toBeGreaterThan(800);
    }
    expect(() => rng.nextInt(0)).toThrow(RangeError);
    expect(() => rng.nextInt(-5)).toThrow(RangeError);
    expect(() => rng.nextInt(3.5)).toThrow(RangeError);
  });

  it('nextGaussian uses cached Box-Muller deterministically with mean ~0 and std ~1', () => {
    const rngA = createRng(2026);
    const rngB = createRng(2026);
    const count = 20_000;
    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < count; i += 1) {
      const z = rngA.nextGaussian();
      expect(Number.isFinite(z)).toBe(true);
      if (i < 20) {
        expect(z).toBe(rngB.nextGaussian());
      }
      sum += z;
      sumSq += z * z;
    }
    const mean = sum / count;
    const variance = sumSq / count - mean * mean;
    expect(Math.abs(mean)).toBeLessThan(0.05);
    expect(variance).toBeGreaterThan(0.92);
    expect(variance).toBeLessThan(1.08);
  });
});
