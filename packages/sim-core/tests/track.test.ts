import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseSimConfig } from '@evodrive/shared';
import { createTrack, createTrackRng } from '../src/index.js';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
const baseCfg = parseSimConfig(
  JSON.parse(readFileSync(resolve(repoRoot, 'config/sim.default.json'), 'utf8')) as unknown,
);

describe('deterministic Track generator', () => {
  it('generates identical geometry for the same seed and trackId', () => {
    const a = createTrack(baseCfg, createTrackRng(7, 0), 0);
    const b = createTrack(baseCfg, createTrackRng(7, 0), 0);

    expect(a.vertexCount).toBe(b.vertexCount);
    expect(a.finishXM).toBe(b.finishXM);
    expect(Array.from(a.vertices)).toEqual(Array.from(b.vertices));
    expect(Array.from(a.segmentAngles)).toEqual(Array.from(b.segmentAngles));
  });

  it('starts with a 0-15m flat platform and reaches >= 3000m with strictly increasing xs', () => {
    const track = createTrack(baseCfg, createTrackRng(42, 0), 0);
    expect(track.finishXM).toBeGreaterThanOrEqual(baseCfg.track.totalLengthM);
    expect(track.xs[0]).toBe(0);
    expect(track.ys[0]).toBe(0);

    for (let i = 0; i < track.vertexCount - 1; i += 1) {
      const x0 = track.xs[i] ?? 0;
      const x1 = track.xs[i + 1] ?? 0;
      expect(x1).toBeGreaterThan(x0);
      if (x1 <= baseCfg.track.startFlatLengthM + 1e-5) {
        expect(track.ys[i + 1]).toBeCloseTo(0, 6);
        expect(track.segmentAngles[i]).toBe(0);
      }
    }
  });

  it('queries lookahead slopes accurately via binary search', () => {
    const track = createTrack(baseCfg, createTrackRng(99, 0), 0);
    const out = new Float32Array(20);
    track.sampleLookaheadSlopes(5, baseCfg.track.lookaheadDistancesM, out, 10);

    // At x = 5 + 2/4/6/8/10 = 7..15, track is still flat -> slopes = 0
    for (let i = 10; i < 15; i += 1) {
      expect(out[i]).toBe(0);
    }

    // Farther along, slope matches direct segment angle / (PI/2)
    const testX = 120;
    track.sampleLookaheadSlopes(testX, baseCfg.track.lookaheadDistancesM, out, 10);
    baseCfg.track.lookaheadDistancesM.forEach((d, idx) => {
      const expected = track.sampleSlopeAt(testX + d) / (Math.PI * 0.5);
      expect(out[10 + idx]).toBeCloseTo(expected, 5);
    });
  });

  it('produces distinct tracks for different trackIds', () => {
    const t0 = createTrack(baseCfg, createTrackRng(7, 0), 0);
    const t1 = createTrack(baseCfg, createTrackRng(7, 1), 1);
    expect(t0.ys[100]).not.toBe(t1.ys[100]);
  });
});
