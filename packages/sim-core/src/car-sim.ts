import {
  ACTION_DIM,
  ELIMINATION_CAUSE_CODE,
  OBSERVATION_DIM,
  SNAPSHOT_CAR_FLOATS,
  SNAPSHOT_CAUSE_SHIFT,
  SNAPSHOT_FLAG_ALIVE,
  SNAPSHOT_FLAG_ELIMINATED_THIS_STEP,
  SNAPSHOT_FLAG_FINISHED,
  SNAPSHOT_FLAG_LEADER,
  WHEEL_SLOT_COUNT,
  decodeMorph,
  type CarStats,
  type CarStatusKind,
  type EliminationCause,
  type Genome,
  type SimConfig,
} from '@evodrive/shared';
import {
  Circle,
  Chain,
  Polygon,
  Vec2,
  WheelJoint,
  World,
  setTrigImpl,
  type Body,
  type Fixture,
} from 'planck';
import { AutoController, type Controller } from './controller.js';
import { DET_TRIG, detAtan2, detCos, detSin } from './detmath.js';
import type { Rng } from './rng.js';
import type { Track } from './track.js';

let planckTrigInitialized = false;
function ensurePlanckDetTrig(): void {
  if (!planckTrigInitialized) {
    setTrigImpl({ sin: detSin, cos: detCos, atan2: detAtan2 });
    planckTrigInitialized = true;
  }
}
ensurePlanckDetTrig();

const MIN_TRIANGLE_AREA_M2 = 1e-4;
const VEHICLE_GROUP_INDEX = -1;
const TRACK_USER_DATA = 'track';
const CHASSIS_USER_DATA = 'chassis';
const WHEEL_USER_DATA = 'wheel';

const DEFAULT_AUTO_CONTROLLER = new AutoController();

interface ActiveWheelRef {
  readonly slot: number;
  readonly body: Body;
  readonly joint: WheelJoint;
  readonly baseMaxTorqueNm: number;
  readonly radiusM: number;
}

export interface CarPoseSnapshot {
  readonly x: number;
  readonly y: number;
  readonly angleRad: number;
  readonly vxMps: number;
  readonly vyMps: number;
}

export interface CarSim {
  readonly carIndex: number;
  readonly genomeId: string;
  readonly status: CarStatusKind;
  readonly cause: EliminationCause | null;
  readonly steps: number;
  readonly simTimeS: number;
  readonly distanceM: number;
  readonly maxDistanceM: number;
  readonly stats: CarStats | null;
  /** Advances the simulation by one fixed step (cfg.dt). */
  step(): void;
  /** Writes the 20-channel normalized observation vector into `out` (zero allocations). */
  observe(out: Float32Array): void;
  /** Applies a 5-slot normalized action vector to active wheel motors. */
  applyAction(act: Float32Array): void;
  /** Writes 24 floats for this car into `buf` at `offset` and returns `offset + 24`. */
  writeSnapshot(buf: Float32Array, offset: number, isLeader?: boolean): number;
  /** FNV-1a 32-bit hash over chassis + wheel Float64 poses for determinism bisection. */
  computeStateHash(): number;
  /** Releases the Planck world reference immediately. */
  dispose(): void;
  /** Internal world reference for physics guard invariant tests (null after dispose). */
  getWorldForTest(): World | null;
  /** Internal chassis body reference for physics guard invariant tests (null after dispose). */
  getChassisForTest(): Body | null;
}

const TRACK_CHUNK_SEGMENTS = 64;
const TRACK_CHUNK_LOOKAHEAD_M = 40;
const TRACK_CHUNK_LOOKBEHIND_M = 40;

interface TrackChunkDef {
  readonly minX: number;
  readonly maxX: number;
  readonly verts: Vec2[];
  readonly prevVertex: Vec2 | null;
  readonly nextVertex: Vec2 | null;
}

// Cache chunked Planck Vec2[] slices per Track object without mutating shared data.
const TRACK_CHUNKS_CACHE = new WeakMap<Track, readonly TrackChunkDef[]>();

