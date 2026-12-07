# CAMPUS ALIVE · Northwood College

A handcrafted 3D school campus you can walk, sit, play and ride through. One Three.js/WebGL project doubles as the artwork, the playground and an eight-minute school-day simulation.

No login, no paid GPU server, no external API. Every texture, mesh and sound is generated at runtime (plus one hand-authored glTF bench in `assets/bench.gltf`).

## Run it

```bash
npm start          # serves the static build at http://localhost:5173
```

The app is plain ES modules with an import map – no build step needed. Open `index.html` through any static server.

## Controls

| Input | Action |
| --- | --- |
| W A S D / arrows | Walk; hold Shift to jog |
| Mouse drag / wheel | Orbit look / zoom |
| E | Sit in a lecture, sit at a table, board the bus, stand up |
| F | Shoot a basket at the court |
| M | Campus map |
| V | Optional flyover |
| G | Toggle graphics quality |
| S | Mute / unmute |
| H | Controls panel |
| P | Pause the day |

On touch devices: left thumb walks, right thumb looks, round E/F buttons handle interactions.

## What's in the build

- **The campus** – gate, courtyard and fountain, clock tower with a blue covered bridge, lecture theatre (fully explorable inside), cafeteria (explorable), library, arts block, basketball court, football pitch, bus bay, car park and ring road, all procedural and merged by material for performance.
- **Opening frame** – just before the bell, the gate in front, the bus moving in and a late student, the clock tower beyond the trees.
- **The school day** – eight real minutes covering arrival → lectures → lunch → sports → dismissal, with a live clock and jump buttons. Students and staff have different schedules and speeds.
- **People** – 44 original characters with distinct silhouettes, backpacks, staff lanyards and procedural walk/jog/sit/teach animation, reusing shared geometry and materials.
- **The loop** – students enter and sit for lectures; the bus boards students at dismissal; cars follow the ring road, yield at crossings and leave from the car park; the player can shoot a basket, sit in the lecture and ride the bus out of the gate.
- **The surprise** – a brief lunchtime shower: rain streaks, wet reflective pavement, puddles, students hurrying under canopies and the court clearing, followed by returning sun.
- **Light** – distinct morning, rain and golden-hour dismissal palettes, a procedural sky shader, long shadows and warm interior lighting.
- **Sound** – procedural WebAudio footsteps, crowd murmur, rain, bell, basketball and bus engine, with a mute control.
- **Quality** – high/low graphics settings; mobile starts low: fewer NPCs, lighter rain and smaller shadow maps, while keeping the palette and character silhouettes.

## Layout of the source

```
index.html, styles.css      shell, HUD and panels
src/main.js                 renderer, day loop, phase orchestration, debug API
src/world.js                the whole campus, interiors, props, nav graph and spots
src/characters.js           character rig + crowd/schedule simulation
src/vehicles.js             bus, ring cars, parked cars, boarding
src/player.js               third-person controller, sitting, riding, basketball, flyover
src/weather.js              sky, sun, rain, wet pavement
src/audio.js                synthesized sound
src/ui.js                   HUD, map, prompts, panels
src/materials.js            all procedural textures and shared materials
src/builder.js              material-batched geometry merger
src/nav.js                  waypoint graph + A*
src/schedule.js             phase boundaries, clock mapping, rain curve
assets/bench.gltf           hand-authored glTF bench, cloned around campus
tools/                      server, screenshot/test harnesses and the glTF generator
shots/                      screenshots captured from the actual build
```

## Deploy

This is a static site. Any static host works; the project was deployed to GitHub Pages:

1. Push the repository to GitHub.
2. In the repository settings, open **Pages** and set the source to the `main` branch, root folder.
3. The site appears at `https://<user>.github.io/<repo>/`.

Alternatively use `npx serve .`, Netlify Drop or Cloudflare Pages with the project root as the publish directory.

## Honest limitations

- Character animation is procedural (limb rotations), not skinned glTF clips; boarding is a short walk-to-the-door-and-disappear sequence rather than a stepped stair climb.
- Interior detail is concentrated in the lecture theatre and cafeteria; other buildings are exterior-only.
- NPC navigation is waypoint-graph based, with direct-walk fallbacks for a few open-air spots.
- The rain reads best in motion; individual raindrops are subtle in a still screenshot.
- The in-app flyover is a slow orbit; it is optional and can be exited with any movement key or V.
