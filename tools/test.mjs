// Functional checks against the real build.
import puppeteer from 'puppeteer-core';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--window-size=1280,800'],
  defaultViewport: { width: 1280, height: 800 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' });
await page.waitForFunction('window.CAMPUS');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1200);

const results = {};
const counts0 = await page.evaluate(() => window.CAMPUS.debug.counts());

// --- lecture seating + player sit/stand
await page.evaluate(() => window.CAMPUS.debug.jump('lectures'));
await sleep(1200);
results.lecture = await page.evaluate(() => {
  const g = window.CAMPUS;
  const seated = g.population.npcs.filter((n) => n.active && n.state === 'sit' && n.spot?.kind === 'lectureSeats').length;
  const sat = g.debug.sitLecture();
  const modeAfterSit = g.player.mode;
  g.player.stand();
  return { seatedNpcs: seated, playerSat: sat, modeAfterSit, modeAfterStand: g.player.mode };
});

// --- bus: open boarding, NPCs board, bus departs
await page.evaluate(() => {
  window.CAMPUS.debug.jump('dismissal');
  window.CAMPUS.debug.setProgress(0.84);
});
await sleep(1500);
const busOpen = await page.evaluate(() => ({
  open: window.CAMPUS.vehicles.bus.boardingOpen,
  state: window.CAMPUS.vehicles.bus.state,
  queued: window.CAMPUS.population.npcs.filter((n) => n.spot?.kind === 'busQueue').length,
}));
await sleep(8000);
const busMid = await page.evaluate(() => ({
  boarded: window.CAMPUS.vehicles.bus.boardedCount,
  open: window.CAMPUS.vehicles.bus.boardingOpen,
  state: window.CAMPUS.vehicles.bus.state,
}));
// ride the bus: put the player at the door, board, then push the clock to departure
const ride = await page.evaluate(() => {
  const g = window.CAMPUS;
  const door = g.vehicles.busDoorPosition();
  g.debug.teleport(door.x + 0.3, door.z, Math.PI, -0.1, 5);
  const boarded = g.player.boardBus();
  g.debug.setProgress(0.95);
  return { boarded, mode: g.player.mode };
});
await sleep(8000);
const rideAfter = await page.evaluate(() => ({
  busState: window.CAMPUS.vehicles.bus.state,
  busPos: [window.CAMPUS.vehicles.bus.group.position.x.toFixed(1), window.CAMPUS.vehicles.bus.group.position.z.toFixed(1)],
  playerMode: window.CAMPUS.player.mode,
  busVisible: window.CAMPUS.vehicles.bus.group.visible,
}));

// --- car yields at the crossing
await page.evaluate(() => {
  window.CAMPUS.debug.jump('sports');
  window.CAMPUS.player.handleRideEnd(false);
});
await sleep(1000);
const yieldTest = await page.evaluate(async () => {
  const g = window.CAMPUS;
  const v = g.vehicles;
  g.debug.teleport(5, 50, 0, -0.15, 5); // stand on the ring crossing
  const car = v.ringCars[0];
  car.u = (v.ringCrossU - 0.012 + 1) % 1;
  car.speed = 5;
  const before = car.speed;
  await new Promise((r) => setTimeout(r, 1600));
  return { before, after: +car.speed.toFixed(2), pedNear: v.pedestrianNear({ player: g.player, population: g.population }, g.campus.crossings[1]) };
});

// --- basketball
const ball = await page.evaluate(async () => {
  const g = window.CAMPUS;
  g.debug.teleport(28, 40, Math.PI / 2, -0.1, 5);
  const shot = g.player.shoot();
  await new Promise((r) => setTimeout(r, 6000));
  return { shot, scored: g.player.scored, state: g.player.ballState };
});

// --- day restart does not duplicate objects
await page.evaluate(() => { window.CAMPUS.player.exitFlyover?.(); window.CAMPUS.debug.setProgress(0.9995); });
await sleep(2500);
await page.evaluate(() => window.CAMPUS.debug.jump('arrival'));
await sleep(1500);
const counts1 = await page.evaluate(() => window.CAMPUS.debug.counts());

console.log(JSON.stringify({ counts0, lecture: results.lecture, busOpen, busMid, ride, rideAfter, yieldTest, ball, counts1, errors }, null, 2));
await browser.close();
