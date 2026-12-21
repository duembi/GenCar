import { serializeGenome } from '@evodrive/evo';
import {
  SNAPSHOT_CAR_FLOATS,
  SNAPSHOT_FLAG_LEADER,
  SNAPSHOT_HEADER_FLOATS,
  type CarStats,
  type Genome,
  type GenomeJson,
  type SimConfig,
  type SpeedMode,
  type WorkerToRunnerMessage,
} from '@evodrive/shared';
import type { WorkerFactory, WorkerLike } from './worker-like.js';

export interface RunGenerationOptions {
  readonly maxSteps?: number | undefined;
  readonly recordStepTimings?: boolean | undefined;
  readonly measureHeap?: boolean | undefined;
  readonly modelVersions?: Readonly<Record<string, string>> | undefined;
  readonly speed?: SpeedMode | undefined;
}

export interface RunGenerationResult {
  readonly generation: number;
  readonly simSteps: number;
  readonly results: readonly CarStats[];
  readonly stepTimingsPerWorkerMs?: readonly Float64Array[] | undefined;
  readonly aliveCountsPerWorker?: readonly Uint16Array[] | undefined;
  readonly workerHeapDeltaBytes?: number | null | undefined;
}

interface ShardSnapshot {
  readonly buffer: Float32Array;
  readonly aliveCount: number;
  readonly leaderCarIndex: number;
  readonly leaderMaxDist: number;
}

export function defaultWorkerCount(hardwareConcurrency = 4): number {
  return Math.max(1, Math.min(Math.max(1, hardwareConcurrency - 1), 8));
}

/**
 * Deterministic Worker pool coordinator (docs/01-architecture.md §3).
 * Results are always assembled strictly sorted by `carIndex`, never arrival order.
 * Snapshots across workers are merged per `frameSeq` into a single global buffer
 * carrying the global `aliveCount` and at most one `SNAPSHOT_FLAG_LEADER` car.
 */
export class WorkerPool {
  private readonly workers: WorkerLike[] = [];
  private readonly readyPromises: Promise<void>[] = [];
  private snapshotHandlers = new Set<(buffer: Float32Array) => void>();
  private generationResolvers = new Map<
    number,
    {
      resolve: (msg: Extract<WorkerToRunnerMessage, { type: 'generationDone' }>) => void;
      reject: (err: Error) => void;
    }
  >();
  private workerDone: boolean[] = [];
  private nextEmitFrameSeq = 0;
  private frameBuckets = new Map<number, Map<number, ShardSnapshot>>();

  readonly workerCount: number;

  constructor(factory: WorkerFactory, workerCount: number) {
    if (!Number.isInteger(workerCount) || workerCount < 1) {
      throw new RangeError(`workerCount must be a positive integer, got ${String(workerCount)}`);
    }
    this.workerCount = workerCount;
    this.workerDone = new Array<boolean>(workerCount).fill(true);

    for (let id = 0; id < workerCount; id += 1) {
      const worker = factory(id);
      this.workers.push(worker);

      const ready = new Promise<void>((resolveReady, rejectReady) => {
        const onMsg = (msg: WorkerToRunnerMessage): void => {
          if (msg.type === 'ready') {
            resolveReady();
            return;
          }
          if (msg.type === 'snapshot') {
            if (this.snapshotHandlers.size === 0) {
              return;
            }
            let bucket = this.frameBuckets.get(msg.frameSeq);
            if (!bucket) {
              bucket = new Map<number, ShardSnapshot>();
              this.frameBuckets.set(msg.frameSeq, bucket);
            }
            bucket.set(msg.workerId, {
              buffer: msg.buffer,
              aliveCount: msg.aliveCount,
              leaderCarIndex: msg.leaderCarIndex,
              leaderMaxDist: msg.leaderMaxDist,
            });
            this.flushReadyFrames();
            return;
          }
          if (msg.type === 'generationDone') {
            this.workerDone[msg.workerId] = true;
            this.flushReadyFrames();
            const pending = this.generationResolvers.get(msg.workerId);
            if (pending) {
              this.generationResolvers.delete(msg.workerId);
              pending.resolve(msg);
            }
            return;
          }
          if (msg.type === 'error') {
            const err = new Error(
              `[worker ${String(msg.workerId)}${msg.carIndex !== undefined ? ` car ${String(msg.carIndex)}` : ''}] ${msg.message}`,
            );
            const pending = this.generationResolvers.get(msg.workerId);
            if (pending) {
              this.generationResolvers.delete(msg.workerId);
              pending.reject(err);
            } else {
              rejectReady(err);
            }
          }
        };
        worker.onMessage(onMsg);
        worker.onError((err) => {
          const pending = this.generationResolvers.get(id);
          if (pending) {
            this.generationResolvers.delete(id);
            pending.reject(err);
          } else {
            rejectReady(err);
          }
        });
      });

      this.readyPromises.push(ready);
    }
  }

