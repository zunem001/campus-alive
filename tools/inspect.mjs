// Ad-hoc visual/diag probe. Usage: node tools/inspect.mjs
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
mkdirSync('shots', { recursive: true });
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--window-size=1440,900'],
  defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' });
await page.waitForFunction('window.CAMPUS');
await new Promise((r) => setTimeout(r, 1200));

await page.evaluate(() => window.CAMPUS.debug.jump('lectures'));
await new Promise((r) => setTimeout(r, 1500));

const info = await page.evaluate(() => {
  const pop = window.CAMPUS.population;
  const seated = pop.npcs.filter((n) => n.active && n.state === 'sit' && n.spot?.kind === 'lectureSeats');
  return {
    npcs: pop.npcs.length,
    seatedLecture: seated.length,
    sample: seated.slice(0, 3).map((n) => ({
      pos: n.rig.group.position.toArray(),
      visible: n.rig.group.visible,
      seat: [n.spot.x, n.spot.z],
    })),
    seats: window.CAMPUS.campus.spots.lectureSeats.length,
    lectureNpcs: pop.npcs.filter((n) => n.rig.group.visible && n.rig.group.position.x < -16 && n.rig.group.position.x > -44).length,
  };
});
console.log(JSON.stringify(info, null, 2));

// view from the stage, looking back at the seats
await page.evaluate(() => {
  window.CAMPUS.debug.teleport(-36.5, 6, -Math.PI / 2, -0.06, 4.5);
});
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: 'shots/probe-stage.png' });

// doorway view, looking west
await page.evaluate(() => {
  window.CAMPUS.debug.teleport(-20.5, 6, Math.PI / 2, -0.05, 4.2);
});
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: 'shots/probe-door.png' });

// cafeteria
await page.evaluate(() => {
  window.CAMPUS.debug.jump('lunch');
  window.CAMPUS.debug.setProgress(0.47);
  window.CAMPUS.debug.teleport(27, 14, -Math.PI / 2, -0.05, 4.5);
});
await new Promise((r) => setTimeout(r, 1600));
await page.screenshot({ path: 'shots/probe-cafe.png' });

console.log('errors:', errors.length ? errors : 'none');
await browser.close();
