import { describe, expect, it } from 'vitest';
import {
  DET_TRIG,
  createRng,
  detAtan,
  detAtan2,
  detCos,
  detExp,
  detLog,
  detSin,
  detTan,
  float64ToHex,
} from '../src/index.js';

const buf = new ArrayBuffer(8);
const f64 = new Float64Array(buf);
const bi64 = new BigInt64Array(buf);

function floatToOrderedInt64(x: number): bigint {
  f64[0] = x;
  const bits = bi64[0] ?? 0n;
  return bits < 0n ? 0x8000000000000000n - bits : bits;
}

function ulpDiff(a: number, b: number): bigint {
  if (Number.isNaN(a) && Number.isNaN(b)) return 0n;
  if (a === b) return 0n;
  const oa = floatToOrderedInt64(a);
  const ob = floatToOrderedInt64(b);
  return oa >= ob ? oa - ob : ob - oa;
}

describe('FDLIBM 5.3 detmath', () => {
  it('handles IEEE-754 special values and preserves -0 without mutating global Math', () => {
    expect(DET_TRIG.sin).toBe(detSin);
    expect(DET_TRIG.cos).toBe(detCos);

    // Special values for sin/cos/tan
    expect(Object.is(detSin(0), 0)).toBe(true);
    expect(Object.is(detSin(-0), -0)).toBe(true);
    expect(Number.isNaN(detSin(Number.NaN))).toBe(true);
    expect(Number.isNaN(detSin(Number.POSITIVE_INFINITY))).toBe(true);
    expect(Number.isNaN(detSin(Number.NEGATIVE_INFINITY))).toBe(true);

    expect(detCos(0)).toBe(1);
    expect(detCos(-0)).toBe(1);
    expect(Number.isNaN(detCos(Number.NaN))).toBe(true);
    expect(Number.isNaN(detCos(Number.POSITIVE_INFINITY))).toBe(true);
    expect(Number.isNaN(detCos(Number.NEGATIVE_INFINITY))).toBe(true);

    expect(Object.is(detTan(0), 0)).toBe(true);
    expect(Object.is(detTan(-0), -0)).toBe(true);
    expect(Number.isNaN(detTan(Number.NaN))).toBe(true);
    expect(Number.isNaN(detTan(Number.POSITIVE_INFINITY))).toBe(true);

    // Subnormals and huge angles
    expect(detSin(5e-324)).toBe(5e-324);
    expect(detSin(-5e-324)).toBe(-5e-324);
    expect(detCos(5e-324)).toBe(1);
    expect(ulpDiff(detSin(1e20), Math.sin(1e20))).toBeLessThanOrEqual(2n);
    expect(ulpDiff(detCos(1e20), Math.cos(1e20))).toBeLessThanOrEqual(2n);
    expect(ulpDiff(detSin(1e100), Math.sin(1e100))).toBeLessThanOrEqual(2n);
    expect(ulpDiff(detCos(1e100), Math.cos(1e100))).toBeLessThanOrEqual(2n);

    // atan2 quadrants & edges
    expect(Object.is(detAtan2(0, 1), 0)).toBe(true);
    expect(Object.is(detAtan2(-0, 1), -0)).toBe(true);
    expect(detAtan2(0, -1)).toBe(Math.PI);
    expect(detAtan2(-0, -1)).toBe(-Math.PI);
    expect(detAtan2(1, 0)).toBe(Math.PI / 2);
    expect(detAtan2(-1, 0)).toBe(-Math.PI / 2);
    expect(detAtan2(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY)).toBeCloseTo(
      Math.PI / 4,
      15,
    );
    expect(detAtan2(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY)).toBeCloseTo(
      (-3 * Math.PI) / 4,
      15,
    );
    expect(Number.isNaN(detAtan2(Number.NaN, 1))).toBe(true);
    expect(Number.isNaN(detAtan2(1, Number.NaN))).toBe(true);
    expect(detAtan(0)).toBe(0);
    expect(ulpDiff(detAtan(1), Math.atan(1))).toBeLessThanOrEqual(1n);

    // log edges
    expect(Object.is(detLog(1), 0)).toBe(true);
    expect(detLog(0)).toBe(Number.NEGATIVE_INFINITY);
    expect(detLog(-0)).toBe(Number.NEGATIVE_INFINITY);
    expect(Number.isNaN(detLog(-1))).toBe(true);
    expect(detLog(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);
    expect(ulpDiff(detLog(1e-310), Math.log(1e-310))).toBeLessThanOrEqual(2n);

    // exp edges
    expect(detExp(0)).toBe(1);
    expect(detExp(710)).toBe(Number.POSITIVE_INFINITY);
    expect(detExp(-750)).toBe(0);
    expect(detExp(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);
    expect(detExp(Number.NEGATIVE_INFINITY)).toBe(0);
    expect(Number.isNaN(detExp(Number.NaN))).toBe(true);
    expect(ulpDiff(detExp(-720), Math.exp(-720))).toBeLessThanOrEqual(2n);

    // Minimal repro input hex format check
    expect(float64ToHex(2.3888449846182427)).toBe('0x40031c5ac261311a');
  });

  it('matches native Math.* within <= 2 ULP across 50,000 stratified inputs', () => {
    const rng = createRng(123456);
    let maxSinUlp = 0n;
    let maxCosUlp = 0n;
    let maxTanUlp = 0n;
    let maxAtan2Ulp = 0n;
    let maxLogUlp = 0n;
    let maxExpUlp = 0n;

    const total = 50_000;
    for (let i = 0; i < total; i += 1) {
      const bucket = i % 5;
      let x: number;
      if (bucket === 0) {
        x = (rng.nextFloat() * 2 - 1) * 1e-8;
      } else if (bucket === 1) {
        x = (rng.nextFloat() * 2 - 1) * Math.PI;
      } else if (bucket === 2) {
        x = (rng.nextFloat() * 2 - 1) * 100;
      } else if (bucket === 3) {
        x = (rng.nextFloat() * 2 - 1) * 1e9;
      } else {
        // Near multiples of pi/2
        const k = Math.floor((rng.nextFloat() * 2 - 1) * 20);
        x = k * (Math.PI / 2) + (rng.nextFloat() * 2 - 1) * 1e-4;
      }

      const ds = ulpDiff(detSin(x), Math.sin(x));
      if (ds > maxSinUlp) maxSinUlp = ds;
      const dc = ulpDiff(detCos(x), Math.cos(x));
      if (dc > maxCosUlp) maxCosUlp = dc;
      const dt = ulpDiff(detTan(x), Math.tan(x));
      if (dt > maxTanUlp) maxTanUlp = dt;

      const ay = (rng.nextFloat() * 2 - 1) * (bucket === 3 ? 1e12 : 10);
      const ax = (rng.nextFloat() * 2 - 1) * (bucket === 3 ? 1e12 : 10);
      const da = ulpDiff(detAtan2(ay, ax), Math.atan2(ay, ax));
      if (da > maxAtan2Ulp) maxAtan2Ulp = da;

      const expLog = (rng.nextFloat() * 2 - 1) * 300;
      const lx = Math.max(1e-300, rng.nextFloat() * 10 ** expLog);
      const dl = ulpDiff(detLog(lx), Math.log(lx));
      if (dl > maxLogUlp) maxLogUlp = dl;

      const ex = (rng.nextFloat() * 2 - 1) * 700;
      const de = ulpDiff(detExp(ex), Math.exp(ex));
      if (de > maxExpUlp) maxExpUlp = de;
    }

    expect(maxSinUlp).toBeLessThanOrEqual(2n);
    expect(maxCosUlp).toBeLessThanOrEqual(2n);
    expect(maxTanUlp).toBeLessThanOrEqual(2n);
    expect(maxAtan2Ulp).toBeLessThanOrEqual(2n);
    expect(maxLogUlp).toBeLessThanOrEqual(2n);
    expect(maxExpUlp).toBeLessThanOrEqual(2n);
  });
});
