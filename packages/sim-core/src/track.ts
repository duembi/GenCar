import type { SimConfig } from '@evodrive/shared';
import { detCos, detSin } from './detmath.js';
import type { Rng } from './rng.js';

/**
 * Deterministic 2D polyline track shared across all per-car Planck worlds
 * (docs/02-sim-core.md §3). Special obstacles are disabled in Phase 1.
 */
export interface Track {
  readonly trackId: number;
  readonly finishXM: number;
  readonly vertexCount: number;
  /** Interleaved [x0, y0, x1, y1, ...] vertex coordinates (meters). */
  readonly vertices: Float32Array;
  /** Strictly increasing vertex x coordinates (meters), length = vertexCount. */
  readonly xs: Float32Array;
  /** Vertex y coordinates (meters), length = vertexCount. */
  readonly ys: Float32Array;
  /** Angle (rad) of segment [i, i+1], length = vertexCount - 1. */
  readonly segmentAngles: Float32Array;
  /** Binary-search segment index containing x, clamped to [0, vertexCount - 2]. */
  findSegmentIndex(x: number): number;
  /** Slope angle (rad) of the track at x. */
  sampleSlopeAt(x: number): number;
  /** Ground elevation y (m) interpolated linearly at x. */
  sampleGroundYAt(x: number): number;
  /** Writes normalized lookahead slope angles into `out[offset..offset+distances.length-1]`. */
  sampleLookaheadSlopes(
    x: number,
    distancesM: readonly number[],
    out: Float32Array,
    offset: number,
  ): void;
}

function clamp(v: number, lo: number, hi: number): number {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

const HALF_PI = Math.PI * 0.5;

export function createTrack(cfg: SimConfig, rng: Rng, trackId = 0): Track {
  const tc = cfg.track;
  const segLen = tc.segmentLengthM;

  const xList: number[] = [0];
  const yList: number[] = [0];
  const angleList: number[] = [];

  let x = 0;
  let y = 0;
  let prevTheta = 0;

  // Flat start platform [0, startFlatLengthM]
  while (x < tc.startFlatLengthM - 1e-9) {
    const step = Math.min(segLen, tc.startFlatLengthM - x);
    x += step;
    xList.push(x);
    yList.push(y);
    angleList.push(0);
  }

  // Bounded AR(1) random walk with increasing difficulty curve d(x)
  while (x < tc.totalLengthM) {
    const d = clamp((x - tc.startFlatLengthM) / tc.difficultyScaleM, 0, 1);
    const sigma = tc.sigmaBaseRad + tc.sigmaMaxAddRad * d;
    const thetaMax = tc.maxAngleBaseRad + tc.maxAngleMaxAddRad * d;
    const theta = clamp(tc.arCoeff * prevTheta + sigma * rng.nextGaussian(), -thetaMax, thetaMax);

    x += segLen * detCos(theta);
    y += segLen * detSin(theta);
    xList.push(x);
    yList.push(y);
    angleList.push(theta);
    prevTheta = theta;
  }

  const vertexCount = xList.length;
  const xs = new Float32Array(xList);
  const ys = new Float32Array(yList);
  const segmentAngles = new Float32Array(angleList);
  const vertices = new Float32Array(vertexCount * 2);
  for (let i = 0; i < vertexCount; i += 1) {
    vertices[i * 2] = xs[i] ?? 0;
    vertices[i * 2 + 1] = ys[i] ?? 0;
  }

  const finishXM = xs[vertexCount - 1] ?? tc.totalLengthM;
  const maxSegIdx = vertexCount - 2;

  function findSegmentIndex(queryX: number): number {
    if (queryX <= (xs[0] ?? 0)) {
      return 0;
    }
    if (queryX >= finishXM) {
      return maxSegIdx;
    }
    let lo = 0;
    let hi = maxSegIdx;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const x0 = xs[mid] ?? 0;
      const x1 = xs[mid + 1] ?? finishXM;
      if (queryX < x0) {
        hi = mid - 1;
      } else if (queryX > x1) {
        lo = mid + 1;
      } else {
        return mid;
      }
    }
    return clamp(lo, 0, maxSegIdx);
  }

  function sampleSlopeAt(queryX: number): number {
    const idx = findSegmentIndex(queryX);
    return segmentAngles[idx] ?? 0;
  }

  function sampleGroundYAt(queryX: number): number {
    const idx = findSegmentIndex(queryX);
    const x0 = xs[idx] ?? 0;
    const x1 = xs[idx + 1] ?? x0 + segLen;
    const y0 = ys[idx] ?? 0;
    const y1 = ys[idx + 1] ?? y0;
    const span = x1 - x0;
    if (span <= 0) {
      return y0;
    }
    const t = clamp((queryX - x0) / span, 0, 1);
    return y0 + (y1 - y0) * t;
  }

  function sampleLookaheadSlopes(
    queryX: number,
    distancesM: readonly number[],
    out: Float32Array,
    offset: number,
  ): void {
    for (let i = 0; i < distancesM.length; i += 1) {
      const dist = distancesM[i] ?? 0;
      out[offset + i] = clamp(sampleSlopeAt(queryX + dist) / HALF_PI, -1, 1);
    }
  }

  return {
    trackId,
    finishXM,
    vertexCount,
    vertices,
    xs,
    ys,
    segmentAngles,
    findSegmentIndex,
    sampleSlopeAt,
    sampleGroundYAt,
    sampleLookaheadSlopes,
  };
}
