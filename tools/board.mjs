// Check NPC bus boarding and capture the lunch shower.
import puppeteer from 'puppeteer-core';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--window-size=1440,900'],
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' });
await page.waitForFunction('window.CAMPUS');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1200);

// boarding
await page.evaluate(() => {
  window.CAMPUS.debug.jump('dismissal');
  window.CAMPUS.debug.setProgress(0.845);
});
await sleep(16000);
const boarding = await page.evaluate(() => {
  const g = window.CAMPUS;
  const q = g.population.npcs.filter((n) => n.spot?.kind === 'busQueue');
  const states = {};
  for (const n of q) states[n.state] = (states[n.state] || 0) + 1;
  return {
    boarded: g.vehicles.bus.boardedCount,
    open: g.vehicles.bus.boardingOpen,
    queueStates: states,
    hiddenNpcs: g.population.npcs.filter((n) => !n.rig.group.visible).length,
  };
});
console.log('boarding:', JSON.stringify(boarding));

// lunch shower
await page.evaluate(() => {
  const g = window.CAMPUS;
  g.debug.jump('lunch');
  g.debug.setProgress(0.55);
  g.debug.teleport(10, 36, 0.4, -0.08, 7);
});
await sleep(5000);
const rain = await page.evaluate(() => ({
  rain: +window.CAMPUS.weather.rain.toFixed(2),
  wet: +window.CAMPUS.weather.wet.toFixed(2),
  puddlesVisible: window.CAMPUS.campus.puddles.visible,
  underCover: window.CAMPUS.population.npcs.filter((n) => n.spot?.kind === 'canopy').length,
}));
console.log('rain:', JSON.stringify(rain));
await page.screenshot({ path: 'shots/23-lunch-rain.png' });
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
