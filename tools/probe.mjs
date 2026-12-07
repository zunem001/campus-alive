// Scene-graph probe: where are the buildings and can the camera see them?
import puppeteer from 'puppeteer-core';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--window-size=1200,800'],
  defaultViewport: { width: 1200, height: 800 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' });
await page.waitForFunction('window.CAMPUS');
await new Promise((r) => setTimeout(r, 1200));

const info = await page.evaluate(() => {
  const g = window.CAMPUS;
  const THREE = g.debug.THREE;
  g.debug.teleport(0, 20, 0, 0.02, 6);
  g.player._placeCamera(true);
  const cam = g.camera;
  const out = { objects: [], hits: [], camera: { pos: cam.position.toArray() } };

  g.scene.traverse((o) => {
    if (o.name && (o.name.includes('tower') || o.name.includes('lecture') || o.name.includes('gate'))) {
      let bs = null;
      if (o.geometry) {
        o.geometry.computeBoundingSphere();
        bs = { center: o.geometry.boundingSphere.center.toArray(), r: o.geometry.boundingSphere.radius };
      }
      out.objects.push({ name: o.name, type: o.type, visible: o.visible, pos: o.position.toArray(), bs, mat: o.material?.name || o.material?.type });
    }
  });

  const dir = new THREE.Vector3(0, 0.05, -1).normalize();
  const rc = new THREE.Raycaster(cam.position.clone(), dir, 0.1, 60);
  const hits = rc.intersectObjects(g.scene.children, true);
  out.hits = hits.slice(0, 8).map((h) => ({ name: h.object.name, dist: +h.distance.toFixed(2), point: h.point.toArray().map((v) => +v.toFixed(1)) }));
  out.spots = { lecture: g.campus.spots.lectureSeats.length, mapFeatures: g.campus.mapFeatures.length };
  return out;
});
console.log(JSON.stringify(info, null, 2));
const shotPage = page;
await new Promise((r) => setTimeout(r, 700));
await shotPage.screenshot({ path: 'shots/13-tower-recheck.png' });
await browser.close();
