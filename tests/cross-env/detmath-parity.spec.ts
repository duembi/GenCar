import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import {
  createRng,
  detAtan2,
  detCos,
  detExp,
  detLog,
  detSin,
  float64ToHex,
} from '@evodrive/sim-core';
import { getBrowserVersionInfo, launchHeadlessChromium } from './chromium-helper.js';

const TOTAL_INPUTS = 1_000_000;
const SEED = 20260420;
const detmathEntry = fileURLToPath(
  new URL('../../packages/sim-core/src/detmath.ts', import.meta.url),
);
const rngEntry = fileURLToPath(new URL('../../packages/sim-core/src/rng.ts', import.meta.url));

interface ParityDigests {
  readonly count: number;
  readonly sinSha256: string;
  readonly cosSha256: string;
  readonly atan2Sha256: string;
  readonly logSha256: string;
  readonly expSha256: string;
}

function sha256HexNode(buf: Float64Array): string {
  return createHash('sha256')
    .update(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength))
    .digest('hex');
}

function computeNodeDigests(): ParityDigests {
  const rng = createRng(SEED);
  const sinBuf = new Float64Array(TOTAL_INPUTS);
  const cosBuf = new Float64Array(TOTAL_INPUTS);
  const atan2Buf = new Float64Array(TOTAL_INPUTS);
  const logBuf = new Float64Array(TOTAL_INPUTS);
  const expBuf = new Float64Array(TOTAL_INPUTS);

  for (let i = 0; i < TOTAL_INPUTS; i += 1) {
    const bucket = i & 3;
    let x: number;
    if (bucket === 0) {
      // Core physics angles [-pi, pi]
      x = (rng.nextFloat() * 2 - 1) * Math.PI;
    } else if (bucket === 1) {
      // Multi-turn wheel angles [-1000, 1000]
      x = (rng.nextFloat() * 2 - 1) * 1000;
    } else if (bucket === 2) {
      // Huge Payne-Hanek & tiny underflow angles
      x = (i & 4) === 0 ? (rng.nextFloat() * 2 - 1) * 1e12 : (rng.nextFloat() * 2 - 1) * 1e-7;
    } else {
      // Near multiples of pi/2
      const k = Math.floor((rng.nextFloat() * 2 - 1) * 50);
      x = k * (Math.PI * 0.5) + (rng.nextFloat() * 2 - 1) * 1e-5;
    }

    const ay = (rng.nextFloat() * 2 - 1) * (bucket === 2 ? 1e12 : 100);
    const ax = (rng.nextFloat() * 2 - 1) * (bucket === 2 ? 1e12 : 100);
    const logExp = (rng.nextFloat() * 2 - 1) * 280;
    const lx = Math.max(1e-300, rng.nextFloat() * detExp(logExp * 0.6931471805599453));
    const ex = (rng.nextFloat() * 2 - 1) * 700;

    sinBuf[i] = detSin(x);
    cosBuf[i] = detCos(x);
    atan2Buf[i] = detAtan2(ay, ax);
    logBuf[i] = detLog(lx);
    expBuf[i] = detExp(ex);
  }

  return {
    count: TOTAL_INPUTS,
    sinSha256: sha256HexNode(sinBuf),
    cosSha256: sha256HexNode(cosBuf),
    atan2Sha256: sha256HexNode(atan2Buf),
    logSha256: sha256HexNode(logBuf),
    expSha256: sha256HexNode(expBuf),
  };
}

