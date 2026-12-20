import { performance } from 'node:perf_hooks';
import { parentPort } from 'node:worker_threads';
import type { RunnerToWorkerMessage, WorkerToRunnerMessage } from '@evodrive/shared';
import { attachSimWorkerCore } from './sim-worker-core.js';
import type { TransferBuffer } from './worker-like.js';

if (!parentPort) {
  throw new Error('node-worker must run inside a Node worker_threads Worker');
}

const port = parentPort;

const handleMessage = attachSimWorkerCore({
  postMessage(message: WorkerToRunnerMessage, transfer?: TransferBuffer[]) {
    if (transfer && transfer.length > 0) {
      port.postMessage(message, transfer);
    } else {
      port.postMessage(message);
    }
  },
  nowMs: () => performance.now(),
  schedule: (fn) => {
    setImmediate(fn);
  },
});

port.on('message', (msg: RunnerToWorkerMessage) => {
  handleMessage(msg);
});
