import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Box, Chain, Vec2, World } from 'planck';
import { describe, expect, it } from 'vitest';
import {
  MORPH_GENE_COUNT,
  SCHEMA_VERSION,
  WHEEL_LOCAL_ACTIVE,
  WHEEL_LOCAL_RADIUS,
  parseSimConfig,
  wheelGeneBase,
  type Genome,
} from '@evodrive/shared';
import { createCarRng, createCarSim, createTrack, createTrackRng } from '../src/index.js';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
const baseCfg = parseSimConfig(
  JSON.parse(readFileSync(resolve(repoRoot, 'config/sim.default.json'), 'utf8')) as unknown,
);

function makeTestGenome(): Genome {
  const morph = new Float32Array(MORPH_GENE_COUNT).fill(0.5);
  for (let i = 0; i < 8; i += 1) morph[8 + i] = 0.25;
  morph[16] = 0.2;
  morph[wheelGeneBase(0) + WHEEL_LOCAL_ACTIVE] = 1;
  morph[wheelGeneBase(0) + WHEEL_LOCAL_RADIUS] = 0.3;
  morph[wheelGeneBase(1) + WHEEL_LOCAL_ACTIVE] = 1;
  morph[wheelGeneBase(1) + WHEEL_LOCAL_RADIUS] = 0.3;
  morph[wheelGeneBase(2) + WHEEL_LOCAL_ACTIVE] = 0;
  morph[wheelGeneBase(3) + WHEEL_LOCAL_ACTIVE] = 0;
  return {
    meta: {
      id: 'g-000000-0000',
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

describe('Physics invariants (docs/12-testing.md §3 — Phase 1: #1, #2, #7)', () => {
  it('Invariant #1 (Determinism): identical inputs yield identical state hash after 600 steps', () => {
    const trackA = createTrack(baseCfg, createTrackRng(7, 0), 0);
    const trackB = createTrack(baseCfg, createTrackRng(7, 0), 0);
    const genome = makeTestGenome();

    const simA = createCarSim(trackA, genome, baseCfg, createCarRng(7, 0, 0), 0);
    const simB = createCarSim(trackB, genome, baseCfg, createCarRng(7, 0, 0), 0);

    for (let i = 0; i < 600; i += 1) {
      simA.step();
      simB.step();
    }

    expect(simA.steps).toBe(simB.steps);
    expect(simA.distanceM).toBe(simB.distanceM);
    expect(simA.computeStateHash()).toBe(simB.computeStateHash());
  });

  it('Invariant #2 (Falling): wheel-less box settles at rest on flat ground after 1 s with y >= ground', () => {
    const world = new World({
      gravity: Vec2(baseCfg.gravity.x, baseCfg.gravity.y),
      allowSleep: baseCfg.allowSleep,
    });
    const ground = world.createBody({ type: 'static' });
    ground.createFixture(new Chain([Vec2(-10, 0), Vec2(20, 0)], false), {
      friction: baseCfg.trackFriction,
      restitution: baseCfg.trackRestitution,
    });

    const halfHeight = 0.5;
    const box = world.createDynamicBody({ position: Vec2(5, 2.0) });
    box.createFixture(new Box(0.5, halfHeight), {
      density: 100,
      friction: 0.6,
      restitution: 0,
    });

    const steps = Math.round(1 / baseCfg.dt);
    for (let i = 0; i < steps; i += 1) {
      world.step(baseCfg.dt, baseCfg.velocityIterations, baseCfg.positionIterations);
    }

    const pos = box.getPosition();
    const vel = box.getLinearVelocity();
    expect(pos.y).toBeGreaterThanOrEqual(0);
    expect(Math.abs(pos.y - halfHeight)).toBeLessThan(0.05);
    expect(Math.abs(vel.x)).toBeLessThan(0.05);
    expect(Math.abs(vel.y)).toBeLessThan(0.05);
  });

  it('Invariant #2b (CarSim settling): zero-throttle CarSim settles stably above flat ground', () => {
    const track = createTrack(baseCfg, createTrackRng(7, 0), 0);
    const zeroCtrl = {
      act(_obs: Float32Array, out: Float32Array): void {
        out.fill(0);
      },
    };
    const sim = createCarSim(track, makeTestGenome(), baseCfg, createCarRng(7, 0, 2), 2, zeroCtrl);
    const steps = Math.round(2 / baseCfg.dt);
    for (let i = 0; i < steps && sim.status === 'alive'; i += 1) {
      sim.step();
    }

    const chassis = sim.getChassisForTest();
    expect(sim.cause).not.toBe('physics_error');
    expect(chassis).not.toBeNull();
    if (chassis) {
      const pos = chassis.getPosition();
      const vel = chassis.getLinearVelocity();
      expect(pos.y).toBeGreaterThanOrEqual(0);
      expect(Math.abs(vel.x)).toBeLessThan(0.15);
      expect(Math.abs(vel.y)).toBeLessThan(0.15);
    }
    sim.dispose();
  });

  it('Invariant #7 (Guards): NaN state and speed > maxSpeedMps trigger physics_error without throwing', () => {
    const track = createTrack(baseCfg, createTrackRng(7, 0), 0);

    // Overspeed guard
    const fastSim = createCarSim(track, makeTestGenome(), baseCfg, createCarRng(7, 0, 0), 0);
    fastSim.getChassisForTest()?.setLinearVelocity(Vec2(baseCfg.maxSpeedMps + 25, 0));
    expect(() => fastSim.step()).not.toThrow();
    expect(fastSim.status).toBe('eliminated');
    expect(fastSim.cause).toBe('physics_error');

    // NaN guard
    const nanSim = createCarSim(track, makeTestGenome(), baseCfg, createCarRng(7, 0, 1), 1);
    nanSim.getChassisForTest()?.setLinearVelocity(Vec2(Number.NaN, 0));
    expect(() => nanSim.step()).not.toThrow();
    expect(nanSim.status).toBe('eliminated');
    expect(nanSim.cause).toBe('physics_error');
  });
});