function getTrackChunkDefs(track: Track): readonly TrackChunkDef[] {
  const cached = TRACK_CHUNKS_CACHE.get(track);
  if (cached) {
    return cached;
  }
  const count = track.vertexCount;
  const allVerts = new Array<Vec2>(count);
  for (let i = 0; i < count; i += 1) {
    allVerts[i] = Vec2(track.xs[i] ?? 0, track.ys[i] ?? 0);
  }
  const chunks: TrackChunkDef[] = [];
  const lastIdx = count - 1;
  for (let startIdx = 0; startIdx < lastIdx; startIdx += TRACK_CHUNK_SEGMENTS) {
    const endIdx = Math.min(lastIdx, startIdx + TRACK_CHUNK_SEGMENTS);
    const verts = allVerts.slice(startIdx, endIdx + 1);
    const prevVertex = startIdx > 0 ? (allVerts[startIdx - 1] ?? null) : null;
    const nextVertex = endIdx < lastIdx ? (allVerts[endIdx + 1] ?? null) : null;
    chunks.push({
      minX: track.xs[startIdx] ?? 0,
      maxX: track.xs[endIdx] ?? 0,
      verts,
      prevVertex,
      nextVertex,
    });
  }
  TRACK_CHUNKS_CACHE.set(track, chunks);
  return chunks;
}

