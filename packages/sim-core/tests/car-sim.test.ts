import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chain, Vec2, World, type Fixture } from 'planck';
import { describe, expect, it } from 'vitest';
import {
  ELIMINATION_CAUSE_CODE,
  MORPH_GENE_COUNT,
  OBSERVATION_DIM,
  SCHEMA_VERSION,
  SNAPSHOT_CAR_FLOATS,
  SNAPSHOT_CAUSE_SHIFT,
  SNAPSHOT_FLAG_ALIVE,
  SNAPSHOT_FLAG_ELIMINATED_THIS_STEP,
  SNAPSHOT_FLAG_FINISHED,
  SNAPSHOT_FLAG_LEADER,
  WHEEL_LOCAL_ACTIVE,
  WHEEL_LOCAL_AXLE_ANGLE,
  WHEEL_LOCAL_DENSITY,
  WHEEL_LOCAL_RADIUS,
  WHEEL_LOCAL_VERTEX,
  mergeSimConfig,
  parseSimConfig,
  wheelGeneBase,
  type Genome,
} from '@evodrive/shared';
import {
  createCarRng,
  createCarSim,
  createTrack,
  createTrackRng,
  detCos,
  detSin,
} from '../src/index.js';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
const baseCfg = parseSimConfig(
  JSON.parse(readFileSync(resolve(repoRoot, 'config/sim.default.json'), 'utf8')) as unknown,
);

function makeCanonicalBuggyGenome(id = 'g-000000-0000'): Genome {
  const morph = new Float32Array(MORPH_GENE_COUNT).fill(0.5);
  // Low, wide buggy silhouette (range [0.2, 3.0] m): long wheelbase at 0/4/5/7, low profile at 1/2/3/6
  morph[8 + 0] = 0.65; // ~2.02 m front-right
  morph[8 + 1] = 0.25; // ~0.90 m upper-right
  morph[8 + 2] = 0.14; // ~0.59 m top
  morph[8 + 3] = 0.25; // ~0.90 m upper-left
  morph[8 + 4] = 0.65; // ~2.02 m rear-left
  morph[8 + 5] = 0.55; // ~1.74 m lower-left wheel mount
  morph[8 + 6] = 0.1; // ~0.48 m belly clearance
  morph[8 + 7] = 0.55; // ~1.74 m lower-right wheel mount
  morph[16] = 0.2; // low chassis density for crisp acceleration

  // Wheel 0 at lower-right vertex 7 (vertical suspension axis = pi/2 -> gene 0.25)
  const w0 = wheelGeneBase(0);
  morph[w0 + WHEEL_LOCAL_ACTIVE] = 1;
  morph[w0 + WHEEL_LOCAL_VERTEX] = 7 / 8 + 0.01;
  morph[w0 + WHEEL_LOCAL_RADIUS] = 0.28;
  morph[w0 + WHEEL_LOCAL_AXLE_ANGLE] = 0.25;
  morph[w0 + WHEEL_LOCAL_DENSITY] = 0.6;

  // Wheel 1 at lower-left vertex 5 (vertical suspension axis = pi/2 -> gene 0.25)
  const w1 = wheelGeneBase(1);
  morph[w1 + WHEEL_LOCAL_ACTIVE] = 1;
  morph[w1 + WHEEL_LOCAL_VERTEX] = 5 / 8 + 0.01;
  morph[w1 + WHEEL_LOCAL_RADIUS] = 0.28;
  morph[w1 + WHEEL_LOCAL_AXLE_ANGLE] = 0.25;
  morph[w1 + WHEEL_LOCAL_DENSITY] = 0.6;

  // Disable wheel slots 2 and 3
  morph[wheelGeneBase(2) + WHEEL_LOCAL_ACTIVE] = 0;
  morph[wheelGeneBase(3) + WHEEL_LOCAL_ACTIVE] = 0;

  return {
    meta: {
      id,
      parentIds: [],
      birthGeneration: 0,
      morphAge: 0,
      speciesId: 0,
      schemaVersion: SCHEMA_VERSION,
    },
    morph,
    brain: null,
  };
}

