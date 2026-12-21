import { performance } from 'node:perf_hooks';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { parentPort } from 'node:worker_threads';
import type { RunnerToWorkerMessage, WorkerToRunnerMessage } from '@evodrive/shared';
import { attachSimWorkerCore } from './sim-worker-core.js';
import type { TransferBuffer } from './worker-like.js';

if (!parentPort) {
  throw new Error('node-worker must run inside a Node worker_threads Worker');
}

const port = parentPort;
let gcFn: (() => void) | null = null;

function runWorkerGc(): void {
  if (gcFn === null) {
    setFlagsFromString('--expose_gc');
    gcFn = runInNewContext('gc') as () => void;
  }
  gcFn();
}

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
  heapUsedBytes(forceGc = false): number | null {
    if (forceGc) {
      runWorkerGc();
    }
    return process.memoryUsage().heapUsed;
  },
});

port.on('message', (msg: RunnerToWorkerMessage) => {
  handleMessage(msg);
});
