import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGoldenPrngFixture } from '../tests/golden/prng-digest.js';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const goldenDir = resolve(repoRoot, 'tests/golden');
mkdirSync(goldenDir, { recursive: true });

const fixture = buildGoldenPrngFixture();
const outPath = resolve(goldenDir, 'prng-v1.json');
writeFileSync(outPath, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');
process.stdout.write(`[golden:update] wrote ${outPath}\n`);
