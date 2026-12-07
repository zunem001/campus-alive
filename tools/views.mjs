// Ground-level view probes for art direction.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
mkdirSync('shots', { recursive: true });
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--window-size=1440,900'],
  defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' });
await page.waitForFunction('window.CAMPUS');
await new Promise((r) => setTimeout(r, 1500));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1 · opening frame from the road
await page.evaluate(() => window.CAMPUS.debug.teleport(0, 88, 0, -0.1, 5.5));
await sleep(900);
await page.screenshot({ path: 'shots/20-opening.png' });

// 2 · courtyard toward the tower + lecture + bridge
await page.evaluate(() => window.CAMPUS.debug.teleport(14, 38, 0.55, -0.03, 7));
await sleep(900);
await page.screenshot({ path: 'shots/21-courtyard.png' });

// 3 · golden hour: the bus ready to leave the bay
await page.evaluate(() => {
  const g = window.CAMPUS;
  g.debug.jump('dismissal');
  g.debug.setProgress(0.9);
  g.debug.teleport(12, 62, 2.2, -0.06, 7);
});
await sleep(3500);
await page.screenshot({ path: 'shots/22-golden-bus.png' });

console.log('errors:', errors.length ? errors : 'none');
await browser.close();
