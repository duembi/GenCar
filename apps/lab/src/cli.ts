import { Command } from 'commander';
import { runHello } from './hello.js';

const program = new Command();

program
  .name('evodrive-lab')
  .description('EvoDrive AI (GenCar) headless experiment runner')
  .version('0.0.1');

program
  .command('hello')
  .description('Run Phase 0 deterministic PRNG smoke check and write manifest.json')
  .requiredOption('--seed <number>', 'Non-negative integer run seed', (value) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0) {
      throw new Error(`Invalid seed "${value}": expected a non-negative integer.`);
    }
    return parsed;
  })
  .action((opts: { seed: number }) => {
    const { manifestPath, manifest } = runHello({ seed: opts.seed });
    process.stdout.write(
      `[lab hello] seed=${String(manifest.seed)} rngDigest=${manifest.rngDigest} -> ${manifestPath}\n`,
    );
  });

program.parse();
