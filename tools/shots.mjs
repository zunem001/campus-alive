// Generates the three hand-in screenshots from the real build.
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
page.on('pageerror', (err) => errors.push(err.message));
page.on('response', (res) => { if (res.status() >= 400) errors.push(`[http ${res.status()}] ${res.url()}`); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await page.goto(url, { waitUntil: 'networkidle0', timeout: 60000 });
await page.waitForFunction('window.CAMPUS !== undefined', { timeout: 60000 });
await sleep(2200);

// 1 · morning arrival, opening frame
await page.screenshot({ path: 'shots/01-morning-arrival.png' });

// 2 · a lecture in progress, from the back of the theatre
await page.evaluate(() => {
  const g = window.CAMPUS;
  g.debug.jump('lectures');
  g.debug.teleport(-20.5, 6, Math.PI / 2, -0.05, 4.2);
});
await sleep(1600);
await page.screenshot({ path: 'shots/02-lecture.png' });

// 3 · the bus leaving the bay at golden hour
await page.evaluate(() => {
  const g = window.CAMPUS;
  g.debug.jump('dismissal');
  g.debug.setProgress(0.9);
  g.debug.teleport(12, 62, 2.2, -0.06, 7);
});
await sleep(3500);
await page.screenshot({ path: 'shots/03-bus-golden-hour.png' });

const counts = await page.evaluate(() => window.CAMPUS.debug.counts());
console.log(JSON.stringify({ counts, errors }, null, 2));
await browser.close();
