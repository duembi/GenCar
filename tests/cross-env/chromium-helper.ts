import { existsSync } from 'node:fs';
import { chromium, type Browser } from 'playwright-core';

export interface BrowserVersionInfo {
  readonly product: string;
  readonly jsVersion: string;
  readonly userAgent: string;
}

export function findChromiumExecutable(): string {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter((p): p is string => typeof p === 'string' && p.length > 0);

  for (const path of candidates) {
    if (existsSync(path)) {
      return path;
    }
  }
  throw new Error(
    `No Chromium/Chrome executable found. Checked: ${candidates.join(', ')}. Set CHROME_PATH.`,
  );
}

export async function launchHeadlessChromium(): Promise<Browser> {
  return chromium.launch({
    executablePath: findChromiumExecutable(),
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
}

export async function getBrowserVersionInfo(browser: Browser): Promise<BrowserVersionInfo> {
  const page = await browser.newPage();
  try {
    const cdp = await page.context().newCDPSession(page);
    const info = (await cdp.send('Browser.getVersion')) as {
      product?: string;
      jsVersion?: string;
      userAgent?: string;
    };
    return {
      product: info.product ?? 'unknown',
      jsVersion: info.jsVersion ?? 'unknown',
      userAgent: info.userAgent ?? 'unknown',
    };
  } finally {
    await page.close();
  }
}
