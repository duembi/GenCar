import type { RunnerToWorkerMessage, WorkerToRunnerMessage } from '@evodrive/shared';
import { attachSimWorkerCore } from './sim-worker-core.js';
import type { TransferBuffer } from './worker-like.js';

interface WorkerMessageEventLike {
  readonly data: RunnerToWorkerMessage;
}

interface DedicatedWorkerScopeLike {
  onmessage: ((event: WorkerMessageEventLike) => void) | null;
  postMessage(message: WorkerToRunnerMessage, transfer?: TransferBuffer[]): void;
  readonly performance: { now(): number };
}

const workerScope = globalThis as unknown as DedicatedWorkerScopeLike;

const handleMessage = attachSimWorkerCore({
  postMessage(message: WorkerToRunnerMessage, transfer?: TransferBuffer[]) {
    if (transfer && transfer.length > 0) {
      workerScope.postMessage(message, transfer);
    } else {
      workerScope.postMessage(message);
    }
  },
  nowMs: () => workerScope.performance.now(),
  schedule: (fn) => {
    setTimeout(fn, 0);
  },
});

workerScope.onmessage = (event: WorkerMessageEventLike) => {
  handleMessage(event.data);
};
