// Deterministic checks for timing-sensitive interactions, stepping the sim
// directly instead of relying on slow headless frames.
import puppeteer from 'puppeteer-core';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--window-size=1000,700'],
  defaultViewport: { width: 1000, height: 700 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' });
await page.waitForFunction('window.CAMPUS');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1000);

await page.evaluate(() => {
  const g = window.CAMPUS;
  g.debug.jump('dismissal');
  g.debug.setProgress(0.845);
});
await sleep(800);

const boarding = await page.evaluate(() => {
  const g = window.CAMPUS;
  const bus = g.vehicles.bus;
  const ctx = { progress: g.progress, phase: 'dismissal', raining: false, player: g.player, population: g.population, bus, dt: 0.05 };
  for (let i = 0; i < 900 && bus.boardedCount < 4; i++) g.population.update(0.05, ctx);
  const states = {};
  for (const n of g.population.npcs.filter((n) => n.spot?.kind === 'busQueue')) states[n.state] = (states[n.state] || 0) + 1;
  return { boarded: bus.boardedCount, open: bus.boardingOpen, states };
});

const ball = await page.evaluate(() => {
  const g = window.CAMPUS;
  g.debug.teleport(28, 40, Math.PI / 2, -0.1, 5);
  const shot = g.player.shoot();
  for (let i = 0; i < 240 && g.player.ballState === 'flying'; i++) g.player._updateBall(1 / 60);
  return { shot, scored: g.player.scored, state: g.player.ballState };
});

console.log(JSON.stringify({ boarding, ball, errors }, null, 2));
await browser.close();
