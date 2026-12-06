// config.js — every tuning number for LANTERNFALL, in one place.
// Nothing here is a secret and nothing loads over the network.
export const CONFIG = {
  canvasWidth: 1280,
  canvasHeight: 800,
  worldWidth: 3600,
  worldHeight: 2400,
  defaultSeed: 20261204,
  solSeconds: 60, // one sol lasts 60 real seconds
  totalSols: 12, // the Long Dark swallows the Reach after Sol 12
  fuelMax: 100,
  hullMax: 100,
  lumenStart: 6, // enough to relight two beacons before you must salvage more
  thrustAccel: 320, // world units per second squared
  drag: 0.10, // gentle space drag, so the ship keeps drifting
  maxSpeed: 430,
  thrustFuelPerSecond: 1.6,
  autoFuelPerSecond: 1.0,
  scanRange: 330, // must be this close to a world to scan it
  scanSeconds: 2.5, // a scan takes this long, and answers when it lands
  beaconRange: 220,
  relightCostLumen: 3,
  dockRange: 180,
  asteroidDamage: 4,
  asteroidBounce: 0.55,
  scoopRange: 210, // inside Embermaw's atmosphere ring, plasma refuels you
  scoopFuelPerSecond: 6,
  scoopHullPerSecond: 1.5, // scooping is hot work
  darkStartRadius: 2600, // the Long Dark closes in from the map edge
  darkShrinkPerSol: 140,
  darkDrainPerSecond: 1, // hull lost while flying beyond the lit edge
  flareSols: [3, 6, 9], // solar flares slow every scan to half speed
  flareSeconds: 15,
  cometLumen: 3,
  chartLumen: 2, // salvage found the first time a world is charted
  hollowSaintLumen: 6, // salvage from the derelict, once per visit
  repairCostLumen: 4, // Freeport repairs a docked hull to full
  adriftStationRange: 600, // fuel 0 and further than this from a station: lost
  winBeaconScore: 1000,
  winChartScore: 150,
  winLumenScore: 25,
  winHullScore: 5,
  winFuelScore: 5,
  winSolScore: 150,
  palette: {
    bg: '#05070f',
    panel: 'rgba(8, 14, 26, 0.88)',
    panelBorder: '#2b3d5c',
    amber: '#ffb347',
    gold: '#ffd27a',
    cyan: '#6fd3e7',
    teal: '#37b6a9',
    red: '#ff5d5d',
    green: '#7ee081',
    text: '#e8eef7',
    dim: '#9fb0c8',
    faint: '#6b7d99',
    fuel: '#ffb347',
    hull: '#7ee081',
    lumen: '#c9a7ff',
  },
};
