import type { SimConfig } from './config.js';
import type { GenomeJson } from './genome.js';

/** Elimination & finish causes (docs/02-sim-core.md §7, docs/11-data-formats.md). */
export const ELIMINATION_CAUSES = [
  'flipped',
  'stuck',
  'energy',
  'mechanical',
  'fell',
  'timeout',
  'finished',
  'physics_error',
] as const;

export type EliminationCause = (typeof ELIMINATION_CAUSES)[number];

export const ELIMINATION_CAUSE_CODE: Readonly<Record<EliminationCause, number>> = {
  flipped: 0,
  stuck: 1,
  energy: 2,
  mechanical: 3,
  fell: 4,
  timeout: 5,
  finished: 6,
  physics_error: 7,
};

export const OBSERVATION_DIM = 20 as const;
export const ACTION_DIM = 5 as const;

/** Snapshot Float32Array layout (docs/11-data-formats.md §3). */
export const SNAPSHOT_HEADER_FLOATS = 4 as const;
export const SNAPSHOT_CAR_FLOATS = 24 as const;

export const SNAPSHOT_FLAG_ALIVE = 1 << 0;
export const SNAPSHOT_FLAG_LEADER = 1 << 1;
export const SNAPSHOT_FLAG_ELIMINATED_THIS_STEP = 1 << 2;
export const SNAPSHOT_FLAG_FINISHED = 1 << 3;
export const SNAPSHOT_CAUSE_SHIFT = 4 as const;

export type CarStatusKind = 'alive' | 'eliminated' | 'finished';

export interface CarStats {
  readonly carIndex: number;
  readonly genomeId: string;
  readonly status: 'eliminated' | 'finished';
  readonly cause: EliminationCause;
  readonly distanceM: number;
  readonly maxDistanceM: number;
  readonly timeS: number;
  readonly steps: number;
  readonly finalX: number;
  readonly finalY: number;
  readonly finalAngleRad: number;
  readonly finalVxMps: number;
  readonly finalVyMps: number;
  readonly energyUsedKJ: number | null;
}

export type SpeedMode =
  { readonly kind: 'stepsPerFrame'; readonly steps: 1 | 5 | 20 } | { readonly kind: 'unlimited' };

/** generations.jsonl record matching docs/11-data-formats.md §2. */
export interface GenerationSummaryLine {
  readonly gen: number;
  readonly simSteps: number;
  readonly wallMs: number;
  readonly dist: {
    readonly best: number;
    readonly top10: number;
    readonly mean: number;
    readonly median: number;
  };
  readonly species: readonly {
    readonly id: number;
    readonly size: number;
    readonly best: number;
  }[];
  readonly diversity: {
    readonly meanDMorph: number | null;
  };
  readonly causes: Readonly<Record<EliminationCause, number>>;
  readonly efficiency: {
    readonly meanMPerKJ: number | null;
  };
  readonly pdm: {
    readonly failureRate: number | null;
    readonly modelVersion: string | null;
  };
  readonly surrogate: {
    readonly enabled: boolean;
    readonly spearman: number | null;
  };
  readonly era: 1 | 2 | 3;
}

export interface StartGenerationPayload {
  readonly generation: number;
  readonly carIndices: readonly number[];
  readonly genomes: readonly GenomeJson[];
  readonly modelVersions: Readonly<Record<string, string>>;
  readonly maxSteps?: number | undefined;
  readonly recordStepTimings?: boolean | undefined;
  readonly measureHeap?: boolean | undefined;
}

export type RunnerToWorkerMessage =
  | {
      readonly type: 'init';
      readonly config: SimConfig;
      readonly runSeed: number;
      readonly trackId: number;
      readonly workerId: number;
    }
  | ({
      readonly type: 'startGeneration';
    } & StartGenerationPayload)
  | {
      readonly type: 'setSpeed';
      readonly speed: SpeedMode;
    }
  | {
      readonly type: 'setFocus';
      readonly carIndices: readonly number[];
    }
  | { readonly type: 'pause' }
  | { readonly type: 'resume' };

export type WorkerToRunnerMessage =
  | {
      readonly type: 'ready';
      readonly workerId: number;
    }
  | {
      readonly type: 'snapshot';
      readonly workerId: number;
      readonly frameSeq: number;
      readonly aliveCount: number;
      readonly leaderCarIndex: number;
      readonly leaderMaxDist: number;
      readonly buffer: Float32Array;
    }
  | {
      readonly type: 'carFinished';
      readonly workerId: number;
      readonly result: CarStats;
    }
  | {
      readonly type: 'generationDone';
      readonly workerId: number;
      readonly generation: number;
      readonly simSteps: number;
      readonly results: readonly CarStats[];
      readonly stepTimingsMs?: Float64Array | undefined;
      readonly aliveCountsPerStep?: Uint16Array | undefined;
      readonly heapDeltaBytes?: number | null | undefined;
    }
  | {
      readonly type: 'error';
      readonly workerId: number;
      readonly message: string;
      readonly stack?: string | undefined;
      readonly carIndex?: number | undefined;
    };
