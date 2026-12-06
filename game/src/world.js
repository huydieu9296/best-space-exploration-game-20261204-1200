// world.js — the Cinder Reach itself: its nine worlds, two stations, seven
// beacons, asteroid fields and the drifting comet. Positions are fixed by the
// fiction; only the asteroids, stars and comet drift are rolled from the seed.

import { CONFIG } from './config.js';
import { mulberry32, range } from './random.js';

// Every world worth reaching: name, kind, position, size, colour, what a
// scan finds there, and the story a lamplighter reads on arrival.
export const WORLD_DEFS = [
  { id: 'embermaw', name: 'EMBERMAW', kind: 'Gas giant', x: 600, y: 500, r: 130, color: '#e07840', glow: '#ff9a5c', sites: ['Storm Eye', 'Plasma Shelf', 'Cloud Docks'], blurb: 'A bruised giant. Its upper air is plasma — scoop fuel here, but mind the heat.' },
  { id: 'ashenmoor', name: 'ASHENMOOR', kind: 'Volcanic', x: 1500, y: 420, r: 85, color: '#c94f38', glow: '#ff7a5c', sites: ['Cinder Flats', 'Obsidian Flow', 'Ashfall Ridge'], blurb: 'Lava rivers under a black sky. The old beacon crew mined glass here.' },
  { id: 'virelle', name: 'VIRELLE', kind: 'Ocean world', x: 2400, y: 600, r: 95, color: '#3f8fd2', glow: '#6fb7f0', sites: ['The Shallows', 'Tide Gardens', 'Drowned Spire'], blurb: 'One endless sea, and something singing under it. The charts call it kind.' },
  { id: 'kestrel', name: 'KESTREL DEEP', kind: 'Ice world', x: 3000, y: 1300, r: 80, color: '#bcd8e8', glow: '#dff2ff', sites: ['White Wastes', 'Frozen Choir', 'Blue Crevasse'], blurb: 'Ice a kilometre thick, and a frozen choir humming in the crevasses.' },
  { id: 'pyrrha', name: 'PYRRHA', kind: 'Desert world', x: 2900, y: 2000, r: 90, color: '#d9a55c', glow: '#f0c078', sites: ['Dune Sea', 'The Glass Crater', 'Salt Marches'], blurb: 'Dunes like a frozen ocean. A beacon fell here once and was never found.' },
  { id: 'morrow', name: 'MORROW', kind: 'Jungle world', x: 1900, y: 1900, r: 95, color: '#4fae62', glow: '#7ed68f', sites: ['Canopy Roofs', 'Spore Falls', 'Root Temples'], blurb: 'A jungle that grows over everything, including its own ruins.' },
  { id: 'threnody', name: 'THRENODY', kind: 'Barren world', x: 900, y: 1500, r: 70, color: '#8a8f9a', glow: '#b9bec9', sites: ['The Quiet Plain', 'Bone Field', 'Echo Crater'], blurb: 'Nothing lives here. That is exactly why the smugglers loved it.' },
  { id: 'ostara', name: 'OSTARA', kind: 'Barren world', x: 700, y: 2100, r: 75, color: '#9a7fd2', glow: '#c2a8f0', sites: ['Violet Dunes', 'The Old Road', 'Hollow Mesa'], blurb: 'Violet dust, violet sky. The last colony ship set down here and stayed.' },
  { id: 'sable', name: 'SABLE', kind: 'Ringed world', x: 3350, y: 900, r: 100, color: '#d8b25c', glow: '#f0d080', sites: ['Ring Shepherds', 'The Gap', 'Dust Harbour'], blurb: 'A gold world in a wedding band of ice. Its rings hide more than they show.' },
];

// The two places a skiff can dock.
export const STATION_DEFS = [
  { id: 'freeport', name: 'FREEPORT KESTREL', kind: 'Trade station', x: 1900, y: 1050, r: 60, color: '#6fd3e7', blurb: 'The last lit dock in the Reach. Refuel free; hull repairs cost 4 LUMEN.' },
  { id: 'hollow', name: 'HOLLOW SAINT', kind: 'Derelict station', x: 2600, y: 1500, r: 55, color: '#8a7fd2', blurb: 'A dead shrine-ship, cold for a decade. Salvage 6 LUMEN here, once per visit.' },
];

