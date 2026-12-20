// LANGIT — Archipelago Run: every tunable number of the game in one place.
// Units inside the simulation are SI: metres, metres per second, degrees.
// The HUD converts them for the pilot (feet, knots, feet per minute).
export const VIEW = { width: 1280, height: 800 };

export const PLANE = {
  // Speed window the throttle maps onto (m/s). Stall below minSpeed.
  minSpeed: 34,
  maxSpeed: 118,
  cruiseSpeed: 68,
  // How fast speed chases the throttle target (m/s per second).
  accel: 14,
  // Pitch the pilot can command, and how climb rate follows it.
  maxPitchUp: 16,
  maxPitchDown: -12,
  // Vertical speed is speed * sin(pitch) * climbFactor: 0.7 keeps a degree
  // of pitch worth about 120 fpm, so the plane answers smoothly instead
  // of porpoising between full climb and full dive.
  climbFactor: 0.7,
  // Bank the pilot can command, and how fast it turns the nose.
  maxBank: 55,
  turnFactor: 0.16,
  // Fuel burn per second: base + throttle share. A full tank lasts a sortie.
  fuelBurnBase: 0.08,
  fuelBurnThrottle: 0.22,
  // Damage per second while scraping terrain below the safe margin.
  scrapeDamage: 20,
  scrapeMarginM: 22,
  // Landing window: gentle enough to count, slow enough to stop.
  landMaxSpeed: 58,
  landMaxSinkFpm: 620,
  landMaxOffsetM: 42,
  // What a ring is worth, and the bonus for threading its centre.
  ringScore: 100,
  ringCentreBonus: 60,
  landScore: 400,
};

export const SKY = {
  // Golden hour over the archipelago.
  top: '#241a4e',
  mid: '#7a3f7d',
  low: '#ff8a3d',
  horizon: '#ffc46b',
  sunX: 1010,
  sunY: 150,
  sunR: 46,
  // Storm courier: the same sky, pulled dark and cold.
  stormTop: '#0d1526',
  stormMid: '#26344d',
  stormLow: '#4a5a74',
  stormHorizon: '#8a97ad',
};

// One route per mission: the land the pilot flies over, the rings to thread,
// and the strips to land on. s is metres along the route from takeoff.
export const MISSIONS = [
  {
    id: 'rings',
    num: 1,
    name: 'Cincin Karang',
    tag: 'Ring Run',
    brief: 'Thread all 8 glowing rings along the volcano valley before the tank runs dry.',
    fuel: 100,
    storm: false,
    rings: [
      { s: 2600, x: -120, alt: 420, r: 85 },
      { s: 5200, x: 140, alt: 520, r: 85 },
      { s: 7800, x: -60, alt: 640, r: 80 },
      { s: 10400, x: 180, alt: 560, r: 80 },
      { s: 13000, x: -180, alt: 700, r: 75 },
      { s: 15600, x: 60, alt: 620, r: 75 },
      { s: 18200, x: -140, alt: 550, r: 70 },
      { s: 20800, x: 0, alt: 300, r: 70 },
    ],
    runways: [{ s: 22800, name: 'Karang', kind: 'volcano' }],
    features: [
      { s: 3000, half: 1400, h: 120, kind: 'island', w: 1500 },
      { s: 7500, half: 1800, h: 260, kind: 'island', w: 2100 },
      { s: 12000, half: 2200, h: 480, kind: 'volcano', w: 2600 },
      { s: 16500, half: 1600, h: 180, kind: 'terraces', w: 1900 },
      { s: 20500, half: 1500, h: 90, kind: 'atoll', w: 1700 },
      { s: 22800, half: 1200, h: 60, kind: 'island', w: 1600 },
    ],
  },
  {
    id: 'hop',
    num: 2,
    name: 'Lompat Pulau',
    tag: 'Island Hop',
    brief: 'Land gently on three island strips: Karang, Pasir, and Sawah. Mind the sink rate.',
    fuel: 100,
    storm: false,
    rings: [
      { s: 2400, x: 0, alt: 380, r: 90 },
      { s: 7000, x: -100, alt: 420, r: 90 },
      { s: 11600, x: 120, alt: 240, r: 90 },
    ],
    runways: [
      { s: 4600, name: 'Karang', kind: 'volcano' },
      { s: 9400, name: 'Pasir', kind: 'atoll' },
      { s: 14200, name: 'Sawah', kind: 'terraces' },
    ],
    features: [
      { s: 2200, half: 1200, h: 140, kind: 'island', w: 1400 },
      { s: 4600, half: 1300, h: 220, kind: 'volcano', w: 1700 },
      { s: 7000, half: 1400, h: 80, kind: 'atoll', w: 1600 },
      { s: 9400, half: 1100, h: 40, kind: 'atoll', w: 1500 },
      { s: 11800, half: 1500, h: 200, kind: 'terraces', w: 1800 },
      { s: 14200, half: 1200, h: 150, kind: 'terraces', w: 1600 },
    ],
  },
  {
    id: 'storm',
    num: 3,
    name: 'Kurir Badai',
    tag: 'Storm Courier',
    brief: 'Medicine for the atoll clinic. Six rings through the storm on a tight tank, then land at Pasir.',
    fuel: 70,
    storm: true,
    rings: [
      { s: 2400, x: -100, alt: 460, r: 85 },
      { s: 4800, x: 120, alt: 540, r: 80 },
      { s: 7200, x: -160, alt: 620, r: 80 },
      { s: 9600, x: 80, alt: 860, r: 75 },
      { s: 12000, x: -60, alt: 580, r: 75 },
      { s: 14400, x: 0, alt: 350, r: 70 },
    ],
    runways: [{ s: 16800, name: 'Pasir', kind: 'atoll' }],
    features: [
      { s: 2600, half: 1300, h: 160, kind: 'island', w: 1500 },
      { s: 6200, half: 1700, h: 320, kind: 'island', w: 2000 },
      { s: 10000, half: 2000, h: 620, kind: 'volcano', w: 2400 },
      { s: 13600, half: 1400, h: 120, kind: 'terraces', w: 1700 },
      { s: 16800, half: 1200, h: 40, kind: 'atoll', w: 1600 },
    ],
  },
];

// The three strips the game can land on, by kind: what the ground looks like.
export const STRIP_STYLE = {
  volcano: { ground: '#5d4a35', grass: '#4a6741', sand: '#c9a86a' },
  atoll: { ground: '#cbb37e', grass: '#7fae62', sand: '#e8d5a0' },
  terraces: { ground: '#6b7a45', grass: '#5d8a48', sand: '#b89a5e' },
};
