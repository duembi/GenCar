import { deserializeGenome } from '@evodrive/evo';
import {
  SNAPSHOT_CAR_FLOATS,
  SNAPSHOT_HEADER_FLOATS,
  type CarStats,
  type RunnerToWorkerMessage,
  type SimConfig,
  type SpeedMode,
  type WorkerToRunnerMessage,
} from '@evodrive/shared';
import {
  createCarRng,
  createCarSim,
  createTrack,
  createTrackRng,
  type CarSim,
  type Track,
} from '@evodrive/sim-core';

import type { TransferBuffer } from './worker-like.js';

export interface SimWorkerHost {
  postMessage(message: WorkerToRunnerMessage, transfer?: TransferBuffer[]): void;
  nowMs(): number;
  schedule(fn: () => void): void;
  heapUsedBytes?(forceGc?: boolean): number | null;
}

const UNLIMITED_CHUNK_STEPS = 200;

/**
 * Runtime-agnostic simulation worker state machine shared identically by
 * Node worker_threads and Browser Web Workers.
 */
export function attachSimWorkerCore(host: SimWorkerHost): (msg: RunnerToWorkerMessage) => void {
  let workerId = 0;
  let config: SimConfig | null = null;
  let runSeed = 0;
  let track: Track | null = null;

  let currentGeneration = 0;
  let cars: CarSim[] = [];
  let finishedResults: (CarStats | null)[] = [];
  let aliveCount = 0;
  let totalSimSteps = 0;
  let genSteps = 0;
  let frameSeq = 0;
  let maxSteps: number | undefined;
  let stepTimings: Float64Array | null = null;
  let aliveCountsPerStep: Uint16Array | null = null;
  let shardHeapDeltaBytes: number | null | undefined = undefined;

  let speedMode: SpeedMode = { kind: 'unlimited' };
  let focusSet: Set<number> | null = null;
  let paused = false;
  let running = false;
  let scheduled = false;

  function emitError(err: unknown, carIndex?: number): void {
    const message = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    host.postMessage({
      type: 'error',
      workerId,
      message,
      ...(stack !== undefined ? { stack } : {}),
      ...(carIndex !== undefined ? { carIndex } : {}),
    });
  }

  function schedulePump(): void {
    if (!running || paused || scheduled) {
      return;
    }
    scheduled = true;
    host.schedule(() => {
      scheduled = false;
      pump();
    });
  }

  function emitSnapshot(): void {
    if (!config || cars.length === 0) return;

    const selected: CarSim[] = [];
    let leaderIdx = -1;
    let leaderMaxDist = -Infinity;

    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      if (!car) continue;
      if (car.status === 'alive' && car.maxDistanceM > leaderMaxDist) {
        leaderMaxDist = car.maxDistanceM;
        leaderIdx = i;
      }
      if (focusSet === null || focusSet.has(car.carIndex)) {
        selected.push(car);
      }
    }

    const leaderCarIndex = leaderIdx >= 0 ? (cars[leaderIdx]?.carIndex ?? -1) : -1;
    const buffer = new Float32Array(SNAPSHOT_HEADER_FLOATS + selected.length * SNAPSHOT_CAR_FLOATS);
    buffer[0] = genSteps * config.dt;
    buffer[1] = currentGeneration;
    buffer[2] = aliveCount;
    buffer[3] = selected.length;

    let offset: number = SNAPSHOT_HEADER_FLOATS;
    for (let i = 0; i < selected.length; i += 1) {
      const car = selected[i];
      if (!car) continue;
      const isLeader = leaderIdx >= 0 && cars[leaderIdx] === car;
      offset = car.writeSnapshot(buffer, offset, isLeader);
    }

    host.postMessage(
      {
        type: 'snapshot',
        workerId,
        frameSeq,
        aliveCount,
        leaderCarIndex,
        leaderMaxDist: leaderIdx >= 0 ? leaderMaxDist : Number.NEGATIVE_INFINITY,
        buffer,
      },
      [buffer.buffer],
    );
    frameSeq += 1;
  }

  function finishGeneration(): void {
    running = false;
    const cfg = config;
    const results: CarStats[] = [];

    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const existing = finishedResults[i];
      if (existing) {
        results.push(existing);
      } else if (car) {
        const dt = cfg?.dt ?? 1 / 60;
        const snapBuf = new Float32Array(SNAPSHOT_CAR_FLOATS);
        car.writeSnapshot(snapBuf, 0, false);
        results.push({
          carIndex: car.carIndex,
          genomeId: car.genomeId,
          status: car.status === 'finished' ? 'finished' : 'eliminated',
          cause: car.cause ?? 'timeout',
          distanceM: car.distanceM,
          maxDistanceM: car.maxDistanceM,
          timeS: car.steps * dt,
          steps: car.steps,
          finalX: snapBuf[2] ?? 0,
          finalY: snapBuf[3] ?? 0,
          finalAngleRad: snapBuf[4] ?? 0,
          finalVxMps: snapBuf[5] ?? 0,
          finalVyMps: snapBuf[6] ?? 0,
          energyUsedKJ: null,
        });
        car.dispose();
      }
    }

    results.sort((a, b) => a.carIndex - b.carIndex);

    const timings = stepTimings ? stepTimings.subarray(0, genSteps) : undefined;
    // Copy slices to standalone transferable typed arrays if recording timings
    let timingOut: Float64Array | undefined;
    let aliveOut: Uint16Array | undefined;
    const transfer: TransferBuffer[] = [];
    if (timings !== undefined) {
      const ab = new ArrayBuffer(timings.byteLength);
      timingOut = new Float64Array(ab);
      timingOut.set(timings);
      transfer.push(ab);
    }
    if (aliveCountsPerStep !== null) {
      const aliveSlice = aliveCountsPerStep.subarray(0, genSteps);
      const ab = new ArrayBuffer(aliveSlice.byteLength);
      aliveOut = new Uint16Array(ab);
      aliveOut.set(aliveSlice);
      transfer.push(ab);
    }

    host.postMessage(
      {
        type: 'generationDone',
        workerId,
        generation: currentGeneration,
        simSteps: totalSimSteps,
        results,
        ...(timingOut !== undefined ? { stepTimingsMs: timingOut } : {}),
        ...(aliveOut !== undefined ? { aliveCountsPerStep: aliveOut } : {}),
        ...(shardHeapDeltaBytes !== undefined ? { heapDeltaBytes: shardHeapDeltaBytes } : {}),
      },
      transfer,
    );

    cars = [];
    finishedResults = [];
    stepTimings = null;
    aliveCountsPerStep = null;
    shardHeapDeltaBytes = undefined;
  }

  function advanceOneStep(): void {
    if (aliveCountsPerStep && genSteps < aliveCountsPerStep.length) {
      aliveCountsPerStep[genSteps] = aliveCount;
    }
    const t0 = stepTimings ? host.nowMs() : 0;

    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      if (!car || car.status !== 'alive') continue;
      car.step();
      totalSimSteps += 1;

      if (car.status !== 'alive') {
        aliveCount -= 1;
        const result = car.stats;
        if (result) {
          finishedResults[i] = result;
          host.postMessage({ type: 'carFinished', workerId, result });
        }
      }
    }

    if (stepTimings && genSteps < stepTimings.length) {
      stepTimings[genSteps] = host.nowMs() - t0;
    }
    genSteps += 1;
  }

  function pump(): void {
    if (!running || paused) {
      return;
    }
    try {
      const budget = speedMode.kind === 'stepsPerFrame' ? speedMode.steps : UNLIMITED_CHUNK_STEPS;

      for (let s = 0; s < budget; s += 1) {
        if (aliveCount <= 0) {
          break;
        }
        if (maxSteps !== undefined && genSteps >= maxSteps) {
          break;
        }
        advanceOneStep();
      }

      if (speedMode.kind === 'stepsPerFrame') {
        emitSnapshot();
      }

      if (aliveCount <= 0 || (maxSteps !== undefined && genSteps >= maxSteps)) {
        finishGeneration();
        return;
      }

      schedulePump();
    } catch (err) {
      running = false;
      emitError(err);
    }
  }

  return function handleMessage(msg: RunnerToWorkerMessage): void {
    try {
      switch (msg.type) {
        case 'init': {
          workerId = msg.workerId;
          config = msg.config;
          runSeed = msg.runSeed;
          track = createTrack(msg.config, createTrackRng(msg.runSeed, msg.trackId), msg.trackId);
          host.postMessage({ type: 'ready', workerId });
          break;
        }

        case 'startGeneration': {
          if (!config || !track) {
            throw new Error('Worker received startGeneration before init');
          }
          // Dispose any leftover cars
          for (const c of cars) {
            c.dispose();
          }

          currentGeneration = msg.generation;
          maxSteps = msg.maxSteps;
          genSteps = 0;
          frameSeq = 0;
          totalSimSteps = 0;
          shardHeapDeltaBytes = undefined;

          const count = msg.genomes.length;
          cars = new Array<CarSim>(count);
          finishedResults = new Array<CarStats | null>(count).fill(null);
          aliveCount = count;

          if (msg.recordStepTimings) {
            const cap = maxSteps ?? Math.ceil(config.elimination.timeoutS / config.dt) + 1;
            stepTimings = new Float64Array(cap);
            aliveCountsPerStep = new Uint16Array(cap);
          } else {
            stepTimings = null;
            aliveCountsPerStep = null;
          }

          const heapBefore =
            msg.measureHeap && host.heapUsedBytes ? host.heapUsedBytes(true) : null;

          for (let i = 0; i < count; i += 1) {
            const genomeJson = msg.genomes[i];
            const carIndex = msg.carIndices[i];
            if (!genomeJson || carIndex === undefined) {
              throw new Error(`Missing genome or carIndex at slot ${String(i)}`);
            }
            const genome = deserializeGenome(genomeJson);
            // Stream keyed strictly by (generation, carIndex), NEVER workerId.
            const carRng = createCarRng(runSeed, msg.generation, carIndex);
            cars[i] = createCarSim(track, genome, config, carRng, carIndex);
          }

          if (msg.measureHeap) {
            const heapAfter = host.heapUsedBytes ? host.heapUsedBytes(true) : null;
            shardHeapDeltaBytes =
              heapBefore !== null && heapAfter !== null
                ? Math.max(0, heapAfter - heapBefore)
                : null;
          }

          running = true;
          if (count === 0 || (maxSteps !== undefined && maxSteps <= 0)) {
            finishGeneration();
            return;
          }
          schedulePump();
          break;
        }

        case 'setSpeed': {
          speedMode = msg.speed;
          break;
        }

        case 'setFocus': {
          focusSet = new Set(msg.carIndices);
          break;
        }

        case 'pause': {
          paused = true;
          break;
        }

        case 'resume': {
          if (paused) {
            paused = false;
            schedulePump();
          }
          break;
        }
      }
    } catch (err) {
      emitError(err);
    }
  };
}