// The seven beacon-lighthouses. Relight all seven before Sol 12 ends.
export const BEACON_DEFS = [
  { id: 'first-light', name: "FIRST LIGHT", x: 760, y: 660, near: 'EMBERMAW' },
  { id: 'widows-candle', name: "WIDOW'S CANDLE", x: 1660, y: 560, near: 'ASHENMOOR' },
  { id: 'pale-choir', name: 'PALE CHOIR', x: 2560, y: 760, near: 'VIRELLE' },
  { id: 'hollow-verse', name: 'HOLLOW VERSE', x: 3150, y: 1460, near: 'KESTREL DEEP' },
  { id: 'ember-tithe', name: 'EMBER TITHE', x: 2740, y: 1840, near: 'PYRRHA' },
  { id: 'green-vigil', name: 'GREEN VIGIL', x: 2060, y: 1740, near: 'MORROW' },
  { id: 'last-lantern', name: 'LAST LANTERN', x: 1060, y: 1340, near: 'THRENODY' },
];

export function buildWorld(seed) {
  const rng = mulberry32(seed);
  const worlds = WORLD_DEFS.map((d) => ({ ...d, charted: false, scannedAt: null }));
  const stations = STATION_DEFS.map((d) => ({ ...d, salvagedVisit: -1 }));
  const beacons = BEACON_DEFS.map((d) => ({ ...d, lit: false, litAt: null }));

  // Two asteroid fields the lamplighter must thread or dodge.
  const asteroids = [];
  const fields = [{ x: 1200, y: 950, n: 26, spread: 260 }, { x: 2350, y: 1250, n: 22, spread: 230 }];
  for (const f of fields) {
    for (let i = 0; i < f.n; i++) {
      asteroids.push({
        x: f.x + range(rng, -f.spread, f.spread),
        y: f.y + range(rng, -f.spread, f.spread),
        r: range(rng, 8, 26),
        vx: range(rng, -6, 6),
        vy: range(rng, -6, 6),
        rot: range(rng, 0, Math.PI * 2),
        spin: range(rng, -0.4, 0.4),
      });
    }
  }

  // Three parallax star layers and a few soft nebula blobs.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 160; i++) {
      stars.push({ x: range(rng, 0, CONFIG.worldWidth), y: range(rng, 0, CONFIG.worldHeight), layer, size: range(rng, 0.6, 1.8 + layer * 0.7), tw: range(rng, 0, Math.PI * 2) });
    }
  }
  const nebulae = [];
  const nebColors = ['#1d2f55', '#3a1d4d', '#123a33', '#4d2a1d'];
  for (let i = 0; i < 7; i++) {
    nebulae.push({ x: range(rng, 200, CONFIG.worldWidth - 200), y: range(rng, 200, CONFIG.worldHeight - 200), r: range(rng, 260, 520), color: nebColors[i % nebColors.length] });
  }

  const comet = { x: 420, y: 2150, vx: 14, vy: -11, r: 14, charted: false };
  return { worlds, stations, beacons, asteroids, stars, nebulae, comet, seed };
}

// --- shared game actions: the same code runs them in play and in ?shot= ---

export function markCharted(world, worldId, logFn) {
  const w = world.worlds.find((o) => o.id === worldId);
  if (!w || w.charted) return false;
  w.charted = true;
  if (logFn) logFn(`WORLD CHARTED — ${w.name} (${w.kind}). Sites: ${w.sites.join(', ')}.`, 'chart');
  return true;
}

export function lightBeacon(world, beaconId, logFn) {
  const b = world.beacons.find((o) => o.id === beaconId);
  if (!b || b.lit) return false;
  b.lit = true;
  if (logFn) logFn(`BEACON RELIT — ${b.name}. Its light reaches ${b.near}.`, 'beacon');
  return true;
}

export function litCount(world) {
  return world.beacons.filter((b) => b.lit).length;
}

export function chartedCount(world) {
  return world.worlds.filter((w) => w.charted).length;
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function nearestWorld(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const w of world.worlds) {
    const d = distance(w, { x, y }) - w.r;
    if (d < bestD) { bestD = d; best = w; }
  }
  return { world: best, gap: bestD };
}

export function nearestStation(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const s of world.stations) {
    const d = distance(s, { x, y }) - s.r;
    if (d < bestD) { bestD = d; best = s; }
  }
  return { station: best, gap: bestD };
}

export function nearestBeacon(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of world.beacons) {
    const d = distance(b, { x, y });
    if (d < bestD) { bestD = d; best = b; }
  }
  return { beacon: best, gap: bestD };
}

// Radius of the lit Reach: the Long Dark eats it away, sol by sol.
export function darkRadius(sol) {
  return CONFIG.darkStartRadius - (sol - 1) * CONFIG.darkShrinkPerSol;
}
