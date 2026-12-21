import type { RunnerToWorkerMessage, WorkerToRunnerMessage } from '@evodrive/shared';

/** Transferable buffer type shared cleanly between Node and Browser Workers without DOM lib. */
export type TransferBuffer = ArrayBuffer;

/**
 * Runtime-agnostic worker interface shared by Browser Web Workers and
 * Node worker_threads (plan/phase-01.md).
 */
export interface WorkerLike {
  postMessage(message: RunnerToWorkerMessage, transfer?: readonly TransferBuffer[]): void;
  onMessage(handler: (message: WorkerToRunnerMessage) => void): void;
  onError(handler: (error: Error) => void): void;
  terminate(): Promise<void>;
}

export type WorkerFactory = (workerId: number) => WorkerLike;
