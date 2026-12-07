// ── Campus Alive · shared configuration, palette, day schedule, nav graph ──

export const PALETTE = {
  brick:      0xb3573c,
  brickDark:  0x8f4130,
  brickLight: 0xc96f4a,
  indigo:     0x31406e,
  indigoDark: 0x232e52,
  honey:      0xd9a45b,
  timber:     0xa97c50,
  timberDark: 0x7c5a3a,
  cream:      0xf0e6d2,
  slate:      0x4a5568,
  grassGreen: 0x69a244,
  grassDark:  0x4f7d33,
  asphalt:    0x3c4048,
  line:       0xe8e2d0,
  water:      0x5f8fb4,
  court:      0x9c6b45,
  courtBlue:  0x39598a,
  pitch:      0x5f9440,
  skin:       [0xf2cfae, 0xe0ac86, 0xc98d63, 0xa56b45, 0x8a5535, 0xf6d9bd],
  hair:       [0x2c2426, 0x4a3524, 0x6b4a2f, 0x1d1a20, 0x8a6b3f, 0x5a5f6b],
  shirt:      [0xc65b4e, 0x39598a, 0xd9a45b, 0x5e7d5a, 0x7a5aa0, 0x4a8f8c,
               0xd07850, 0x8fa3c8, 0xb8b2a2, 0x94553f, 0x54677e, 0xc9b458],
  trouser:    [0x3a3f4d, 0x5a4632, 0x2e3440, 0x6b6257, 0x40506b],
};

// ── The school day: 480 game-minutes (08:00→16:00) in 480 real seconds ──
export const DAY = { start: 480, end: 960, seconds: 480 };
export const minuteToSec = m => (m - DAY.start);            // 1 game-min = 1 real-sec
export const secToMinute = s => DAY.start + s;

export const PHASES = [
  { id:'arrival',   name:'Morning arrival', from:480, to:520 },
  { id:'lecture',   name:'Lectures',        from:520, to:610 },
  { id:'break',     name:'Break',           from:610, to:700 },
  { id:'lunch',     name:'Lunch',           from:700, to:760 },
  { id:'sports',    name:'Sports & clubs',  from:760, to:880 },
  { id:'dismissal', name:'Dismissal',       from:880, to:960 },
];
export function phaseAt(m){
  for (const p of PHASES) if (m >= p.from && m < p.to) return p;
  return PHASES[PHASES.length-1];
}
// brief rain shower over lunch
export const RAIN = { from: 712, to: 744, ramp: 6 };
export function rainAt(m){
  if (m < RAIN.from || m > RAIN.to) return 0;
  const inRamp = Math.min(1, (m - RAIN.from) / RAIN.ramp);
  const outRamp = Math.min(1, (RAIN.to - m) / RAIN.ramp);
  return Math.min(inRamp, outRamp);
}
export function goldenAt(m){ // 0..1 golden-hour strength in the evening
  return m < 870 ? 0 : Math.min(1, (m - 870) / 60);
}

// ── World layout (x east, z south; gate at z=70, campus to the north) ──
export const LAYOUT = {
  wall: { x: 80, zN: -85, zS: 70 },          // perimeter
  gate: { x: 0, z: 70, halfW: 6 },
  road: { x: 0, z0: 70, z1: 118, halfW: 4 }, // lanes ±2.2
  crossing: { z0: 71, z1: 77 },
  courtyard: { x: 0, z: 15, r: 17 },
  lecture:  { x1:-46, z1:-34, x2:-14, z2:-6, h: 8.5 },   // + clock tower + bridge
  tower:    { x: 4,  z: -24, w: 7, h: 23 },
  library:  { x1: 22, z1:-38, x2: 50, z2:-14, h: 7.5 },
  cafe:     { x1: 18, z1: 24, x2: 44, z2: 44, h: 6 },
  hoops:  [ {x:-54.2, z:25, dir: 1}, {x:-37.8, z:25, dir:-1} ], // dir faces +x/-x
  court:  { x1:-56, z1:18, x2:-36, z2:32 },
  pitch:  { x1:-22, z1:-82, x2:22, z2:-42 },
  parking:{ x1: 36, z1: 24, x2: 62, z2: 44 },
  busBay: { x: 14, z: 57 },
  busStopOutside: { x: -9, z: 78 },
  spawn:  { x: 0, z: 92 },                   // player start, outside the gate
};

// covered / sheltered spots students run to in the rain
export const SHELTERS = [
  { x: 0,   z: 28.5 },  // courtyard colonnade
  { x: -12, z: -19 },   // bridge mouth
  { x: -28, z: -4.5 },  // lecture portico
  { x: 36,  z: -12.5 }, // library portico
  { x: 7,   z: 41.5 },  // café terrace canopy
];

// ── Navigation graph used by NPCs ──
export const NAV = {
  nodes: [
    [0,88],[0,70],[0,52],[0,30],[0,15],            // 0..4  road → courtyard
    [-22,18],[-38,25],                             // 5,6   west / basketball
    [-30,-4],[-30,-11],                            // 7,8   lecture door + inside
    [-12,-22],[0,-22],                             // 9,10  bridge
    [36,-10],[36,-19],                             // 11,12 library
    [16,34],[25,34],[7,42],                        // 13,14,15 café + terrace
    [13,57],[47,33],                               // 16,17 bus bay, parking
    [12,-2],[14,-36],[20,8],                       // 18,19,20 north / east paths
    [-30,-44],[-30,-84],[26,-84],[26,-44],         // 21..24 pitch loop
    [-62,0],[-62,-44],                             // 25,26 west corridor
  ],
  edges: [
    [0,1],[1,2],[2,3],[3,4],
    [4,5],[5,6],[4,7],[7,8],[4,9],[9,10],[4,18],[18,19],[19,24],
    [24,23],[23,22],[22,21],[21,24],
    [5,25],[25,26],[26,21],
    [4,20],[20,11],[11,12],[20,13],[13,14],[13,15],[3,15],
    [1,16],[2,16],[16,20],[20,17],
  ],
};

export const SCHOOL_NAME = 'HILLBROOK ACADEMY';