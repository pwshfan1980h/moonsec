import { attachController } from './gamepad.mjs';

import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const args = process.argv.slice(2);
const opt = (n, f) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : f;
};
const LEVEL = opt('level', '2');
const OUT = path.resolve(opt('out', '.shots/playtest'));
const EXTRA = opt('query', '');
const PORT = Number(opt('port', '5393'));
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
mkdirSync(OUT, { recursive: true });

const vite = spawn(
  process.execPath,
  [path.join(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'],
  { cwd: ROOT, stdio: 'ignore' },
);
for (let i = 0; i < 120; i++) {
  try {
    if ((await fetch(`http://localhost:${PORT}/moonsec/`)).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 250));
}
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const pad = await attachController(page);
  const q = new URLSearchParams({ level: LEVEL, seed: '1234', noguide: '1' });
  for (const [k, v] of new URLSearchParams(EXTRA)) q.set(k, v);
  await page.goto(`http://localhost:${PORT}/moonsec/?${q}`);
  await page.waitForFunction(() => window.__moonsecReady === true, null, { timeout: 30000 });

  const snap = (name) => page.screenshot({ path: path.join(OUT, name + '.png') });
  await page.waitForTimeout(2100);
  await snap('ready');
  await pad.axis(0, 1);
  await page.waitForTimeout(600);
  await snap('walk');
  await pad.axis(0, 0);
  await pad.button(6, true);
  await page.waitForTimeout(900);
  await snap('gatling');
  await pad.button(6, false);
  await pad.press(2);
  await page.waitForFunction(() => window.__moonsec.game.scene.getScene('Game').player.onFoot);
  await page.waitForTimeout(600);
  await snap('pilot');
  await pad.axis(1, -1);
  await page.waitForTimeout(550);
  await snap('jets');
  await pad.axis(1, 0);
  await pad.press(3);
  await snap('pulse');
  const errors = await page.evaluate(() => window.__moonsecErrors);
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
  vite.kill();
}
