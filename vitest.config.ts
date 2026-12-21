import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@evodrive/shared': resolve(rootDir, 'packages/shared/src/index.ts'),
      '@evodrive/sim-core': resolve(rootDir, 'packages/sim-core/src/index.ts'),
      '@evodrive/evo': resolve(rootDir, 'packages/evo/src/index.ts'),
      '@evodrive/ml': resolve(rootDir, 'packages/ml/src/index.ts'),
      '@evodrive/runner': resolve(rootDir, 'packages/runner/src/index.ts'),
    },
  },
  test: {
    include: ['packages/*/tests/**/*.test.ts', 'apps/*/tests/**/*.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['packages/sim-core/src/**/*.ts', 'packages/evo/src/**/*.ts'],
      reporter: ['text', 'json-summary'],
      thresholds: {
        lines: 80,
      },
    },
  },
});