async function bundleBrowserParity(): Promise<string> {
  const result = await esbuild.build({
    stdin: {
      contents: `
        import { detAtan2, detCos, detExp, detLog, detSin, float64ToHex } from ${JSON.stringify(detmathEntry)};
        import { createRng } from ${JSON.stringify(rngEntry)};

        async function sha256Hex(arr) {
          const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(arr.buffer));
          const bytes = new Uint8Array(digest);
          let hex = '';
          for (let i = 0; i < bytes.length; i += 1) {
            hex += bytes[i].toString(16).padStart(2, '0');
          }
          return hex;
        }

        globalThis.__runDetmathParity = async function(total, seed) {
          const rng = createRng(seed);
          const sinBuf = new Float64Array(total);
          const cosBuf = new Float64Array(total);
          const atan2Buf = new Float64Array(total);
          const logBuf = new Float64Array(total);
          const expBuf = new Float64Array(total);

          for (let i = 0; i < total; i += 1) {
            const bucket = i & 3;
            let x;
            if (bucket === 0) {
              x = (rng.nextFloat() * 2 - 1) * Math.PI;
            } else if (bucket === 1) {
              x = (rng.nextFloat() * 2 - 1) * 1000;
            } else if (bucket === 2) {
              x = (i & 4) === 0 ? (rng.nextFloat() * 2 - 1) * 1e12 : (rng.nextFloat() * 2 - 1) * 1e-7;
            } else {
              const k = Math.floor((rng.nextFloat() * 2 - 1) * 50);
              x = k * (Math.PI * 0.5) + (rng.nextFloat() * 2 - 1) * 1e-5;
            }

            const ay = (rng.nextFloat() * 2 - 1) * (bucket === 2 ? 1e12 : 100);
            const ax = (rng.nextFloat() * 2 - 1) * (bucket === 2 ? 1e12 : 100);
            const logExp = (rng.nextFloat() * 2 - 1) * 280;
            const lx = Math.max(1e-300, rng.nextFloat() * detExp(logExp * 0.6931471805599453));
            const ex = (rng.nextFloat() * 2 - 1) * 700;

            sinBuf[i] = detSin(x);
            cosBuf[i] = detCos(x);
            atan2Buf[i] = detAtan2(ay, ax);
            logBuf[i] = detLog(lx);
            expBuf[i] = detExp(ex);
          }

          return {
            count: total,
            sinSha256: await sha256Hex(sinBuf),
            cosSha256: await sha256Hex(cosBuf),
            atan2Sha256: await sha256Hex(atan2Buf),
            logSha256: await sha256Hex(logBuf),
            expSha256: await sha256Hex(expBuf),
          };
        };
        globalThis.__float64ToHex = float64ToHex;
      `,
      resolveDir: fileURLToPath(new URL('.', import.meta.url)),
      loader: 'ts',
    },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    write: false,
  });
  const out = result.outputFiles[0];
  if (!out) {
    throw new Error('esbuild produced no output for detmath-parity bundle');
  }
  return out.text;
}

async function main(): Promise<void> {
  const nodeDigests = computeNodeDigests();
  const bundleJs = await bundleBrowserParity();

  // Serve over 127.0.0.1 so crypto.subtle is available in headless Chromium
  const server = createServer((req, res) => {
    if (req.url === '/parity.js') {
      res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8' });
      res.end(bundleJs);
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(
      '<!doctype html><html><head><meta charset="utf-8"></head><body><script src="/parity.js"></script></body></html>',
    );
  });

  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', () => resolveListen()));
  const port = (server.address() as AddressInfo).port;
  const browser = await launchHeadlessChromium();

  let browserDigests: ParityDigests;
  let chromeInfo = { product: 'unknown', jsVersion: 'unknown', userAgent: 'unknown' };

  try {
    chromeInfo = await getBrowserVersionInfo(browser);
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${String(port)}/`, { waitUntil: 'load' });
    browserDigests = await page.evaluate(
      ({ total, seed }) => {
        const fn = (
          globalThis as unknown as {
            __runDetmathParity: (n: number, s: number) => Promise<ParityDigests>;
          }
        ).__runDetmathParity;
        return fn(total, seed);
      },
      { total: TOTAL_INPUTS, seed: SEED },
    );
  } finally {
    await browser.close();
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
  }

  const keys: (keyof Omit<ParityDigests, 'count'>)[] = [
    'sinSha256',
    'cosSha256',
    'atan2Sha256',
    'logSha256',
    'expSha256',
  ];

  process.stdout.write(
    `[detmath-parity] inputs=${String(TOTAL_INPUTS)} nodeV8=${process.versions.v8} chrome=${chromeInfo.product} chromeV8=${chromeInfo.jsVersion}\n`,
  );

  const mismatches: string[] = [];
  for (const key of keys) {
    const nHash = nodeDigests[key];
    const bHash = browserDigests[key];
    const match = nHash === bHash;
    process.stdout.write(
      `[detmath-parity] ${key}: node=${nHash} chrome=${bHash} match=${String(match)}\n`,
    );
    if (!match) {
      mismatches.push(`${key}: node=${nHash} chrome=${bHash}`);
    }
  }

  // Silence unused import lint if float64ToHex is reserved for mismatch diagnostics
  void float64ToHex;

  if (mismatches.length > 0) {
    for (const m of mismatches) {
      process.stderr.write(`DETMATH PARITY FAILURE: ${m}\n`);
    }
    process.exit(1);
  }

  process.stdout.write(
    `[detmath-parity] PASS: 0 bit differences across ${String(TOTAL_INPUTS)} inputs for detSin/detCos/detAtan2/detLog/detExp\n`,
  );
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`);
  process.exit(1);
});
