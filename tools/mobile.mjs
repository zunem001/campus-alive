// Phone-sized viewport test (touch enabled).
import puppeteer from 'puppeteer-core';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const url = process.env.URL || 'http://localhost:5173/';
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url, { waitUntil: 'networkidle0' });
await page.waitForFunction('window.CAMPUS');
await new Promise((r) => setTimeout(r, 2500));
const info = await page.evaluate(() => ({
  quality: window.CAMPUS.quality,
  npcs: window.CAMPUS.population.npcs.length,
  activeNpcs: window.CAMPUS.population.npcs.filter((n) => n.active).length,
  mobileControls: getComputedStyle(document.getElementById('mobileControls')).display,
  canvas: [document.getElementById('scene').width, document.getElementById('scene').height],
}));
await page.screenshot({ path: 'shots/mobile.png' });
console.log(JSON.stringify({ info, errors }, null, 2));
await browser.close();
