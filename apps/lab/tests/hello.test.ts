import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { copyFileSync, mkdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RunManifestSchema } from '@evodrive/shared';
import { REPO_ROOT, computeRngDigest, runHello } from '../src/hello.js';

describe('apps/lab hello command', () => {
  it('writes identical rngDigest across repeated runs for the same seed', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'evodrive-lab-'));
    try {
      mkdirSync(resolve(tmp, 'config'), { recursive: true });
      copyFileSync(
        resolve(REPO_ROOT, 'config/sim.default.json'),
        resolve(tmp, 'config/sim.default.json'),
      );

      const first = runHello({ seed: 7, repoRoot: tmp });
      const second = runHello({ seed: 7, repoRoot: tmp });

      expect(first.manifest.rngDigest).toBe(second.manifest.rngDigest);
      expect(first.manifest.seed).toBe(7);

      const onDisk = RunManifestSchema.parse(
        JSON.parse(readFileSync(first.manifestPath, 'utf8')) as unknown,
      );
      expect(onDisk.rngDigest).toBe(computeRngDigest(7));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('produces distinct rngDigest values for distinct seeds', () => {
    expect(computeRngDigest(7)).not.toBe(computeRngDigest(8));
  });
});
