import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';

const DETERMINISTIC_PACKAGES = [
  'packages/sim-core/**/*.{ts,tsx}',
  'packages/evo/**/*.{ts,tsx}',
  'packages/ml/**/*.{ts,tsx}',
];

const NO_RELATIVE_CROSS_PACKAGE = {
  group: [
    '../*/packages/*',
    '../../*/packages/*',
    '../../packages/*',
    '../../../packages/*',
    '../../apps/*',
    '../../../apps/*',
  ],
  message: 'Use @evodrive/* workspace package imports instead of relative cross-package paths.',
};

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      'runs/**',
      'coverage/**',
      '.agents/**',
      'scripts/**/*.ps1',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Determinism & purity rules for sim-core, evo, ml (AGENTS.md §2.1 & docs/12-testing.md §6)
  {
    files: DETERMINISTIC_PACKAGES,
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'Date',
          message: 'Date is forbidden in sim-core/evo/ml to preserve determinism (AGENTS.md §2.1).',
        },
        {
          name: 'performance',
          message:
            'performance is forbidden in sim-core/evo/ml to preserve determinism (AGENTS.md §2.1).',
        },
        {
          name: 'window',
          message: 'DOM globals are forbidden in sim-core/evo/ml (AGENTS.md §2.1).',
        },
        {
          name: 'document',
          message: 'DOM globals are forbidden in sim-core/evo/ml (AGENTS.md §2.1).',
        },
        {
          name: 'setTimeout',
          message: 'Timers are forbidden in sim-core/evo/ml (AGENTS.md §2.1).',
        },
        {
          name: 'setInterval',
          message: 'Timers are forbidden in sim-core/evo/ml (AGENTS.md §2.1).',
        },
        {
          name: 'clearTimeout',
          message: 'Timers are forbidden in sim-core/evo/ml (AGENTS.md §2.1).',
        },
        {
          name: 'clearInterval',
          message: 'Timers are forbidden in sim-core/evo/ml (AGENTS.md §2.1).',
        },
        {
          name: 'requestAnimationFrame',
          message: 'DOM animation APIs are forbidden in sim-core/evo/ml (AGENTS.md §2.1).',
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message:
            'Math.random() is forbidden in sim-core/evo/ml. Use seeded PRNG from sim-core/src/rng.ts (AGENTS.md §2.1).',
        },
        {
          object: 'Math',
          property: 'sin',
          message:
            'Native Math.sin() diverges across V8 versions. Use detSin() from @evodrive/sim-core (ADR-011).',
        },
        {
          object: 'Math',
          property: 'cos',
          message:
            'Native Math.cos() diverges across V8 versions. Use detCos() from @evodrive/sim-core (ADR-011).',
        },
        {
          object: 'Math',
          property: 'tan',
          message:
            'Native Math.tan() diverges across V8 versions. Use detTan() from @evodrive/sim-core (ADR-011).',
        },
        {
          object: 'Math',
          property: 'atan2',
          message:
            'Native Math.atan2() diverges across V8 versions. Use detAtan2() from @evodrive/sim-core (ADR-011).',
        },
        {
          object: 'Math',
          property: 'exp',
          message:
            'Native Math.exp() diverges across V8 versions. Use detExp() from @evodrive/sim-core (ADR-011).',
        },
        {
          object: 'Math',
          property: 'log',
          message:
            'Native Math.log() diverges across V8 versions. Use detLog() from @evodrive/sim-core (ADR-011).',
        },
        {
          object: 'Math',
          property: 'pow',
          message:
            'Native Math.pow() may diverge across V8 versions. Avoid in sim-core/evo/ml (ADR-011).',
        },
        {
          object: 'globalThis',
          property: 'Date',
          message: 'Date is forbidden in sim-core/evo/ml (AGENTS.md §2.1).',
        },
        {
          object: 'globalThis',
          property: 'performance',
          message: 'performance is forbidden in sim-core/evo/ml (AGENTS.md §2.1).',
        },
        {
          object: 'globalThis',
          property: 'setTimeout',
          message: 'Timers are forbidden in sim-core/evo/ml (AGENTS.md §2.1).',
        },
        {
          object: 'globalThis',
          property: 'window',
          message: 'DOM globals are forbidden in sim-core/evo/ml (AGENTS.md §2.1).',
        },
        {
          object: 'globalThis',
          property: 'document',
          message: 'DOM globals are forbidden in sim-core/evo/ml (AGENTS.md §2.1).',
        },
      ],
    },
  },
  // Ban native transcendental Math.* in shared/src (must accept TrigProvider, ADR-011)
  {
    files: ['packages/shared/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Math.random() is forbidden in @evodrive/shared (AGENTS.md §2.1).',
        },
        {
          object: 'Math',
          property: 'sin',
          message: 'Pass TrigProvider instead of native Math.sin() in shared/src (ADR-011).',
        },
        {
          object: 'Math',
          property: 'cos',
          message: 'Pass TrigProvider instead of native Math.cos() in shared/src (ADR-011).',
        },
        {
          object: 'Math',
          property: 'tan',
          message: 'Native Math.tan() is forbidden in shared/src (ADR-011).',
        },
        {
          object: 'Math',
          property: 'atan2',
          message: 'Native Math.atan2() is forbidden in shared/src (ADR-011).',
        },
        {
          object: 'Math',
          property: 'exp',
          message: 'Native Math.exp() is forbidden in shared/src (ADR-011).',
        },
        {
          object: 'Math',
          property: 'log',
          message: 'Native Math.log() is forbidden in shared/src (ADR-011).',
        },
        {
          object: 'Math',
          property: 'pow',
          message: 'Native Math.pow() is forbidden in shared/src (ADR-011).',
        },
      ],
    },
  },
  // detmath.test.ts verifies ULP accuracy against native Math.* references
  {
    files: ['packages/sim-core/tests/detmath.test.ts'],
    rules: {
      'no-restricted-properties': 'off',
    },
  },
  // Package dependency boundary rules (AGENTS.md §2.6 & docs/01-architecture.md §2)
  // Direction: shared <- sim-core <- evo <- ml <- runner <- web / lab
  {
    files: ['packages/shared/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            NO_RELATIVE_CROSS_PACKAGE,
            {
              group: ['@evodrive/*'],
              message: 'packages/shared must not depend on any internal @evodrive package.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/sim-core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            NO_RELATIVE_CROSS_PACKAGE,
            {
              group: [
                '@evodrive/evo',
                '@evodrive/ml',
                '@evodrive/runner',
                '@evodrive/web',
                '@evodrive/lab',
              ],
              message: 'packages/sim-core may only import @evodrive/shared (AGENTS.md §2.6).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/evo/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            NO_RELATIVE_CROSS_PACKAGE,
            {
              group: ['@evodrive/ml', '@evodrive/runner', '@evodrive/web', '@evodrive/lab'],
              message:
                'packages/evo may only import @evodrive/shared and @evodrive/sim-core (AGENTS.md §2.6).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/ml/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            NO_RELATIVE_CROSS_PACKAGE,
            {
              group: ['@evodrive/runner', '@evodrive/web', '@evodrive/lab'],
              message:
                'packages/ml may only import @evodrive/shared, @evodrive/sim-core, and @evodrive/evo (AGENTS.md §2.6).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/runner/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            NO_RELATIVE_CROSS_PACKAGE,
            {
              group: ['@evodrive/web', '@evodrive/lab'],
              message: 'packages/runner must not import apps (AGENTS.md §2.6).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            NO_RELATIVE_CROSS_PACKAGE,
            {
              group: ['@evodrive/sim-core', '@evodrive/evo', '@evodrive/ml', '@evodrive/lab'],
              message:
                'apps/web may only import @evodrive/runner and @evodrive/shared (docs/01-architecture.md §2).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/lab/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            NO_RELATIVE_CROSS_PACKAGE,
            {
              group: ['@evodrive/web'],
              message:
                'apps/lab may import @evodrive/shared, @evodrive/sim-core, @evodrive/evo, @evodrive/ml, and @evodrive/runner (ADR-014).',
            },
          ],
        },
      ],
    },
  },
  prettierConfig,
);
