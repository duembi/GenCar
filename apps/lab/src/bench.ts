import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { randomGenome } from '@evodrive/evo';
import { WorkerPool, createNodeWorkerFactory, defaultWorkerCount } from '@evodrive/runner';
import { parseSimConfig } from '@evodrive/shared';
import { createInitRng } from '@evodrive/sim-core';
import { REPO_ROOT } from './hello.js';

export interface BenchOptions {
  readonly cars: number;
  readonly steps: number;
  readonly warmupSteps?: number | undefined;
  readonly workers?: number | undefined;
  readonly seed?: number | undefined;
  readonly trackId?: number | undefined;
  readonly repoRoot?: string | undefined;
}

export interface BenchResult {
  readonly workers: number;
  readonly cars: number;
  readonly steps: number;
  readonly warmupSteps: number;
  readonly warmupWallMs: number;
  readonly simSteps: number;
  readonly totalWallMs: number;
  readonly amortizedStepMs: number;
  readonly workerMaxMeanStepMs: number;
  readonly meanParallelStepMs: number;
  readonly p95ParallelStepMs: number;
  readonly first60StepsMeanMs: number;
  readonly meanAliveCars: number;
  readonly allAliveSteps: number;
  readonly allAliveWorkerMaxMeanMs: number;
  readonly allAliveParallelMeanMs: number;
  readonly heapKBPerCar: number | null;
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx] ?? 0;
}

export async function runBench(options: BenchOptions): Promise<BenchResult> {
  const { cars, steps } = options;
  const warmupSteps = options.warmupSteps ?? 60;
  if (!Number.isInteger(cars) || cars < 1) {
    throw new RangeError(`--cars must be a positive integer, got ${String(cars)}`);
  }
  if (!Number.isInteger(steps) || steps < 1) {
    throw new RangeError(`--steps must be a positive integer, got ${String(steps)}`);
  }
  if (!Number.isInteger(warmupSteps) || warmupSteps < 0) {
    throw new RangeError(
      `--warmup-steps must be a non-negative integer, got ${String(warmupSteps)}`,
    );
  }

  const workers = options.workers ?? defaultWorkerCount(cpus().length);
  const seed = options.seed ?? 0;
  const trackId = options.trackId ?? 0;
  const root = options.repoRoot ?? REPO_ROOT;

  const configPath = resolve(root, 'config/sim.default.json');
  const rawConfig = JSON.parse(readFileSync(configPath, 'utf8')) as unknown;
  const config = parseSimConfig(rawConfig);

  const initRng = createInitRng(seed);
  const genomes = Array.from({ length: cars }, (_, i) =>
    randomGenome(initRng, config.vehicle, 0, i),
  );

  const pool = new WorkerPool(createNodeWorkerFactory(), workers);
  let simSteps = 0;
  let totalWallMs = 0;
  let warmupWallMs = 0;
  let timings: readonly Float64Array[] = [];
  let aliveCounts: readonly Uint16Array[] = [];
  let heapKBPerCar: number | null = null;

  try {
    await pool.init(config, seed, trackId);
    if (warmupSteps > 0) {
      const tw0 = performance.now();
      await pool.runGeneration(0, genomes, {
        maxSteps: warmupSteps,
        recordStepTimings: false,
        speed: { kind: 'unlimited' },
      });
      warmupWallMs = performance.now() - tw0;
    }

    const t0 = performance.now();
    const res = await pool.runGeneration(0, genomes, {
      maxSteps: steps,
      recordStepTimings: true,
      speed: { kind: 'unlimited' },
    });
    totalWallMs = performance.now() - t0;
    simSteps = res.simSteps;
    timings = res.stepTimingsPerWorkerMs ?? [];
    aliveCounts = res.aliveCountsPerWorker ?? [];

    // Separate live worker-heap probe: constructs all cars simultaneously, measures retained GC delta
    const heapRes = await pool.runGeneration(0, genomes, {
      maxSteps: 0,
      recordStepTimings: false,
      measureHeap: true,
      speed: { kind: 'unlimited' },
    });
    if (
      typeof heapRes.workerHeapDeltaBytes === 'number' &&
      Number.isFinite(heapRes.workerHeapDeltaBytes)
    ) {
      heapKBPerCar = heapRes.workerHeapDeltaBytes / 1024 / cars;
    }
  } finally {
    await pool.dispose();
  }

  // Slowest worker's actual mean step time (free of cross-worker unsynchronized max inflation)
  let maxWorkerSumMs = 0;
  let maxLen = 0;
  for (const arr of timings) {
    if (arr.length > maxLen) maxLen = arr.length;
    let wSum = 0;
    for (let t = 0; t < arr.length; t += 1) {
      wSum += arr[t] ?? 0;
    }
    if (wSum > maxWorkerSumMs) maxWorkerSumMs = wSum;
  }
  const workerMaxMeanStepMs = steps > 0 ? maxWorkerSumMs / steps : 0;

  // Per-step parallel max across workers (upper bound when workers run unsynchronized in unlimited mode)
  const parallelStepMs: number[] = new Array<number>(maxLen);
  let sum = 0;
  let first60Sum = 0;
  const first60Count = Math.min(60, maxLen);

  let allAliveSteps = 0;
  let allAliveParallelSum = 0;
  const allAliveWorkerSums = new Float64Array(timings.length);

  for (let t = 0; t < maxLen; t += 1) {
    let maxW = 0;
    for (const arr of timings) {
      const v = arr[t] ?? 0;
      if (v > maxW) maxW = v;
    }
    parallelStepMs[t] = maxW;
    sum += maxW;
    if (t < first60Count) {
      first60Sum += maxW;
    }

    let aliveAtT = 0;
    for (const ac of aliveCounts) {
      aliveAtT += ac[t] ?? 0;
    }
    if (aliveAtT === cars) {
      allAliveSteps += 1;
      allAliveParallelSum += maxW;
      for (let w = 0; w < timings.length; w += 1) {
        allAliveWorkerSums[w] = (allAliveWorkerSums[w] ?? 0) + (timings[w]?.[t] ?? 0);
      }
    }
  }

  let maxAllAliveWorkerSum = 0;
  for (let w = 0; w < allAliveWorkerSums.length; w += 1) {
    const val = allAliveWorkerSums[w] ?? 0;
    if (val > maxAllAliveWorkerSum) maxAllAliveWorkerSum = val;
  }

  const sorted = [...parallelStepMs].sort((a, b) => a - b);
  const meanParallelStepMs = maxLen > 0 ? sum / maxLen : 0;
  const p95ParallelStepMs = percentile(sorted, 95);
  const first60StepsMeanMs = first60Count > 0 ? first60Sum / first60Count : 0;
  const amortizedStepMs = steps > 0 ? totalWallMs / steps : 0;
  const meanAliveCars = steps > 0 ? simSteps / steps : 0;
  const allAliveWorkerMaxMeanMs = allAliveSteps > 0 ? maxAllAliveWorkerSum / allAliveSteps : 0;
  const allAliveParallelMeanMs = allAliveSteps > 0 ? allAliveParallelSum / allAliveSteps : 0;

  return {
    workers,
    cars,
    steps,
    warmupSteps,
    warmupWallMs,
    simSteps,
    totalWallMs,
    amortizedStepMs,
    workerMaxMeanStepMs,
    meanParallelStepMs,
    p95ParallelStepMs,
    first60StepsMeanMs,
    meanAliveCars,
    allAliveSteps,
    allAliveWorkerMaxMeanMs,
    allAliveParallelMeanMs,
    heapKBPerCar,
  };
}
