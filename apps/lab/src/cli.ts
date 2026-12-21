import { Command } from 'commander';
import { runBench } from './bench.js';
import { runHello } from './hello.js';
import { runRandomGeneration } from './run-random.js';

function parseNonNegInt(value: string, name: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`Invalid ${name} "${value}": expected a non-negative integer.`);
  }
  return parsed;
}

function parsePosInt(value: string, name: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`Invalid ${name} "${value}": expected a positive integer.`);
  }
  return parsed;
}

const program = new Command();

program
  .name('evodrive-lab')
  .description('EvoDrive AI (GenCar) headless experiment runner')
  .version('0.1.0');

program
  .command('hello')
  .description('Run Phase 0 deterministic PRNG smoke check and write manifest.json')
  .requiredOption('--seed <number>', 'Non-negative integer run seed', (v) =>
    parseNonNegInt(v, 'seed'),
  )
  .action((opts: { seed: number }) => {
    const { manifestPath, manifest } = runHello({ seed: opts.seed });
    process.stdout.write(
      `[lab hello] seed=${String(manifest.seed)} rngDigest=${manifest.rngDigest} -> ${manifestPath}\n`,
    );
  });

program
  .command('run-random')
  .description('Evaluate one generation of random vehicles via WorkerPool')
  .requiredOption('--cars <number>', 'Number of cars to simulate', (v) => parsePosInt(v, 'cars'))
  .requiredOption('--seed <number>', 'Non-negative integer run seed', (v) =>
    parseNonNegInt(v, 'seed'),
  )
  .option('--workers <number>', 'Worker count override', (v) => parsePosInt(v, 'workers'))
  .option('--track <number>', 'Track ID', (v) => parseNonNegInt(v, 'track'), 0)
  .action(async (opts: { cars: number; seed: number; workers?: number; track: number }) => {
    const res = await runRandomGeneration({
      cars: opts.cars,
      seed: opts.seed,
      ...(opts.workers !== undefined ? { workers: opts.workers } : {}),
      trackId: opts.track,
    });
    const d = res.summary.dist;
    process.stdout.write(
      [
        `[lab run-random] seed=${String(opts.seed)} cars=${String(opts.cars)} workers=${String(res.workers)} track=${String(opts.track)}`,
        `distancesDigest=${res.distancesDigest}`,
        `dist: best=${d.best.toFixed(2)}m top10=${d.top10.toFixed(2)}m mean=${d.mean.toFixed(2)}m median=${d.median.toFixed(2)}m wallMs=${String(res.summary.wallMs)}`,
        `causes=${JSON.stringify(res.summary.causes)}`,
        `manifest=${res.manifestPath}`,
        `generations=${res.generationsPath}`,
      ].join('\n') + '\n',
    );
  });

program
  .command('bench')
  .description('Benchmark parallel physics step timing and heap usage per car')
  .option('--cars <number>', 'Number of cars to benchmark', (v) => parsePosInt(v, 'cars'), 100)
  .option('--steps <number>', 'Steps per car cap', (v) => parsePosInt(v, 'steps'), 600)
  .option(
    '--warmup-steps <number>',
    'JIT warmup steps before timing',
    (v) => parseNonNegInt(v, 'warmup-steps'),
    60,
  )
  .option('--workers <number>', 'Worker count override', (v) => parsePosInt(v, 'workers'))
  .option('--seed <number>', 'Run seed', (v) => parseNonNegInt(v, 'seed'), 0)
  .action(
    async (opts: {
      cars: number;
      steps: number;
      warmupSteps: number;
      workers?: number;
      seed: number;
    }) => {
      const res = await runBench({
        cars: opts.cars,
        steps: opts.steps,
        warmupSteps: opts.warmupSteps,
        ...(opts.workers !== undefined ? { workers: opts.workers } : {}),
        seed: opts.seed,
      });
      const heapLabel =
        res.heapKBPerCar !== null
          ? `${res.heapKBPerCar.toFixed(2)} KB (worker live retained delta)`
          : 'Hesaplanamadı';
      process.stdout.write(
        [
          `[lab bench] cars=${String(res.cars)} steps=${String(res.steps)} warmupSteps=${String(res.warmupSteps)} warmupWallMs=${res.warmupWallMs.toFixed(2)} workers=${String(res.workers)} simSteps=${String(res.simSteps)}`,
          `totalWallMs=${res.totalWallMs.toFixed(2)} amortizedStepMs=${res.amortizedStepMs.toFixed(3)} workerMaxMeanStepMs=${res.workerMaxMeanStepMs.toFixed(3)}`,
          `meanParallelStepMs=${res.meanParallelStepMs.toFixed(3)} p95ParallelStepMs=${res.p95ParallelStepMs.toFixed(3)} first60StepsMeanMs=${res.first60StepsMeanMs.toFixed(3)}`,
          `meanAliveCars=${res.meanAliveCars.toFixed(2)} allAliveSteps=${String(res.allAliveSteps)} allAliveWorkerMaxMeanMs=${res.allAliveWorkerMaxMeanMs.toFixed(3)} allAliveParallelMeanMs=${res.allAliveParallelMeanMs.toFixed(3)}`,
          `heapKBPerCar=${heapLabel}`,
        ].join('\n') + '\n',
      );
    },
  );

void program.parseAsync();