  private flushReadyFrames(): void {
    while (this.frameBuckets.has(this.nextEmitFrameSeq)) {
      const bucket = this.frameBuckets.get(this.nextEmitFrameSeq);
      if (!bucket) break;

      let ready = true;
      for (let w = 0; w < this.workerCount; w += 1) {
        if (!this.workerDone[w] && !bucket.has(w)) {
          ready = false;
          break;
        }
      }
      if (!ready) {
        break;
      }

      this.frameBuckets.delete(this.nextEmitFrameSeq);
      this.nextEmitFrameSeq += 1;

      if (this.snapshotHandlers.size === 0 || bucket.size === 0) {
        continue;
      }

      let simTimeS = 0;
      let generation = 0;
      let globalAliveCount = 0;
      let globalLeaderCarIndex = -1;
      let globalLeaderMaxDist = Number.NEGATIVE_INFINITY;
      let totalRecords = 0;

      for (const shard of bucket.values()) {
        const b = shard.buffer;
        const t = b[0] ?? 0;
        if (t > simTimeS) simTimeS = t;
        generation = b[1] ?? generation;
        globalAliveCount += shard.aliveCount;
        totalRecords += b[3] ?? 0;

        if (shard.aliveCount > 0 && shard.leaderCarIndex >= 0) {
          if (
            shard.leaderMaxDist > globalLeaderMaxDist ||
            (shard.leaderMaxDist === globalLeaderMaxDist &&
              (globalLeaderCarIndex === -1 || shard.leaderCarIndex < globalLeaderCarIndex))
          ) {
            globalLeaderMaxDist = shard.leaderMaxDist;
            globalLeaderCarIndex = shard.leaderCarIndex;
          }
        }
      }

      const entries: { carIndex: number; buf: Float32Array; offset: number }[] = [];
      entries.length = 0;
      for (const shard of bucket.values()) {
        const b = shard.buffer;
        const count = b[3] ?? 0;
        for (let i = 0; i < count; i += 1) {
          const offset = SNAPSHOT_HEADER_FLOATS + i * SNAPSHOT_CAR_FLOATS;
          entries.push({ carIndex: b[offset] ?? 0, buf: b, offset });
        }
      }
      entries.sort((a, b) => a.carIndex - b.carIndex);

      const merged = new Float32Array(SNAPSHOT_HEADER_FLOATS + totalRecords * SNAPSHOT_CAR_FLOATS);
      merged[0] = simTimeS;
      merged[1] = generation;
      merged[2] = globalAliveCount;
      merged[3] = entries.length;

      let dst = SNAPSHOT_HEADER_FLOATS;
      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        if (!entry) continue;
        for (let k = 0; k < SNAPSHOT_CAR_FLOATS; k += 1) {
          merged[dst + k] = entry.buf[entry.offset + k] ?? 0;
        }
        const rawFlags = (merged[dst + 1] ?? 0) & ~SNAPSHOT_FLAG_LEADER;
        merged[dst + 1] =
          globalLeaderCarIndex >= 0 && entry.carIndex === globalLeaderCarIndex
            ? rawFlags | SNAPSHOT_FLAG_LEADER
            : rawFlags;
        dst += SNAPSHOT_CAR_FLOATS;
      }

      for (const handler of this.snapshotHandlers) {
        handler(merged);
      }
    }
  }

  async init(config: SimConfig, runSeed: number, trackId = 0): Promise<void> {
    for (let id = 0; id < this.workers.length; id += 1) {
      this.workers[id]?.postMessage({
        type: 'init',
        config,
        runSeed,
        trackId,
        workerId: id,
      });
    }
    await Promise.all(this.readyPromises);
  }

  onSnapshot(handler: (buffer: Float32Array) => void): () => void {
    this.snapshotHandlers.add(handler);
    return () => {
      this.snapshotHandlers.delete(handler);
    };
  }

  setSpeed(speed: SpeedMode): void {
    for (const worker of this.workers) {
      worker.postMessage({ type: 'setSpeed', speed });
    }
  }

  setFocus(carIndices: readonly number[]): void {
    for (const worker of this.workers) {
      worker.postMessage({ type: 'setFocus', carIndices });
    }
  }

  pause(): void {
    for (const worker of this.workers) {
      worker.postMessage({ type: 'pause' });
    }
  }

  resume(): void {
    for (const worker of this.workers) {
      worker.postMessage({ type: 'resume' });
    }
  }

  async runGeneration(
    generation: number,
    genomes: readonly Genome[],
    opts?: RunGenerationOptions,
  ): Promise<RunGenerationResult> {
    if (opts?.speed) {
      this.setSpeed(opts.speed);
    }

    this.workerDone = new Array<boolean>(this.workerCount).fill(false);
    this.nextEmitFrameSeq = 0;
    this.frameBuckets.clear();

    const serialized = genomes.map((g) => serializeGenome(g));
    const buckets: { carIndices: number[]; genomes: GenomeJson[] }[] = Array.from(
      { length: this.workerCount },
      () => ({ carIndices: [], genomes: [] }),
    );

    // Deterministic round-robin partition by carIndex
    for (let carIndex = 0; carIndex < serialized.length; carIndex += 1) {
      const bucket = buckets[carIndex % this.workerCount];
      const genomeJson = serialized[carIndex];
      if (bucket && genomeJson) {
        bucket.carIndices.push(carIndex);
        bucket.genomes.push(genomeJson);
      }
    }

    const promises = this.workers.map((worker, id) => {
      const bucket = buckets[id] ?? { carIndices: [], genomes: [] };
      return new Promise<Extract<WorkerToRunnerMessage, { type: 'generationDone' }>>(
        (resolveDone, rejectDone) => {
          this.generationResolvers.set(id, { resolve: resolveDone, reject: rejectDone });
          worker.postMessage({
            type: 'startGeneration',
            generation,
            carIndices: bucket.carIndices,
            genomes: bucket.genomes,
            modelVersions: opts?.modelVersions ?? {},
            ...(opts?.maxSteps !== undefined ? { maxSteps: opts.maxSteps } : {}),
            ...(opts?.recordStepTimings !== undefined
              ? { recordStepTimings: opts.recordStepTimings }
              : {}),
            ...(opts?.measureHeap !== undefined ? { measureHeap: opts.measureHeap } : {}),
          });
        },
      );
    });

    const completions = await Promise.all(promises);
    let simSteps = 0;
    const allResults: CarStats[] = [];
    const stepTimingsPerWorkerMs: Float64Array[] = [];
    const aliveCountsPerWorker: Uint16Array[] = [];
    let heapTotalBytes = 0;
    let allHeapsValid = true;

    for (const c of completions) {
      simSteps += c.simSteps;
      for (const r of c.results) {
        allResults.push(r);
      }
      if (c.stepTimingsMs) {
        stepTimingsPerWorkerMs.push(c.stepTimingsMs);
      }
      if (c.aliveCountsPerStep) {
        aliveCountsPerWorker.push(c.aliveCountsPerStep);
      }
      if (opts?.measureHeap) {
        if (typeof c.heapDeltaBytes === 'number' && Number.isFinite(c.heapDeltaBytes)) {
          heapTotalBytes += c.heapDeltaBytes;
        } else {
          allHeapsValid = false;
        }
      }
    }

    // Strict carIndex ordering regardless of Worker completion order
    allResults.sort((a, b) => a.carIndex - b.carIndex);

    return {
      generation,
      simSteps,
      results: allResults,
      ...(opts?.recordStepTimings ? { stepTimingsPerWorkerMs, aliveCountsPerWorker } : {}),
      ...(opts?.measureHeap ? { workerHeapDeltaBytes: allHeapsValid ? heapTotalBytes : null } : {}),
    };
  }

  async dispose(): Promise<void> {
    this.generationResolvers.clear();
    this.snapshotHandlers.clear();
    this.frameBuckets.clear();
    await Promise.all(this.workers.map((w) => w.terminate()));
  }
}
