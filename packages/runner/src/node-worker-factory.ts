import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import type { RunnerToWorkerMessage, WorkerToRunnerMessage } from '@evodrive/shared';
import type { TransferBuffer, WorkerFactory, WorkerLike } from './worker-like.js';

const require = createRequire(import.meta.url);

function resolveNodeWorkerSpec(): { url: URL; execArgv: string[] } {
  const isTsSource = import.meta.url.endsWith('.ts');
  if (!isTsSource) {
    return {
      url: new URL('./node-worker.js', import.meta.url),
      execArgv: [],
    };
  }
  const tsxEntry = require.resolve('tsx');
  return {
    url: new URL('./node-worker.ts', import.meta.url),
    execArgv: ['--conditions=development', '--import', pathToFileURL(tsxEntry).href],
  };
}

/**
 * Creates a WorkerFactory backed by Node's worker_threads executing the exact
 * same sim-worker-core used in Browser Web Workers.
 */
export function createNodeWorkerFactory(): WorkerFactory {
  const { url, execArgv } = resolveNodeWorkerSpec();

  return () => {
    const worker = new Worker(url, { execArgv });

    const wrapped: WorkerLike = {
      postMessage(message: RunnerToWorkerMessage, transfer?: readonly TransferBuffer[]) {
        if (transfer && transfer.length > 0) {
          worker.postMessage(message, [...transfer]);
        } else {
          worker.postMessage(message);
        }
      },
      onMessage(handler: (message: WorkerToRunnerMessage) => void) {
        worker.on('message', handler);
      },
      onError(handler: (error: Error) => void) {
        worker.on('error', handler);
      },
      async terminate() {
        await worker.terminate();
      },
    };

    return wrapped;
  };
}