describe('Planck.js CarSim', () => {
  it('spawns, drives forward with AutoController, observes 20 normalized floats, and writes 24-float snapshot', () => {
    const track = createTrack(baseCfg, createTrackRng(42, 0), 0);
    const genome = makeCanonicalBuggyGenome();
    const sim = createCarSim(track, genome, baseCfg, createCarRng(42, 0, 0), 3);

    for (let i = 0; i < 600 && sim.status === 'alive'; i += 1) {
      sim.step();
    }

    expect(sim.distanceM).toBeGreaterThan(5);
    const obs = new Float32Array(OBSERVATION_DIM);
    sim.observe(obs);
    for (let i = 0; i < OBSERVATION_DIM; i += 1) {
      expect(Number.isFinite(obs[i])).toBe(true);
    }
    expect(obs[19]).toBe(1); // bias
    // Channels 15..18 are reserved (0 in Phase 1)
    expect(obs[15]).toBe(0);
    expect(obs[16]).toBe(0);
    expect(obs[17]).toBe(0);
    expect(obs[18]).toBe(0);

    const snap = new Float32Array(SNAPSHOT_CAR_FLOATS);
    const nextOffset = sim.writeSnapshot(snap, 0, true);
    expect(nextOffset).toBe(SNAPSHOT_CAR_FLOATS);
    expect(snap[0]).toBe(3); // carIndex
    const flags = snap[1] ?? 0;
    expect(flags & SNAPSHOT_FLAG_LEADER).not.toBe(0);
    if (sim.status === 'alive') {
      expect(flags & SNAPSHOT_FLAG_ALIVE).not.toBe(0);
    }
    // Inactive wheels 2 and 3 must be NaN
    expect(Number.isNaN(snap[13])).toBe(true);
    expect(Number.isNaN(snap[16])).toBe(true);
    // Active wheels 0 and 1 must be finite
    expect(Number.isFinite(snap[7])).toBe(true);
    expect(Number.isFinite(snap[10])).toBe(true);

    // Physics regression check: same canonical buggy after 600 steps must match deterministic state hash
    const sim2 = createCarSim(track, genome, baseCfg, createCarRng(42, 0, 0), 3);
    for (let i = 0; i < 600 && sim2.status === 'alive'; i += 1) {
      sim2.step();
    }
    expect(sim2.distanceM).toBe(sim.distanceM);
    expect(sim2.computeStateHash()).toBe(sim.computeStateHash());
  });

  it('triggers flipped elimination when held upside down past flippedDurationS', () => {
    const cfg = mergeSimConfig(baseCfg, {
      elimination: { flippedDurationS: 0.25, timeoutS: 30 },
    });
    const track = createTrack(cfg, createTrackRng(1, 0), 0);
    const sim = createCarSim(track, makeCanonicalBuggyGenome(), cfg, createCarRng(1, 0, 0), 0);
    const chassis = sim.getChassisForTest();
    expect(chassis).not.toBeNull();
    chassis?.setTransform(chassis.getPosition(), Math.PI);

    for (let i = 0; i < 120 && sim.status === 'alive'; i += 1) {
      const c = sim.getChassisForTest();
      if (c) {
        c.setAngularVelocity(0);
        c.setTransform(c.getPosition(), Math.PI);
      }
      sim.step();
    }

    expect(sim.status).toBe('eliminated');
    expect(sim.cause).toBe('flipped');
    expect(sim.stats?.cause).toBe('flipped');
    expect(sim.getWorldForTest()).toBeNull(); // Released immediately

    const snap = new Float32Array(SNAPSHOT_CAR_FLOATS);
    sim.writeSnapshot(snap, 0, false);
    const flags = snap[1] ?? 0;
    expect(flags & SNAPSHOT_FLAG_ELIMINATED_THIS_STEP).not.toBe(0);
    expect(flags >>> SNAPSHOT_CAUSE_SHIFT).toBe(0); // flipped = 0
  });

  it('triggers stuck elimination when throttle is zero on flat ground', () => {
    const cfg = mergeSimConfig(baseCfg, {
      elimination: { stuckWindowS: 1.0, stuckMinAdvanceM: 0.3, timeoutS: 30 },
    });
    const track = createTrack(cfg, createTrackRng(2, 0), 0);
    const zeroCtrl = {
      act(_obs: Float32Array, out: Float32Array): void {
        out.fill(0);
      },
    };
    const sim = createCarSim(
      track,
      makeCanonicalBuggyGenome(),
      cfg,
      createCarRng(2, 0, 0),
      0,
      zeroCtrl,
    );

    for (let i = 0; i < 300 && sim.status === 'alive'; i += 1) {
      sim.step();
    }

    expect(sim.status).toBe('eliminated');
    expect(sim.cause).toBe('stuck');
  });

  it('triggers timeout elimination at timeoutS', () => {
    const cfg = mergeSimConfig(baseCfg, {
      elimination: { timeoutS: 0.5, stuckWindowS: 10 },
    });
    const track = createTrack(cfg, createTrackRng(3, 0), 0);
    const sim = createCarSim(track, makeCanonicalBuggyGenome(), cfg, createCarRng(3, 0, 0), 0);

    for (let i = 0; i < 120 && sim.status === 'alive'; i += 1) {
      sim.step();
    }

    expect(sim.status).toBe('eliminated');
    expect(sim.cause).toBe('timeout');
    expect(sim.simTimeS).toBeCloseTo(0.5, 5);
  });

  it('matches downward world.rayCast ground distance within 1e-4 m across 50 positions', () => {
    const track = createTrack(baseCfg, createTrackRng(7, 0), 0);
    const world = new World({ gravity: Vec2(0, -10) });
    const ground = world.createBody({ type: 'static' });
    const verts: Vec2[] = [];
    for (let i = 0; i < track.vertexCount; i += 1) {
      verts.push(Vec2(track.xs[i] ?? 0, track.ys[i] ?? 0));
    }
    ground.createFixture(new Chain(verts, false), { userData: 'track' });

    const maxLen = baseCfg.vehicle.groundRayLengthM;
    let maxDiff = 0;
    for (let i = 0; i < 50; i += 1) {
      const x = 5 + i * 10;
      const height = 0.1 + ((i * 7) % 60) * 0.1; // 0.1 m .. 6.0 m
      const groundY = track.sampleGroundYAt(x);
      const y = groundY + height;

      let closest = 1;
      world.rayCast(Vec2(x, y), Vec2(x, y - maxLen), (fixture: Fixture, _p, _n, fraction) => {
        if (fixture.getUserData() !== 'track') return -1;
        if (fraction < closest) closest = fraction;
        return fraction;
      });
      const rayDist = closest * maxLen;
      const fastDist = Math.min(maxLen, Math.max(0, y - groundY));
      const diff = Math.abs(rayDist - fastDist);
      if (diff > maxDiff) maxDiff = diff;
    }

    expect(maxDiff).toBeLessThan(1e-4);
  });

  it('crosses multiple chunk seams smoothly with bounded active track fixtures (<= 3)', () => {
    const track = createTrack(baseCfg, createTrackRng(42, 0), 0);
    const sim = createCarSim(track, makeCanonicalBuggyGenome(), baseCfg, createCarRng(42, 0, 0), 0);

    let maxFixturesObserved = 0;
    for (let i = 0; i < 2400 && sim.status === 'alive'; i += 1) {
      sim.step();
      if (i % 60 === 0) {
        const w = sim.getWorldForTest();
        if (w) {
          let body = w.getBodyList();
          while (body) {
            if (body.getUserData() === 'track') {
              let count = 0;
              let fix = body.getFixtureList();
              while (fix) {
                count += 1;
                fix = fix.getNext();
              }
              if (count > maxFixturesObserved) maxFixturesObserved = count;
            }
            body = body.getNext();
          }
        }
      }
      if (sim.distanceM > 220) {
        break;
      }
    }

    // Must have crossed at least two 64-segment (~95 m) chunk boundaries without physics_error
    expect(sim.cause).not.toBe('physics_error');
    expect(sim.maxDistanceM).toBeGreaterThan(200);
    expect(maxFixturesObserved).toBeGreaterThanOrEqual(1);
    expect(maxFixturesObserved).toBeLessThanOrEqual(3);
  });

  it('triggers fell elimination when chassis drops below fellYM and releases world', () => {
    const track = createTrack(baseCfg, createTrackRng(10, 0), 0);
    const sim = createCarSim(track, makeCanonicalBuggyGenome(), baseCfg, createCarRng(10, 0, 0), 0);
    const world = sim.getWorldForTest();
    const chassis = sim.getChassisForTest();
    expect(world).not.toBeNull();
    expect(chassis).not.toBeNull();
    if (world && chassis) {
      const dy = baseCfg.elimination.fellYM - 2 - chassis.getPosition().y;
      let body = world.getBodyList();
      while (body) {
        if (body.isDynamic()) {
          const p = body.getPosition();
          body.setTransform(Vec2(p.x, p.y + dy), body.getAngle());
          body.setLinearVelocity(Vec2(0, 0));
          body.setAngularVelocity(0);
        }
        body = body.getNext();
      }
    }
    sim.step();

    expect(sim.status).toBe('eliminated');
    expect(sim.cause).toBe('fell');
    expect(sim.stats?.cause).toBe('fell');
    expect(sim.getWorldForTest()).toBeNull();

    const snap = new Float32Array(SNAPSHOT_CAR_FLOATS);
    sim.writeSnapshot(snap, 0, false);
    const flags = snap[1] ?? 0;
    expect(flags & SNAPSHOT_FLAG_ELIMINATED_THIS_STEP).not.toBe(0);
    expect(flags >>> SNAPSHOT_CAUSE_SHIFT).toBe(ELIMINATION_CAUSE_CODE.fell);
  });

  it('triggers finished status when chassis reaches finishXM and sets SNAPSHOT_FLAG_FINISHED', () => {
    const track = createTrack(baseCfg, createTrackRng(11, 0), 0);
    const sim = createCarSim(track, makeCanonicalBuggyGenome(), baseCfg, createCarRng(11, 0, 0), 0);
    const chassis = sim.getChassisForTest();
    expect(chassis).not.toBeNull();
    const finishY = track.sampleGroundYAt(track.finishXM) + 1;
    chassis?.setTransform(Vec2(track.finishXM + 0.5, finishY), 0);
    sim.step();

    expect(sim.status).toBe('finished');
    expect(sim.cause).toBe('finished');
    expect(sim.stats?.status).toBe('finished');
    expect(sim.getWorldForTest()).toBeNull();

    const snap = new Float32Array(SNAPSHOT_CAR_FLOATS);
    sim.writeSnapshot(snap, 0, false);
    const flags = snap[1] ?? 0;
    expect(flags & SNAPSHOT_FLAG_FINISHED).not.toBe(0);
    expect(flags >>> SNAPSHOT_CAUSE_SHIFT).toBe(ELIMINATION_CAUSE_CODE.finished);
  });

  it('computes accurate normalized observe() channels 0..14 including air vs grounded wheel contacts', () => {
    const track = createTrack(baseCfg, createTrackRng(12, 0), 0);
    const zeroCtrl = {
      act(_obs: Float32Array, out: Float32Array): void {
        out.fill(0);
      },
    };
    const sim = createCarSim(
      track,
      makeCanonicalBuggyGenome(),
      baseCfg,
      createCarRng(12, 0, 0),
      0,
      zeroCtrl,
    );
    const obs = new Float32Array(OBSERVATION_DIM);

    // At spawn the car is airborne (spawnHeightOffsetM above flat ground)
    sim.observe(obs);
    expect(obs[5]).toBe(0);
    expect(obs[6]).toBe(0);
    expect(obs[7]).toBe(0);
    expect(obs[8]).toBe(0);

    // Set known linear & angular velocity and verify normalized channels 0..4, 9..14
    const chassis = sim.getChassisForTest();
    expect(chassis).not.toBeNull();
    chassis?.setLinearVelocity(Vec2(15, -6));
    chassis?.setAngularVelocity(2.5);
    chassis?.setTransform(Vec2(25, track.sampleGroundYAt(25) + 2.5), 0.4);
    sim.observe(obs);

    const oc = baseCfg.observation;
    expect(obs[0]).toBeCloseTo(15 / oc.speedNormMps, 5);
    expect(obs[1]).toBeCloseTo(-6 / oc.speedNormMps, 5);
    expect(obs[2]).toBeCloseTo(detSin(0.4), 5);
    expect(obs[3]).toBeCloseTo(detCos(0.4), 5);
    expect(obs[4]).toBeCloseTo(2.5 / oc.angularVelNormRadPerSec, 5);
    expect(obs[9]).toBeCloseTo(2.5 / oc.groundDistNormM, 5);

    const halfPi = Math.PI * 0.5;
    for (let i = 0; i < baseCfg.track.lookaheadDistancesM.length; i += 1) {
      const dist = baseCfg.track.lookaheadDistancesM[i] ?? 0;
      const expectedSlope = Math.max(-1, Math.min(1, track.sampleSlopeAt(25 + dist) / halfPi));
      expect(obs[10 + i]).toBeCloseTo(expectedSlope, 5);
    }

    // Drop back onto flat start platform so active wheels 0 and 1 touch ground while inactive 2 and 3 remain 0
    const settledSim = createCarSim(
      track,
      makeCanonicalBuggyGenome(),
      baseCfg,
      createCarRng(12, 0, 1),
      1,
      zeroCtrl,
    );
    for (let i = 0; i < 120 && settledSim.status === 'alive'; i += 1) {
      settledSim.step();
    }
    settledSim.observe(obs);
    expect(obs[5]).toBe(1);
    expect(obs[6]).toBe(1);
    expect(obs[7]).toBe(0);
    expect(obs[8]).toBe(0);
    sim.dispose();
    settledSim.dispose();
  });

  it('handles negative, partial, and NaN throttle safely in applyAction()', () => {
    const track = createTrack(baseCfg, createTrackRng(13, 0), 0);
    const makeConstCtrl = (val: number) => ({
      act(_obs: Float32Array, out: Float32Array): void {
        out.fill(0);
        out[0] = val;
      },
    });

    const revSim = createCarSim(
      track,
      makeCanonicalBuggyGenome(),
      baseCfg,
      createCarRng(13, 0, 0),
      0,
      makeConstCtrl(-1),
    );
    const partSim = createCarSim(
      track,
      makeCanonicalBuggyGenome(),
      baseCfg,
      createCarRng(13, 0, 1),
      1,
      makeConstCtrl(0.25),
    );
    const fullSim = createCarSim(
      track,
      makeCanonicalBuggyGenome(),
      baseCfg,
      createCarRng(13, 0, 2),
      2,
      makeConstCtrl(1.0),
    );
    const nanSim = createCarSim(
      track,
      makeCanonicalBuggyGenome(),
      baseCfg,
      createCarRng(13, 0, 3),
      3,
      makeConstCtrl(Number.NaN),
    );

    for (let i = 0; i < 120; i += 1) {
      revSim.step();
      partSim.step();
      fullSim.step();
      expect(() => nanSim.step()).not.toThrow();
    }

    expect(revSim.distanceM).toBeLessThan(-1);
    expect(partSim.distanceM).toBeGreaterThan(0);
    expect(fullSim.distanceM).toBeGreaterThan(partSim.distanceM);
    expect(nanSim.cause).not.toBe('physics_error');
    expect(Math.abs(nanSim.distanceM)).toBeLessThan(0.5);

    revSim.dispose();
    partSim.dispose();
    fullSim.dispose();
    nanSim.dispose();
  });
});
