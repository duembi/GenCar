import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGoldenPhase1Fixture } from '../tests/golden/phase1-runner.js';
import { buildGoldenPrngFixture } from '../tests/golden/prng-digest.js';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const goldenDir = resolve(repoRoot, 'tests/golden');
mkdirSync(goldenDir, { recursive: true });

// Preserve existing prng-v1.json untouched unless --include-prng is passed or file is missing.
const prngPath = resolve(goldenDir, 'prng-v1.json');
if (!existsSync(prngPath) || process.argv.includes('--include-prng')) {
  const prngFixture = buildGoldenPrngFixture();
  writeFileSync(prngPath, `${JSON.stringify(prngFixture, null, 2)}\n`, 'utf8');
  process.stdout.write(`[golden:update] wrote ${prngPath}\n`);
}

const phase1Fixture = buildGoldenPhase1Fixture();
const phase1Path = resolve(goldenDir, 'phase1-v1.json');
writeFileSync(phase1Path, `${JSON.stringify(phase1Fixture, null, 2)}\n`, 'utf8');
process.stdout.write(`[golden:update] wrote ${phase1Path}\n`);
