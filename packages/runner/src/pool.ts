import { serializeGenome } from '@evodrive/evo';
import type {
  CarStats,
  Genome,
  GenomeJson,
  SimConfig,
  SpeedMode,
  WorkerToRunnerMessage,
} from '@evodrive/shared';
import type { WorkerFactory, WorkerLike } from './worker-like.js';

export interface RunGenerationOptions {
  readonly maxSteps?: number | undefined;
  readonly recordStepTimings?: boolean | undefined;
  readonly modelVersions?: Readonly<Record<string, string>> | undefined;
  readonly speed?: SpeedMode | undefined;
}

export interface RunGenerationResult {
  readonly generation: number;
  readonly simSteps: number;
  readonly results: readonly CarStats[];
  readonly stepTimingsPerWorkerMs?: readonly Float64Array[] | undefined;
}

export function defaultWorkerCount(hardwareConcurrency = 4): number {
  return Math.max(1, Math.min(Math.max(1, hardwareConcurrency - 1), 8));
}

/**
 * Deterministic Worker pool coordinator (docs/01-architecture.md §3).
 * Results are always assembled strictly sorted by `carIndex`, never arrival order.
 */
export class WorkerPool {
  private readonly workers: WorkerLike[] = [];
  private readonly readyPromises: Promise<void>[] = [];
  private snapshotHandlers = new Set<(buffer: Float32Array, workerId: number) => void>();
  private generationResolvers = new Map<
    number,
    {
      resolve: (msg: Extract<WorkerToRunnerMessage, { type: 'generationDone' }>) => void;
      reject: (err: Error) => void;
    }
  >();

  readonly workerCount: number;

  constructor(factory: WorkerFactory, workerCount: number) {
    if (!Number.isInteger(workerCount) || workerCount < 1) {
      throw new RangeError(`workerCount must be a positive integer, got ${String(workerCount)}`);
    }
    this.workerCount = workerCount;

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
            for (const handler of this.snapshotHandlers) {
              handler(msg.buffer, msg.workerId);
            }
            return;
          }
          if (msg.type === 'generationDone') {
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

  onSnapshot(handler: (buffer: Float32Array, workerId: number) => void): () => void {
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
          });
        },
      );
    });

    const completions = await Promise.all(promises);
    let simSteps = 0;
    const allResults: CarStats[] = [];
    const stepTimingsPerWorkerMs: Float64Array[] = [];

    for (const c of completions) {
      simSteps += c.simSteps;
      for (const r of c.results) {
        allResults.push(r);
      }
      if (c.stepTimingsMs) {
        stepTimingsPerWorkerMs.push(c.stepTimingsMs);
      }
    }

    // Strict carIndex ordering regardless of Worker completion order
    allResults.sort((a, b) => a.carIndex - b.carIndex);

    return {
      generation,
      simSteps,
      results: allResults,
      ...(opts?.recordStepTimings ? { stepTimingsPerWorkerMs } : {}),
    };
  }

  async dispose(): Promise<void> {
    this.generationResolvers.clear();
    this.snapshotHandlers.clear();
    await Promise.all(this.workers.map((w) => w.terminate()));
  }
}
