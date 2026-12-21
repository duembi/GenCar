import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { randomGenome } from '@evodrive/evo';
import {
  SNAPSHOT_CAR_FLOATS,
  SNAPSHOT_FLAG_ALIVE,
  SNAPSHOT_FLAG_LEADER,
  SNAPSHOT_HEADER_FLOATS,
  parseSimConfig,
  type CarStats,
  type RunnerToWorkerMessage,
  type WorkerToRunnerMessage,
} from '@evodrive/shared';
import { createInitRng } from '@evodrive/sim-core';
import { WorkerPool, createNodeWorkerFactory, type WorkerLike } from '../src/index.js';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
const baseCfg = parseSimConfig(
  JSON.parse(readFileSync(resolve(repoRoot, 'config/sim.default.json'), 'utf8')) as unknown,
);

function digestDistances(results: readonly CarStats[]): string {
  const buf = new Float64Array(results.length);
  for (let i = 0; i < results.length; i += 1) {
    buf[i] = results[i]?.distanceM ?? Number.NaN;
  }
  return createHash('sha256')
    .update(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength))
    .digest('hex');
}

describe('WorkerPool determinism and speed modes', () => {
  it('produces bit-identical results across Worker count 1 vs 4', async () => {
    const rng = createInitRng(7);
    const genomes = Array.from({ length: 20 }, (_, i) => randomGenome(rng, baseCfg.vehicle, 0, i));
    const factory = createNodeWorkerFactory();

    const pool1 = new WorkerPool(factory, 1);
    const pool4 = new WorkerPool(factory, 4);
    try {
      await pool1.init(baseCfg, 7, 0);
      await pool4.init(baseCfg, 7, 0);

      const res1 = await pool1.runGeneration(0, genomes, { maxSteps: 300 });
      const res4 = await pool4.runGeneration(0, genomes, { maxSteps: 300 });

      expect(res1.results).toHaveLength(20);
      expect(res4.results).toHaveLength(20);
      expect(digestDistances(res4.results)).toBe(digestDistances(res1.results));
      expect(res4.results).toEqual(res1.results);
    } finally {
      await pool1.dispose();
      await pool4.dispose();
    }
  }, 20_000);

  it('merges 4-worker snapshots with global aliveCount, ascending carIndex, and exactly 1 leader', async () => {
    const rng = createInitRng(99);
    const genomes = Array.from({ length: 12 }, (_, i) => randomGenome(rng, baseCfg.vehicle, 0, i));
    const factory = createNodeWorkerFactory();

    const poolUnlimited = new WorkerPool(factory, 4);
    const poolStepped = new WorkerPool(factory, 4);
    const snapshots: Float32Array[] = [];
    poolStepped.onSnapshot((buf) => {
      snapshots.push(buf);
    });

    try {
      await poolUnlimited.init(baseCfg, 99, 0);
      await poolStepped.init(baseCfg, 99, 0);

      const resU = await poolUnlimited.runGeneration(0, genomes, {
        maxSteps: 160,
        speed: { kind: 'unlimited' },
      });
      const resS = await poolStepped.runGeneration(0, genomes, {
        maxSteps: 160,
        speed: { kind: 'stepsPerFrame', steps: 20 },
      });

      expect(snapshots.length).toBeGreaterThan(0);
      for (const snap of snapshots) {
        const globalAlive = snap[2] ?? -1;
        const recordCount = snap[3] ?? -1;
        expect(snap.length).toBe(SNAPSHOT_HEADER_FLOATS + recordCount * SNAPSHOT_CAR_FLOATS);

        let aliveSeen = 0;
        let leaderSeen = 0;
        let prevCarIdx = -1;
        for (let i = 0; i < recordCount; i += 1) {
          const offset = SNAPSHOT_HEADER_FLOATS + i * SNAPSHOT_CAR_FLOATS;
          const carIndex = snap[offset] ?? -1;
          const flags = snap[offset + 1] ?? 0;
          expect(carIndex).toBeGreaterThan(prevCarIdx);
          prevCarIdx = carIndex;
          if ((flags & SNAPSHOT_FLAG_ALIVE) !== 0) aliveSeen += 1;
          if ((flags & SNAPSHOT_FLAG_LEADER) !== 0) leaderSeen += 1;
        }
        expect(aliveSeen).toBe(globalAlive);
        expect(leaderSeen).toBe(globalAlive > 0 ? 1 : 0);
      }
      expect(resS.results).toEqual(resU.results);
    } finally {
      await poolUnlimited.dispose();
      await poolStepped.dispose();
    }
  }, 20_000);

  it('filters snapshot records with setFocus while keeping global aliveCount', async () => {
    const rng = createInitRng(11);
    const genomes = Array.from({ length: 8 }, (_, i) => randomGenome(rng, baseCfg.vehicle, 0, i));
    const pool = new WorkerPool(createNodeWorkerFactory(), 4);
    const snapshots: Float32Array[] = [];
    pool.onSnapshot((buf) => snapshots.push(buf));

    try {
      await pool.init(baseCfg, 11, 0);
      pool.setFocus([0, 5]);
      await pool.runGeneration(0, genomes, {
        maxSteps: 60,
        speed: { kind: 'stepsPerFrame', steps: 20 },
      });

      expect(snapshots.length).toBeGreaterThan(0);
      for (const snap of snapshots) {
        const globalAlive = snap[2] ?? 0;
        const recordCount = snap[3] ?? 0;
        expect(globalAlive).toBeGreaterThanOrEqual(recordCount);
        expect(recordCount).toBe(2);
        const ids = [
          snap[SNAPSHOT_HEADER_FLOATS] ?? -1,
          snap[SNAPSHOT_HEADER_FLOATS + SNAPSHOT_CAR_FLOATS] ?? -1,
        ];
        expect(ids).toEqual([0, 5]);
      }
    } finally {
      await pool.dispose();
    }
  }, 20_000);

  it('pauses and resumes cleanly without changing deterministic results', async () => {
    const rng = createInitRng(5);
    const genomes = Array.from({ length: 6 }, (_, i) => randomGenome(rng, baseCfg.vehicle, 0, i));
    const poolRef = new WorkerPool(createNodeWorkerFactory(), 2);
    const poolPause = new WorkerPool(createNodeWorkerFactory(), 2);
    let snapCount = 0;
    poolPause.onSnapshot(() => {
      snapCount += 1;
      if (snapCount === 1) {
        poolPause.pause();
        setTimeout(() => poolPause.resume(), 40);
      }
    });

    try {
      await poolRef.init(baseCfg, 5, 0);
      await poolPause.init(baseCfg, 5, 0);
      const refRes = await poolRef.runGeneration(0, genomes, {
        maxSteps: 80,
        speed: { kind: 'stepsPerFrame', steps: 20 },
      });
      const pausedRes = await poolPause.runGeneration(0, genomes, {
        maxSteps: 80,
        speed: { kind: 'stepsPerFrame', steps: 20 },
      });

      expect(snapCount).toBeGreaterThan(1);
      expect(pausedRes.results).toEqual(refRes.results);
    } finally {
      await poolRef.dispose();
      await poolPause.dispose();
    }
  }, 20_000);

  it('propagates worker error messages with workerId and carIndex', async () => {
    const mockFactory = (id: number): WorkerLike => {
      let msgHandler: ((msg: WorkerToRunnerMessage) => void) | null = null;
      return {
        postMessage(msg: RunnerToWorkerMessage) {
          if (msg.type === 'init') {
            queueMicrotask(() => msgHandler?.({ type: 'ready', workerId: id }));
          } else if (msg.type === 'startGeneration') {
            queueMicrotask(() =>
              msgHandler?.({
                type: 'error',
                workerId: id,
                carIndex: 2,
                message: 'boom',
              }),
            );
          }
        },
        onMessage(handler) {
          msgHandler = handler;
        },
        onError() {
          // unused in this mock
        },
        async terminate() {
          // no-op
        },
      };
    };

    const rng = createInitRng(1);
    const genomes = [randomGenome(rng, baseCfg.vehicle, 0, 0)];
    const pool = new WorkerPool(mockFactory, 1);
    try {
      await pool.init(baseCfg, 1, 0);
      await expect(pool.runGeneration(0, genomes)).rejects.toThrow(/worker 0 car 2.*boom/);
    } finally {
      await pool.dispose();
    }
  });
});
