import { describe, expect, it } from 'vitest';
import { runBench } from '../src/bench.js';

describe('apps/lab bench command', () => {
  it('reports finite step metrics, all-alive window counts, and positive worker-side live heap delta', async () => {
    const res = await runBench({
      cars: 10,
      steps: 60,
      warmupSteps: 10,
      workers: 2,
      seed: 0,
    });

    expect(res.cars).toBe(10);
    expect(res.steps).toBe(60);
    expect(res.warmupSteps).toBe(10);
    expect(res.workers).toBe(2);
    expect(Number.isFinite(res.warmupWallMs)).toBe(true);
    expect(Number.isFinite(res.totalWallMs)).toBe(true);
    expect(Number.isFinite(res.amortizedStepMs)).toBe(true);
    expect(Number.isFinite(res.workerMaxMeanStepMs)).toBe(true);
    expect(res.workerMaxMeanStepMs).toBeLessThanOrEqual(res.amortizedStepMs + 1.0);
    expect(res.meanAliveCars).toBeGreaterThan(0);
    expect(res.allAliveSteps).toBeGreaterThan(0);
    expect(res.allAliveWorkerMaxMeanMs).toBeGreaterThan(0);
    expect(res.allAliveParallelMeanMs).toBeGreaterThan(0);
    expect(res.heapKBPerCar).not.toBeNull();
    expect(res.heapKBPerCar ?? 0).toBeGreaterThan(0);
  }, 30_000);
});