function clamp(v: number, lo: number, hi: number): number {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

function hashFloat64(hash: number, view: DataView, scratch: number): number {
  view.setFloat64(0, scratch, true);
  let h = hash;
  for (let i = 0; i < 8; i += 1) {
    h ^= view.getUint8(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * Creates an isolated per-car Planck.js simulation (ADR-001, docs/02-sim-core.md §4–8).
 * Each vehicle owns its own World instance; cars never collide with each other.
 */
export function createCarSim(
  track: Track,
  genome: Genome,
  cfg: SimConfig,
  _carRng: Rng,
  carIndex = 0,
  controller: Controller = DEFAULT_AUTO_CONTROLLER,
): CarSim {
  ensurePlanckDetTrig();
  const decoded = decodeMorph(genome.morph, DET_TRIG, { era: 1 });
  const gravityYAbs = Math.max(0.01, Math.abs(cfg.gravity.y));

  let world: World | null = new World({
    gravity: Vec2(cfg.gravity.x, cfg.gravity.y),
    allowSleep: cfg.allowSleep,
  });

  // Ground body with chunked ChainShapes and ghost vertices (prevents ghost collisions at seams
  // while keeping per-car broadphase trees tiny: ~64-192 segments instead of 2,100+).
  const chunkDefs = getTrackChunkDefs(track);
  const lastChunkIdx = chunkDefs.length - 1;
  const loadedChunks: (Fixture | null)[] = new Array<Fixture | null>(chunkDefs.length).fill(null);
  let loadedMinIdx = 0;
  let loadedMaxIdx = -1;
  let groundBodyRef: Body | null = world.createBody({ type: 'static' });
  groundBodyRef.setUserData(TRACK_USER_DATA);

  function ensureTrackChunks(carX: number): void {
    const gb = groundBodyRef;
    if (!gb || lastChunkIdx < 0) return;

    const minNeedX = carX - TRACK_CHUNK_LOOKBEHIND_M;
    const maxNeedX = carX + TRACK_CHUNK_LOOKAHEAD_M;

    if (loadedMaxIdx >= loadedMinIdx) {
      const minChunk = chunkDefs[loadedMinIdx];
      const maxChunk = chunkDefs[loadedMaxIdx];
      const needLoadLeft = loadedMinIdx > 0 && minChunk !== undefined && minChunk.minX > minNeedX;
      const needLoadRight =
        loadedMaxIdx < lastChunkIdx && maxChunk !== undefined && maxChunk.maxX < maxNeedX;
      const needDropLeft =
        loadedMinIdx < loadedMaxIdx && minChunk !== undefined && minChunk.maxX < minNeedX;
      const needDropRight =
        loadedMaxIdx > loadedMinIdx && maxChunk !== undefined && maxChunk.minX > maxNeedX;
      if (!needLoadLeft && !needLoadRight && !needDropLeft && !needDropRight) {
        return;
      }
    }

    let wantMin = -1;
    let wantMax = -1;
    for (let i = 0; i <= lastChunkIdx; i += 1) {
      const def = chunkDefs[i];
      if (!def) continue;
      if (def.maxX >= minNeedX && def.minX <= maxNeedX) {
        if (wantMin === -1) wantMin = i;
        wantMax = i;
      }
    }
    if (wantMin === -1) {
      wantMin = carX < (chunkDefs[0]?.minX ?? 0) ? 0 : lastChunkIdx;
      wantMax = wantMin;
    }

    // Destroy fixtures outside [wantMin, wantMax]
    for (let i = loadedMinIdx; i <= loadedMaxIdx; i += 1) {
      if (i < wantMin || i > wantMax) {
        const fix = loadedChunks[i];
        if (fix) {
          gb.destroyFixture(fix);
          loadedChunks[i] = null;
        }
      }
    }

    // Create missing fixtures inside [wantMin, wantMax]
    for (let i = wantMin; i <= wantMax; i += 1) {
      if (loadedChunks[i] !== null) continue;
      const def = chunkDefs[i];
      if (!def) continue;
      const chain = new Chain(def.verts, false);
      if (def.prevVertex) chain.setPrevVertex(def.prevVertex);
      if (def.nextVertex) chain.setNextVertex(def.nextVertex);
      loadedChunks[i] = gb.createFixture(chain, {
        friction: cfg.trackFriction,
        restitution: cfg.trackRestitution,
        userData: TRACK_USER_DATA,
      });
    }

    loadedMinIdx = wantMin;
    loadedMaxIdx = wantMax;
  }

  const spawnX = cfg.track.spawnXM;
  const spawnY = track.sampleGroundYAt(spawnX) + cfg.track.spawnHeightOffsetM;
  ensureTrackChunks(spawnX);

  // Dynamic chassis body made of 8 CCW polar triangle fixtures
  const chassis: Body | null = world.createDynamicBody({
    position: Vec2(spawnX, spawnY),
    angle: 0,
    userData: CHASSIS_USER_DATA,
  });

  const origin = Vec2(0, 0);
  const verts = decoded.chassisVertices;
  let validTriangleCount = 0;
  for (let i = 0; i < verts.length; i += 1) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    if (!a || !b) continue;
    const area = 0.5 * (a.x * b.y - b.x * a.y);
    if (area > MIN_TRIANGLE_AREA_M2) {
      chassis.createFixture(new Polygon([origin, Vec2(a.x, a.y), Vec2(b.x, b.y)]), {
        density: decoded.chassisDensityKgM2,
        friction: 0.5,
        restitution: 0.1,
        filterGroupIndex: VEHICLE_GROUP_INDEX,
        userData: CHASSIS_USER_DATA,
      });
      validTriangleCount += 1;
    }
  }
  if (validTriangleCount === 0) {
    // Safety fallback triangle (should never trigger after repairMorph)
    chassis.createFixture(new Polygon([origin, Vec2(0.5, 0), Vec2(0, 0.5)]), {
      density: decoded.chassisDensityKgM2,
      friction: 0.5,
      restitution: 0.1,
      filterGroupIndex: VEHICLE_GROUP_INDEX,
      userData: CHASSIS_USER_DATA,
    });
  }

  // Active circular wheels attached via WheelJoint suspensions
  const activeWheels: ActiveWheelRef[] = [];
  const wheelBySlot: (ActiveWheelRef | null)[] = [null, null, null, null];
  const sinClimb = detSin(cfg.vehicle.autoClimbAngleRad);
  const targetOmega = cfg.vehicle.autoTargetWheelSpeedRadPerSec;

  for (const w of decoded.wheels) {
    if (!w.active) continue;
    const anchorVert = verts[w.vertexIndex];
    if (!anchorVert) continue;

    const anchorWorld = Vec2(spawnX + anchorVert.x, spawnY + anchorVert.y);
    const wheelBody = world.createDynamicBody({
      position: anchorWorld,
      angle: 0,
      userData: WHEEL_USER_DATA,
    });
    wheelBody.createFixture(new Circle(w.radiusM), {
      density: w.densityKgM2,
      friction: w.friction,
      restitution: 0.1,
      filterGroupIndex: VEHICLE_GROUP_INDEX,
      userData: WHEEL_USER_DATA,
    });

    const axis = Vec2(detCos(w.axleAngleRad), detSin(w.axleAngleRad));
    const maxMotorTorque = (decoded.totalMassKg * gravityYAbs * sinClimb) / w.radiusM;
    // Clamp frequencyHz safely below Nyquist limit for 60 Hz step
    const frequencyHz = Math.min(15, cfg.vehicle.baseSuspensionFreqHz * w.stiffnessMul);
    const dampingRatio = cfg.vehicle.baseSuspensionDampingRatio * w.dampingMul;

    const joint = world.createJoint(
      new WheelJoint(
        {
          enableMotor: true,
          maxMotorTorque,
          motorSpeed: -targetOmega,
          frequencyHz,
          dampingRatio,
        },
        chassis,
        wheelBody,
        anchorWorld,
        axis,
      ),
    );
    if (joint) {
      const ref: ActiveWheelRef = {
        slot: w.slot,
        body: wheelBody,
        joint,
        baseMaxTorqueNm: maxMotorTorque,
        radiusM: w.radiusM,
      };
      activeWheels.push(ref);
      wheelBySlot[w.slot] = ref;
    }
  }

  // Pre-allocated hot-loop buffers (no per-step heap allocations)
  const obsBuf = new Float32Array(OBSERVATION_DIM);
  const actBuf = new Float32Array(ACTION_DIM);
  const hashScratch = new DataView(new ArrayBuffer(8));
  const stuckWindowSteps = Math.max(1, Math.round(cfg.elimination.stuckWindowS / cfg.dt));
  const progressHistory = new Float32Array(stuckWindowSteps);
  const flippedStepsRequired = Math.max(1, Math.round(cfg.elimination.flippedDurationS / cfg.dt));

  // Pre-allocated cached poses so snapshot writes stay valid even after disposal
  let cachedX = spawnX;
  let cachedY = spawnY;
  let cachedAngle = 0;
  let cachedVx = 0;
  let cachedVy = 0;
  const cachedWheelX = new Float32Array(WHEEL_SLOT_COUNT).fill(Number.NaN);
  const cachedWheelY = new Float32Array(WHEEL_SLOT_COUNT).fill(Number.NaN);
  const cachedWheelA = new Float32Array(WHEEL_SLOT_COUNT).fill(Number.NaN);

  for (let i = 0; i < activeWheels.length; i += 1) {
    const ref = activeWheels[i];
    if (!ref) continue;
    const p = ref.body.getPosition();
    cachedWheelX[ref.slot] = p.x;
    cachedWheelY[ref.slot] = p.y;
    cachedWheelA[ref.slot] = ref.body.getAngle();
  }

  let status: CarStatusKind = 'alive';
  let cause: EliminationCause | null = null;
  let steps = 0;
  let distanceM = 0;
  let maxDistanceM = 0;
  let flippedSteps = 0;
  let currentThrottle = 1;
  let eliminatedThisStep = false;
  let stats: CarStats | null = null;
  let chassisBodyRef: Body | null = chassis;

  function isWheelTouchingTrack(body: Body): boolean {
    let edge = body.getContactList();
    while (edge !== null) {
      const contact = edge.contact;
      if (contact.isTouching()) {
        const uA = contact.getFixtureA().getUserData();
        const uB = contact.getFixtureB().getUserData();
        if (uA === TRACK_USER_DATA || uB === TRACK_USER_DATA) {
          return true;
        }
      }
      edge = edge.next;
    }
    return false;
  }

  function observe(out: Float32Array): void {
    const oc = cfg.observation;
    const curW = world;
    const curC = chassisBodyRef;
    if (!curW || !curC || status !== 'alive') {
      out.fill(0);
      if (out.length >= OBSERVATION_DIM) {
        out[19] = 1;
      }
      return;
    }

    const pos = curC.getPosition();
    const vel = curC.getLinearVelocity();
    const angle = curC.getAngle();
    const angVel = curC.getAngularVelocity();

    out[0] = clamp(vel.x / oc.speedNormMps, -1, 1);
    out[1] = clamp(vel.y / oc.speedNormMps, -1, 1);
    out[2] = detSin(angle);
    out[3] = detCos(angle);
    out[4] = clamp(angVel / oc.angularVelNormRadPerSec, -1, 1);

    for (let s = 0; s < WHEEL_SLOT_COUNT; s += 1) {
      const wRef = wheelBySlot[s];
      out[5 + s] = wRef && isWheelTouchingTrack(wRef.body) ? 1 : 0;
    }

    // Exact ground height query on monotonic-x track (equivalent to downward raycast, zero broadphase cost)
    let groundDist = cfg.vehicle.groundRayLengthM;
    if (pos.x >= 0 && pos.x <= track.finishXM) {
      const groundY = track.sampleGroundYAt(pos.x);
      groundDist = clamp(pos.y - groundY, 0, cfg.vehicle.groundRayLengthM);
    }
    out[9] = clamp(groundDist / oc.groundDistNormM, 0, 1);

    // 5 lookahead slopes via binary search on shared track arrays (no raycasts)
    track.sampleLookaheadSlopes(pos.x, cfg.track.lookaheadDistancesM, out, 10);

    // Reserved channels for later phases: energyRatio(15), wind(16,17), pdmRisk(18), bias(19)
    out[15] = 0;
    out[16] = 0;
    out[17] = 0;
    out[18] = 0;
    out[19] = 1;
  }

  function applyAction(act: Float32Array): void {
    const rawThrottle = act[0] ?? 0;
    const throttle = Number.isFinite(rawThrottle) ? clamp(rawThrottle, -1, 1) : 0;
    currentThrottle = throttle;

    const absThrottle = Math.abs(throttle);
    const speed = throttle === 0 ? 0 : throttle > 0 ? -targetOmega : targetOmega;
    for (let i = 0; i < activeWheels.length; i += 1) {
      const ref = activeWheels[i];
      if (!ref) continue;
      ref.joint.setMotorSpeed(speed);
      ref.joint.setMaxMotorTorque(ref.baseMaxTorqueNm * (throttle === 0 ? 0 : absThrottle));
    }
  }

  function finishWith(endCause: EliminationCause): void {
    const isFinished = endCause === 'finished';
    status = isFinished ? 'finished' : 'eliminated';
    cause = endCause;
    eliminatedThisStep = true;
    stats = {
      carIndex,
      genomeId: genome.meta.id,
      status: isFinished ? 'finished' : 'eliminated',
      cause: endCause,
      distanceM: Number.isFinite(distanceM) ? distanceM : maxDistanceM,
      maxDistanceM,
      timeS: steps * cfg.dt,
      steps,
      finalX: cachedX,
      finalY: cachedY,
      finalAngleRad: cachedAngle,
      finalVxMps: cachedVx,
      finalVyMps: cachedVy,
      energyUsedKJ: null,
    };
    dispose();
  }

  function dispose(): void {
    world = null;
    groundBodyRef = null;
    chassisBodyRef = null;
  }

  function syncCachedPoses(): boolean {
    const curC = chassisBodyRef;
    if (!curC) return false;
    const pos = curC.getPosition();
    const vel = curC.getLinearVelocity();
    const ang = curC.getAngle();

    if (
      !Number.isFinite(pos.x) ||
      !Number.isFinite(pos.y) ||
      !Number.isFinite(ang) ||
      !Number.isFinite(vel.x) ||
      !Number.isFinite(vel.y)
    ) {
      return false;
    }

    cachedX = pos.x;
    cachedY = pos.y;
    cachedAngle = ang;
    cachedVx = vel.x;
    cachedVy = vel.y;

    for (let i = 0; i < activeWheels.length; i += 1) {
      const ref = activeWheels[i];
      if (!ref) continue;
      const wp = ref.body.getPosition();
      const wa = ref.body.getAngle();
      if (!Number.isFinite(wp.x) || !Number.isFinite(wp.y) || !Number.isFinite(wa)) {
        return false;
      }
      cachedWheelX[ref.slot] = wp.x;
      cachedWheelY[ref.slot] = wp.y;
      cachedWheelA[ref.slot] = wa;
    }

    return true;
  }

  function step(): void {
    const curW = world;
    const curC = chassisBodyRef;
    if (status !== 'alive' || !curW || !curC) {
      return;
    }

    // Pre-step guard catches externally corrupted NaN / overspeed states
    if (!syncCachedPoses()) {
      finishWith('physics_error');
      return;
    }
    const preSpeedSq = cachedVx * cachedVx + cachedVy * cachedVy;
    if (preSpeedSq > cfg.maxSpeedMps * cfg.maxSpeedMps) {
      finishWith('physics_error');
      return;
    }

    // Control runs at 20 Hz (every controlPeriodSteps = 3 physics steps)
    if (steps % cfg.vehicle.controlPeriodSteps === 0) {
      observe(obsBuf);
      controller.act(obsBuf, actBuf);
      applyAction(actBuf);
    }

    ensureTrackChunks(cachedX);
    curW.step(cfg.dt, cfg.velocityIterations, cfg.positionIterations);
    steps += 1;

    if (!syncCachedPoses()) {
      finishWith('physics_error');
      return;
    }

    const speedSq = cachedVx * cachedVx + cachedVy * cachedVy;
    if (speedSq > cfg.maxSpeedMps * cfg.maxSpeedMps) {
      finishWith('physics_error');
      return;
    }

    distanceM = cachedX - spawnX;
    if (distanceM > maxDistanceM) {
      maxDistanceM = distanceM;
    }

    // Ring buffer tracks progress advancement over stuckWindowS
    const ringIdx = (steps - 1) % stuckWindowSteps;
    const oldestMax = progressHistory[ringIdx] ?? 0;
    progressHistory[ringIdx] = maxDistanceM;

    if (cachedX >= track.finishXM) {
      finishWith('finished');
      return;
    }

    if (cachedY < cfg.elimination.fellYM) {
      finishWith('fell');
      return;
    }

    // Up vector dot world up (0, 1) = cos(angle)
    if (detCos(cachedAngle) < cfg.elimination.flippedDotThreshold) {
      flippedSteps += 1;
      if (flippedSteps >= flippedStepsRequired) {
        finishWith('flipped');
        return;
      }
    } else {
      flippedSteps = 0;
    }

    if (steps >= stuckWindowSteps && maxDistanceM - oldestMax < cfg.elimination.stuckMinAdvanceM) {
      finishWith('stuck');
      return;
    }

    if (steps * cfg.dt >= cfg.elimination.timeoutS) {
      finishWith('timeout');
    }
  }

  function writeSnapshot(buf: Float32Array, offset: number, isLeader = false): number {
    let flags = 0;
    if (status === 'alive') flags |= SNAPSHOT_FLAG_ALIVE;
    if (isLeader) flags |= SNAPSHOT_FLAG_LEADER;
    if (eliminatedThisStep) flags |= SNAPSHOT_FLAG_ELIMINATED_THIS_STEP;
    if (status === 'finished') flags |= SNAPSHOT_FLAG_FINISHED;
    if (cause !== null) {
      flags |= ELIMINATION_CAUSE_CODE[cause] << SNAPSHOT_CAUSE_SHIFT;
    }

    buf[offset + 0] = carIndex;
    buf[offset + 1] = flags;
    buf[offset + 2] = cachedX;
    buf[offset + 3] = cachedY;
    buf[offset + 4] = cachedAngle;
    buf[offset + 5] = cachedVx;
    buf[offset + 6] = cachedVy;

    for (let s = 0; s < WHEEL_SLOT_COUNT; s += 1) {
      const base = offset + 7 + s * 3;
      buf[base + 0] = cachedWheelX[s] ?? Number.NaN;
      buf[base + 1] = cachedWheelY[s] ?? Number.NaN;
      buf[base + 2] = cachedWheelA[s] ?? Number.NaN;
    }

    buf[offset + 19] = 0; // energyRatio (Phase 4)
    buf[offset + 20] = 0; // p5 failure probability (Phase 5)
    buf[offset + 21] = currentThrottle;
    buf[offset + 22] = 0;
    buf[offset + 23] = 0;

    eliminatedThisStep = false;
    return offset + SNAPSHOT_CAR_FLOATS;
  }

  function computeStateHash(): number {
    let h = 0x811c9dc5;
    h = hashFloat64(h, hashScratch, cachedX);
    h = hashFloat64(h, hashScratch, cachedY);
    h = hashFloat64(h, hashScratch, cachedAngle);
    h = hashFloat64(h, hashScratch, cachedVx);
    h = hashFloat64(h, hashScratch, cachedVy);
    for (let s = 0; s < WHEEL_SLOT_COUNT; s += 1) {
      const wx = cachedWheelX[s];
      if (wx !== undefined && Number.isFinite(wx)) {
        h = hashFloat64(h, hashScratch, wx);
        h = hashFloat64(h, hashScratch, cachedWheelY[s] ?? 0);
        h = hashFloat64(h, hashScratch, cachedWheelA[s] ?? 0);
      }
    }
    return h >>> 0;
  }

  return {
    carIndex,
    genomeId: genome.meta.id,
    get status() {
      return status;
    },
    get cause() {
      return cause;
    },
    get steps() {
      return steps;
    },
    get simTimeS() {
      return steps * cfg.dt;
    },
    get distanceM() {
      return distanceM;
    },
    get maxDistanceM() {
      return maxDistanceM;
    },
    get stats() {
      return stats;
    },
    step,
    observe,
    applyAction,
    writeSnapshot,
    computeStateHash,
    dispose,
    getWorldForTest() {
      return world;
    },
    getChassisForTest() {
      return chassisBodyRef;
    },
  };
}
