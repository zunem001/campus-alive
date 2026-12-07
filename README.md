# CAMPUS ALIVE — Hillbrook Academy

A playable 3D school-campus miniature rendered entirely with **Three.js (WebGL)** —
no engine, no pre-made models, no flythrough video. Every texture, building,
character and sound is generated procedurally in code at load time.

## Run it

Any static file server works (no build step):

```bash
node server.mjs . 8734        # → http://localhost:8734/
# or: npx serve .   /   python -m http.server 8734
```

Three.js r160 loads from a CDN via import map, so the first load needs internet.

## The school day

One real second = one game minute. The day runs **08:00 → 16:00** (480 s):

| Phase | Time | What happens |
|---|---|---|
| Morning arrival | 08:00–08:40 | Students stream in through the gate, late ones jog |
| Lectures | 08:40–10:10 | Students file into the lecture theatre and sit; lecturer teaches |
| Break | 10:10–11:40 | Courtyard, benches, library, hoops |
| Lunch | 11:40–12:40 | Tables in the cafeteria — **a short rain shower (11:52–12:24)** sends everyone under the blue canopies |
| Sports & clubs | 12:40–14:40 | Pitch jogging, basketball, library |
| Dismissal | 14:40–16:00 | Bus arrives at the bay, students **queue and board one by one**, then the bus drives out through the gate in golden-hour light; cars take the parking-lane home |

Jump anywhere in the day with the ⏱ button (or `T`). `R` restarts the day cleanly —
NPCs and vehicles are fully rebuilt, so nothing duplicates.

## Controls

- **WASD / arrows** — move (drag mouse to orbit the camera, wheel to zoom)
- **E** — sit in a lecture / on a bench, board & ride the bus
- **Space** — shoot a basket (near the courts; parabolic arc, rim detection, streak counter)
- **M** — campus map · **T** — time jump · **R** — restart day · **Esc** — stand up / close panels
- **Mobile** — left half of the screen is a move stick, right half looks around,
  round buttons are interact (E) and shoot (🏀)

## Screenshot / debug params

- `?t=arrival|lecture|lunch|rain|golden|sports` (or a raw minute like `?t=733`) — jump the clock
- `&shot=1` — hide the HUD and use a cinematic camera for that moment
- `&freeze=1` — stop the clock (combine with `t` for static frames)

Example: `http://localhost:8734/?t=golden&shot=1`

## Source map

```
index.html        DOM shell, import map, HUD styling
src/config.js     palette, day schedule, weather, layout, nav graph
src/textures.js   canvas-generated brick/facade/grass/court/sign textures
src/world.js      campus geometry: buildings, interiors, props, greenery, colliders, seats
src/chars.js      character factory + walk/jog/sit/teach/cheer animation
src/sky.js        sky dome shader, sun path, rain particles, wet-ground blend, clock hands
src/npcs.js       schedules, Dijkstra/BFS routing, seating, rain retreat, boarding queue
src/vehicles.js   bus state machine (arrive → board → depart), lane traffic that yields
src/player.js     third-person controller, AABB slide collision, interactions, basketball
src/audio.js      procedural WebAudio: footsteps, rain, engine, bell, dings (no files)
src/ui.js         clock HUD, map canvas, menus, mobile joystick
src/main.js       orchestrator, day clock, phase changes, camera modes
```

## Deploy

Pure static files — push the folder to any static host:

```bash
gh repo create campus-alive --public --source . --push
gh api repos/{owner}/campus-alive/pages -X POST -f build_type=webkit
# → https://<owner>.github.io/campus-alive/
```