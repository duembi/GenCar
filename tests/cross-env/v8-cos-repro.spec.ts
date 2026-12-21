import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { detCos, float64ToHex } from '@evodrive/sim-core';
import { getBrowserVersionInfo, launchHeadlessChromium } from './chromium-helper.js';

const X = 2.3888449846182427; // 0x40031c5ac261311a
const detmathEntry = fileURLToPath(
  new URL('../../packages/sim-core/src/detmath.ts', import.meta.url),
);

async function bundleDetmath(): Promise<string> {
  const result = await esbuild.build({
    stdin: {
      contents: `
        import { detCos, float64ToHex } from ${JSON.stringify(detmathEntry)};
        globalThis.__detRepro = { detCos, float64ToHex };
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
    throw new Error('esbuild produced no output for detmath repro bundle');
  }
  return out.text;
}

async function main(): Promise<void> {
  const bundleJs = await bundleDetmath();
  const browser = await launchHeadlessChromium();
  let chromeCosHex = '';
  let chromeDetCosHex = '';
  let chromeInfo = { product: 'unknown', jsVersion: 'unknown', userAgent: 'unknown' };

  try {
    chromeInfo = await getBrowserVersionInfo(browser);
    const page = await browser.newPage();
    await page.addScriptTag({ content: bundleJs });
    const res = await page.evaluate((x) => {
      const api = (
        globalThis as unknown as {
          __detRepro: { detCos: (v: number) => number; float64ToHex: (v: number) => string };
        }
      ).__detRepro;
      return {
        nativeCosHex: api.float64ToHex(Math.cos(x)),
        detCosHex: api.float64ToHex(api.detCos(x)),
      };
    }, X);
    chromeCosHex = res.nativeCosHex;
    chromeDetCosHex = res.detCosHex;
  } finally {
    await browser.close();
  }

  const xHex = float64ToHex(X);
  const nodeCosHex = float64ToHex(Math.cos(X));
  const nodeDetCosHex = float64ToHex(detCos(X));
  const nativeMatch = nodeCosHex === chromeCosHex;
  const detMatch = nodeDetCosHex === chromeDetCosHex;

  process.stdout.write(
    [
      `[v8-cos-repro] node=${process.version} nodeV8=${process.versions.v8}`,
      `[v8-cos-repro] chrome=${chromeInfo.product} chromeV8=${chromeInfo.jsVersion}`,
      `[v8-cos-repro] x=${String(X)} xHex=${xHex}`,
      `[v8-cos-repro] native Math.cos(x): node=${nodeCosHex} chrome=${chromeCosHex} match=${String(nativeMatch)}`,
      `[v8-cos-repro] detCos(x):        node=${nodeDetCosHex} chrome=${chromeDetCosHex} match=${String(detMatch)}`,
    ].join('\n') + '\n',
  );

  if (!detMatch) {
    process.stderr.write(
      `V8-COS-REPRO FAILURE: detCos mismatch node=${nodeDetCosHex} chrome=${chromeDetCosHex}\n`,
    );
    process.exit(1);
  }
  process.stdout.write('[v8-cos-repro] PASS: detCos(x) is bit-identical across Node and Chrome\n');
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`);
  process.exit(1);
});
