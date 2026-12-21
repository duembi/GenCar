/**
 * Deterministic seeded PRNG for EvoDrive (docs/02-sim-core.md §1).
 *
 * Uses splitmix32 for seed expansion and xoshiro128** (Blackman & Vigna)
 * for fast, statistically strong 32-bit generation with zero per-call allocations.
 */

import { detCos, detLog, detSin } from './detmath.js';

const UINT32_SCALE = 0x100000000; // 2^32
const TWO_PI = 2 * Math.PI;

export type SeedPart = string | number;

export interface Rng {
  /** Uniform unsigned 32-bit integer in [0, 2^32 - 1]. */
  nextUint32(): number;
  /** Uniform floating-point number in [0, 1). */
  nextFloat(): number;
  /** Unbiased uniform integer in [0, n). */
  nextInt(n: number): number;
  /** Standard normal sample N(0, 1) via cached Box-Muller transform. */
  nextGaussian(): number;
}

function rotl32(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

function fmix32(h: number): number {
  let x = h >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

/**
 * SplitMix32 generator used to expand a 32-bit seed into four independent
 * state words for xoshiro128**.
 */
export function splitmix32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    return fmix32(state);
  };
}

/**
 * Deterministic 32-bit stream hash with explicit type tags and separators
 * so argument boundaries can never collide (e.g. (1, "ab") !== (1, "a", "b")).
 */
export function hashSeed(...parts: readonly SeedPart[]): number {
  // FNV-1a 32-bit offset basis
  let h = 0x811c9dc5;
  const mixByte = (b: number): void => {
    h ^= b & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  };

  for (const part of parts) {
    if (typeof part === 'number') {
      mixByte(0x01); // number type tag
      const u = part >>> 0;
      mixByte(u & 0xff);
      mixByte((u >>> 8) & 0xff);
      mixByte((u >>> 16) & 0xff);
      mixByte((u >>> 24) & 0xff);
      // Mix high bits for integers outside 32-bit unsigned range
      const hi = Math.floor(part / UINT32_SCALE) >>> 0;
      mixByte(hi & 0xff);
      mixByte((hi >>> 8) & 0xff);
    } else {
      mixByte(0x02); // string type tag
      const len = part.length;
      mixByte(len & 0xff);
      mixByte((len >>> 8) & 0xff);
      for (let i = 0; i < len; i += 1) {
        const code = part.charCodeAt(i);
        mixByte(code & 0xff);
        mixByte((code >>> 8) & 0xff);
      }
    }
    mixByte(0xff); // argument separator
  }

  return fmix32(h);
}

class Xoshiro128StarStar implements Rng {
  private s0: number;
  private s1: number;
  private s2: number;
  private s3: number;
  private hasSpareGaussian = false;
  private spareGaussian = 0;

  constructor(seed: number) {
    const nextSeed = splitmix32(seed);
    this.s0 = nextSeed();
    this.s1 = nextSeed();
    this.s2 = nextSeed();
    this.s3 = nextSeed();
    // Guard against the degenerate all-zero xoshiro state
    if ((this.s0 | this.s1 | this.s2 | this.s3) === 0) {
      this.s0 = 0x9e3779b9;
    }
  }

  nextUint32(): number {
    const result = Math.imul(rotl32(Math.imul(this.s1, 5) >>> 0, 7), 9) >>> 0;
    const t = (this.s1 << 9) >>> 0;

    this.s2 = (this.s2 ^ this.s0) >>> 0;
    this.s3 = (this.s3 ^ this.s1) >>> 0;
    this.s1 = (this.s1 ^ this.s2) >>> 0;
    this.s0 = (this.s0 ^ this.s3) >>> 0;

    this.s2 = (this.s2 ^ t) >>> 0;
    this.s3 = rotl32(this.s3, 11);

    return result;
  }

  nextFloat(): number {
    return this.nextUint32() / UINT32_SCALE;
  }

  nextInt(n: number): number {
    if (!Number.isInteger(n) || n <= 0 || n > UINT32_SCALE) {
      throw new RangeError(`nextInt(n) requires an integer in [1, 2^32], got ${String(n)}`);
    }
    if (n === 1) {
      return 0;
    }
    // Unbiased rejection sampling: discard values below (2^32 mod n)
    const threshold = (-n >>> 0) % n;
    for (;;) {
      const r = this.nextUint32();
      if (r >= threshold) {
        return r % n;
      }
    }
  }

  nextGaussian(): number {
    if (this.hasSpareGaussian) {
      this.hasSpareGaussian = false;
      return this.spareGaussian;
    }
    // u1 in (0, 1] prevents Math.log(0) === -Infinity
    const u1 = (this.nextUint32() + 1) / (UINT32_SCALE + 1);
    const u2 = this.nextFloat();
    const radius = Math.sqrt(-2 * detLog(u1));
    const theta = TWO_PI * u2;
    this.spareGaussian = radius * detSin(theta);
    this.hasSpareGaussian = true;
    return radius * detCos(theta);
  }
}

export function createRng(seed: number): Rng {
  return new Xoshiro128StarStar(seed);
}

export function deriveStream(runSeed: number, ...parts: readonly SeedPart[]): Rng {
  return createRng(hashSeed(runSeed, ...parts));
}

// Named stream factories defined in docs/02-sim-core.md §1
export function createTrackRng(runSeed: number, trackId: number): Rng {
  return deriveStream(runSeed, 'track', trackId);
}

export function createWindRng(runSeed: number, trackId: number): Rng {
  return deriveStream(runSeed, 'wind', trackId);
}

export function createInitRng(runSeed: number): Rng {
  return deriveStream(runSeed, 'init');
}

export function createEvoRng(runSeed: number, generation: number): Rng {
  return deriveStream(runSeed, 'evo', generation);
}

export function createCarRng(runSeed: number, generation: number, carIndex: number): Rng {
  return deriveStream(runSeed, 'car', generation, carIndex);
}
