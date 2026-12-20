import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { randomGenome, serializeGenome } from '@evodrive/evo';
import { WorkerPool, createNodeWorkerFactory } from '@evodrive/runner';
import { parseSimConfig, type CarStats, type GenomeJson } from '@evodrive/shared';
import { createInitRng } from '@evodrive/sim-core';
import { getBrowserVersionInfo, launchHeadlessChromium } from './chromium-helper.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const SEED = 42;
const TRACK_ID = 0;
const CAR_COUNT = 5;

async function bundleBrowserWorker(): Promise<string> {
  const entry = resolve(repoRoot, 'packages/runner/src/browser-worker.ts');
  const buildResult = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    write: false,
    conditions: ['development'],
  });
  const out = buildResult.outputFiles[0];
  if (!out) {
    throw new Error('esbuild produced no output for browser-worker.ts');
  }
  return out.text;
}

async function main(): Promise<void> {
  const cfg = parseSimConfig(
    JSON.parse(readFileSync(resolve(repoRoot, 'config/sim.default.json'), 'utf8')) as unknown,
  );
  const initRng = createInitRng(SEED);
  const genomes = Array.from({ length: CAR_COUNT }, (_, i) =>
    randomGenome(initRng, cfg.vehicle, 0, i),
  );
  const genomeJsons: GenomeJson[] = genomes.map((g) => serializeGenome(g));

  // 1. Run in Node worker_threads via WorkerPool (workers = 1)
  const nodePool = new WorkerPool(createNodeWorkerFactory(), 1);
  let nodeResults: readonly CarStats[] = [];
  try {
    await nodePool.init(cfg, SEED, TRACK_ID);
    const res = await nodePool.runGeneration(0, genomes, { speed: { kind: 'unlimited' } });
    nodeResults = res.results;
  } finally {
    await nodePool.dispose();
  }

  // 2. Bundle browser worker and run the exact same 5 genomes inside Chromium Web Worker
  const workerBundleJs = await bundleBrowserWorker();
  const server = createServer((req, res) => {
    if (req.url === '/worker.js') {
      res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8' });
      res.end(workerBundleJs);
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>');
  });

  await new Promise<void>((resolveListen) => {
    server.listen(0, '127.0.0.1', () => resolveListen());
  });
  const port = (server.address() as AddressInfo).port;
  let browserResults: CarStats[] = [];
  const browser = await launchHeadlessChromium();
  const chromeInfo = await getBrowserVersionInfo(browser);
  process.stdout.write(
    `[parity] node=${process.version} nodeV8=${process.versions.v8} chrome=${chromeInfo.product} chromeV8=${chromeInfo.jsVersion}\n`,
  );

  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${String(port)}/`, { waitUntil: 'load' });

    browserResults = await page.evaluate(
      ({ config, runSeed, trackId, cars }) =>
        new Promise<CarStats[]>((resolveRun, rejectRun) => {
          interface BrowserWorkerInstance {
            onerror: ((ev: { message: string }) => void) | null;
            onmessage: ((ev: { data: unknown }) => void) | null;
            postMessage(msg: unknown): void;
            terminate(): void;
          }
          const scope = globalThis as unknown as {
            Worker: new (url: string) => BrowserWorkerInstance;
          };
          const worker = new scope.Worker('/worker.js');
          worker.onerror = (ev) => {
            worker.terminate();
            rejectRun(new Error(`Browser worker error: ${ev.message}`));
          };
          worker.onmessage = (ev) => {
            const msg = ev.data as {
              type: string;
              results?: CarStats[];
              message?: string;
            };
            if (msg.type === 'ready') {
              worker.postMessage({
                type: 'startGeneration',
                generation: 0,
                carIndices: cars.map((_, idx) => idx),
                genomes: cars,
                modelVersions: {},
              });
            } else if (msg.type === 'generationDone' && msg.results) {
              worker.terminate();
              resolveRun(msg.results);
            } else if (msg.type === 'error') {
              worker.terminate();
              rejectRun(new Error(`Browser worker runtime error: ${msg.message ?? 'unknown'}`));
            }
          };
          worker.postMessage({
            type: 'init',
            config,
            runSeed,
            trackId,
            workerId: 0,
          });
        }),
      { config: cfg, runSeed: SEED, trackId: TRACK_ID, cars: genomeJsons },
    );
  } finally {
    await browser.close();
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
  }

  // 3. Assert exact bit-for-bit parity across all 5 genomes
  const mismatches: string[] = [];
  if (browserResults.length !== nodeResults.length) {
    mismatches.push(`count mismatch: browser=${browserResults.length} node=${nodeResults.length}`);
  } else {
    for (let i = 0; i < nodeResults.length; i += 1) {
      const n = nodeResults[i];
      const b = browserResults[i];
      if (!n || !b) {
        mismatches.push(`missing result at index ${i}`);
        continue;
      }
      const same =
        n.carIndex === b.carIndex &&
        n.genomeId === b.genomeId &&
        n.cause === b.cause &&
        n.steps === b.steps &&
        n.timeS === b.timeS &&
        n.distanceM === b.distanceM &&
        n.maxDistanceM === b.maxDistanceM;

      process.stdout.write(
        `[parity] car=${n.carIndex} id=${n.genomeId} cause=${n.cause}/${b.cause} steps=${n.steps}/${b.steps} maxDist=${n.maxDistanceM}/${b.maxDistanceM} match=${same}\n`,
      );
      if (!same) {
        mismatches.push(
          `mismatch at car ${i}: node=${JSON.stringify(n)} browser=${JSON.stringify(b)}`,
        );
      }
    }
  }

  if (mismatches.length > 0) {
    for (const m of mismatches) {
      process.stderr.write(`PARITY FAILURE: ${m}\n`);
    }
    process.exit(1);
  }
  process.stdout.write(
    '[parity] PASS: 5/5 genomes matched bit-for-bit (Browser Web Worker === Node worker_threads)\n',
  );
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`);
  process.exit(1);
});
