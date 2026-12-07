// Quick headless smoke test: load the app, print console errors, save a shot.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const url = process.env.URL || 'http://localhost:5173/';
mkdirSync('shots', { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--window-size=1440,900'],
  defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.type() === 'warning') errors.push(`[${msg.type()}] ${msg.text()}`);
});
page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`));
page.on('response', (res) => { if (res.status() >= 400) errors.push(`[http ${res.status()}] ${res.url()}`); });
await page.goto(url, { waitUntil: 'networkidle0', timeout: 60000 });
await page.waitForFunction('window.CAMPUS !== undefined', { timeout: 60000 }).catch(() => {});
await new Promise((r) => setTimeout(r, 2500));
await page.screenshot({ path: 'shots/smoke.png' });
const info = await page.evaluate(() => {
  if (!window.CAMPUS) return { ready: false };
  return {
    ready: true,
    counts: window.CAMPUS.debug.counts(),
    quality: window.CAMPUS.quality,
    progress: window.CAMPUS.progress,
    player: { x: window.CAMPUS.player.position.x, z: window.CAMPUS.player.position.z },
  };
});
console.log(JSON.stringify(info, null, 2));
console.log('--- console ---');
console.log(errors.length ? errors.join('\n') : 'no errors');
await browser.close();
