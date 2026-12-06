// main.js — LANTERNFALL: the game loop, the rules and the state machine.
// Wires config, world, ship, audio, log, render, input and shots together.
// Nothing here loads over the network; the game is plain static files.

import { CONFIG } from './config.js';
import { mulberry32, hashSeed } from './random.js';
import { buildWorld, markCharted, lightBeacon, litCount, chartedCount, distance, nearestWorld, nearestStation, nearestBeacon, darkRadius } from './world.js';
import { createShip, updateShip } from './ship.js';
import { createAudio } from './audio.js';
import { createLog, addLogEntry, clockText } from './discoveryLog.js';
import { drawFrame } from './render.js';
import { createInput } from './input.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function readParams() {
  const q = new URLSearchParams(window.location.search);
  const seedText = q.get('seed');
  const seed = seedText ? (hashSeed(seedText) >>> 0) : CONFIG.defaultSeed;
  return { seed, shot: q.get('shot') };
}

function createState(seed) {
  const world = buildWorld(seed);
  const state = {
    mode: 'title', // title | play | chart | pause | help | win | lose
    seed,
    world,
    ship: createShip(),
    log: createLog(),
    time: 0, // total seconds since launch
    sol: 1,
    solTime: 0, // seconds into the current sol
    solSeconds: CONFIG.solSeconds,
    fuel: CONFIG.fuelMax,
    hull: CONFIG.hullMax,
    lumen: CONFIG.lumenStart,
    scan: null, // {targetId, kind, progress}
    flare: { active: false, until: 0, warned: false },
    banner: null,
    particles: [],
    shake: 0,
    docked: null,
    near: null, // {kind: 'world'|'station'|'beacon', ref} nearest thing worth showing
    result: null,
    loseReason: '',
    muted: false,
    audio: createAudio(),
    addLog(text, kind) { addLogEntry(this, text, kind); },
    showBanner(text, sub, kind, seconds = 4) {
      this.banner = { text, sub, kind, from: this.time, until: this.time + seconds };
    },
  };
  return state;
}

const { seed, shot } = readParams();
const state = createState(seed);
const input = createInput(canvas);

// A screenshot preset drives the real game into its state, then holds it:
// the clock keeps ticking but no input can spoil the frame.
const shotHeld = applyShot(state, state.world, shot);
if (shot === 'play' || shot === 'scan' || shot === 'beacon') {
  // Keep the scan ring and banner frozen on the frame the shot set.
  state.shotFreeze = true;
}
if (shotHeld && shot !== 'title') {
  state.addLog('ISV Firefly on station. The Reach is dark; the lamps are waiting.', 'info');
}

function startGame() {
  const fresh = createState(state.seed);
  // Keep the same objects the loop closes over.
  Object.assign(state, fresh);
  state.log = createLog();
  state.mode = 'play';
  state.addLog('Launch from Freeport Kestrel. Seven beacons dark. Twelve sols of light left.', 'info');
  state.showBanner('RELIGHT THE REACH', 'Seven beacons. Twelve sols. One last lamplighter.', 'beacon', 5);
  state.audio.unlock();
}

function scoreLines(won) {
  const lit = litCount(state.world);
  const charted = chartedCount(state.world);
  const solsLeft = won ? CONFIG.totalSols - state.sol : 0;
  const lines = [
    { label: `Beacons relit (${lit}/7)`, value: lit * CONFIG.winBeaconScore },
    { label: `Worlds charted (${charted}/9)`, value: charted * CONFIG.winChartScore },
    { label: `LUMEN salvaged (${state.lumen})`, value: state.lumen * CONFIG.winLumenScore },
    { label: `Hull remaining (${Math.floor(state.hull)})`, value: Math.floor(state.hull) * CONFIG.winHullScore },
    { label: `Fuel remaining (${Math.floor(state.fuel)})`, value: Math.floor(state.fuel) * CONFIG.winFuelScore },
    { label: `Sols to spare (${solsLeft})`, value: solsLeft * CONFIG.winSolScore },
  ];
  const total = lines.reduce((s, l) => s + l.value, 0);
  return { lines, total };
}

function endGame(won, reason) {
  if (state.mode === 'win' || state.mode === 'lose') return;
  state.result = scoreLines(won);
  state.mode = won ? 'win' : 'lose';
  state.loseReason = reason || '';
  state.scan = null;
  state.audio.setHum(false);
  if (won) state.audio.win(); else state.audio.lose();
  state.addLog(won ? 'ALL SEVEN BEACONS BURN. The Reach is lit again.' : `LOST — ${reason}`, won ? 'beacon' : 'danger');
}

// --- actions the player takes ---

function tryScan() {
  if (state.scan || state.mode !== 'play' || state.ship.docked) return;
  const near = nearestWorld(state.world, state.ship.x, state.ship.y);
  if (near.gap < CONFIG.scanRange) {
    state.scan = { targetId: near.world.id, kind: 'world', progress: 0 };
    state.audio.scanStart();
    state.addLog(`Scanning ${near.world.name}…`, 'info');
    return;
  }
  const comet = state.world.comet;
  if (!comet.charted && distance(state.ship, comet) < CONFIG.scanRange) {
    state.scan = { targetId: 'comet', kind: 'comet', progress: 0 };
    state.audio.scanStart();
    state.addLog('Scanning the comet…', 'info');
  }
}

function finishScan() {
  const scan = state.scan;
  if (!scan) return;
  if (scan.kind === 'world') {
    const w = state.world.worlds.find((o) => o.id === scan.targetId);
    if (w && markCharted(state.world, w.id, (t, k) => state.addLog(t, k))) {
      state.lumen += CONFIG.chartLumen;
      state.audio.scanDone();
      state.showBanner(`WORLD CHARTED — ${w.name}`, `${w.kind}. Sites: ${w.sites.join(', ')}. Salvaged +${CONFIG.chartLumen} LUMEN.`, 'chart', 5);
    }
  } else if (scan.kind === 'comet') {
    state.world.comet.charted = true;
    state.lumen += CONFIG.cometLumen;
    state.audio.scanDone();
    state.addLog(`COMET CHARTED — a wanderer of old ice. Salvaged +${CONFIG.cometLumen} LUMEN.`, 'chart');
    state.showBanner('COMET CHARTED', `Old ice, older stories. Salvaged +${CONFIG.cometLumen} LUMEN.`, 'chart', 5);
  }
  state.scan = null;
}

function tryDock() {
  if (state.mode !== 'play') return;
  if (state.ship.docked) {
    undock();
    return;
  }
  const near = nearestStation(state.world, state.ship.x, state.ship.y);
  if (near.gap >= CONFIG.dockRange) return;
  const st = near.station;
  state.ship.docked = st.id;
  state.docked = st.id;
  state.ship.waypoint = null;
  state.scan = null;
  state.audio.dock();
  if (st.id === 'freeport') {
    state.fuel = CONFIG.fuelMax;
    if (state.lumen >= CONFIG.repairCostLumen && state.hull < CONFIG.hullMax) {
      state.lumen -= CONFIG.repairCostLumen;
      state.hull = CONFIG.hullMax;
      state.addLog(`Docked at FREEPORT KESTREL. Tanks full, hull patched (-${CONFIG.repairCostLumen} LUMEN).`, 'info');
    } else {
      state.addLog('Docked at FREEPORT KESTREL. Tanks full.', 'info');
    }
  } else {
    if (st.salvagedVisit !== state.sol) {
      st.salvagedVisit = state.sol;
      state.lumen += CONFIG.hollowSaintLumen;
      state.addLog(`Salvaged the HOLLOW SAINT. +${CONFIG.hollowSaintLumen} LUMEN from the dead shrine-ship.`, 'info');
    } else {
      state.addLog('The Hollow Saint gives up nothing more this sol.', 'info');
    }
  }
}

function undock() {
  state.ship.docked = null;
  state.docked = null;
  state.audio.blip();
}

function tryRelight() {
  if (state.mode !== 'play' || state.ship.docked) return;
  const near = nearestBeacon(state.world, state.ship.x, state.ship.y);
  if (!near.beacon || near.beacon.lit || near.gap > CONFIG.beaconRange) return;
  if (state.lumen < CONFIG.relightCostLumen) {
    state.addLog(`Not enough LUMEN to relight ${near.beacon.name} — need ${CONFIG.relightCostLumen}, hold ${state.lumen}.`, 'danger');
    state.audio.alarm();
    return;
  }
  state.lumen -= CONFIG.relightCostLumen;
  lightBeacon(state.world, near.beacon.id, (t, k) => state.addLog(t, k));
  state.audio.beacon();
  const lit = litCount(state.world);
  state.showBanner(`BEACON RELIT — ${near.beacon.name}`, `${lit} of 7 beacons burn. Its light reaches ${near.beacon.near}.`, 'beacon', 5);
  burst(state, near.beacon.x, near.beacon.y);
  if (lit >= 7) endGame(true);
}

function burst(state, x, y) {
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    state.particles.push({
      kind: 'burst', x, y,
      vx: Math.cos(a) * (60 + Math.random() * 120),
      vy: Math.sin(a) * (60 + Math.random() * 120),
      life: 0.9, maxLife: 0.9, size: 4,
    });
  }
}

// --- per-frame update ---

function update(dt) {
  state.time += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);

  // Particles always age, even on the title screen.
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  if (state.mode !== 'play') return;

  // What is nearest, for the world card and the prompts. Computed before the
  // ?shot= freeze so a held screenshot frame still shows its world card.
  const nw0 = nearestWorld(state.world, state.ship.x, state.ship.y);
  const ns0 = nearestStation(state.world, state.ship.x, state.ship.y);
  const nb0 = nearestBeacon(state.world, state.ship.x, state.ship.y);
  if (nw0.gap < 420) state.near = { kind: 'world', ref: nw0.world };
  else if (ns0.gap < 320) state.near = { kind: 'station', ref: ns0.station };
  else if (nb0.gap < 320) state.near = { kind: 'beacon', ref: nb0.beacon };
  else state.near = null;

  if (state.shotFreeze) return; // a ?shot= frame holds its moment

  // The sol clock.
  state.solTime += dt;
  if (state.solTime >= CONFIG.solSeconds) {
    state.solTime -= CONFIG.solSeconds;
    state.sol += 1;
    state.flare.warned = false;
    state.addLog(`Sol ${state.sol} begins. The Dark closes in another ${CONFIG.darkShrinkPerSol} units.`, 'info');
    if (state.sol > CONFIG.totalSols) {
      endGame(false, 'Sol 12 ended with beacons still dark. The Long Dark swallows the Reach.');
      return;
    }
  }

  // Solar flares, on their sols, slow every scan to half speed.
  const flareNow = CONFIG.flareSols.includes(state.sol) && state.solTime > 20 && state.solTime < 20 + CONFIG.flareSeconds;
  if (flareNow && !state.flare.active) {
    state.flare.active = true;
    state.addLog('SOLAR FLARE — scans run at half speed until it passes.', 'danger');
    state.audio.alarm();
  } else if (!flareNow && state.flare.active) {
    state.flare.active = false;
    state.addLog('The flare passes. Scanners clear.', 'info');
  }

  // The Long Dark gnaws at hulls flown beyond its lit edge.
  const cx = CONFIG.worldWidth / 2;
  const cy = CONFIG.worldHeight / 2;
  const distCenter = Math.hypot(state.ship.x - cx, state.ship.y - cy);
  if (distCenter > darkRadius(state.sol) && !state.ship.docked) {
    state.hull = Math.max(0, state.hull - CONFIG.darkDrainPerSecond * dt);
    if (Math.random() < dt * 0.5) state.addLog('The Dark gnaws at the hull — fly back inside the lit ring.', 'danger');
  }

  // Comet drift.
  const comet = state.world.comet;
  comet.x += comet.vx * dt;
  comet.y += comet.vy * dt;
  if (comet.x > CONFIG.worldWidth - 60 || comet.x < 60) comet.vx *= -1;
  if (comet.y > CONFIG.worldHeight - 60 || comet.y < 60) comet.vy *= -1;

  // Asteroid drift.
  for (const a of state.world.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.spin * dt;
    if (a.x < 20 || a.x > CONFIG.worldWidth - 20) a.vx *= -1;
    if (a.y < 20 || a.y > CONFIG.worldHeight - 20) a.vy *= -1;
  }

  updateShip(state.ship, input, state, state.world, dt);
  state.audio.setHum(state.ship.thrusting && !state.muted);

  // A scan in progress: it needs the ship to stay in range.
  if (state.scan) {
    let inRange = false;
    if (state.scan.kind === 'world') {
      const w = state.world.worlds.find((o) => o.id === state.scan.targetId);
      inRange = w && distance(state.ship, w) - w.r < CONFIG.scanRange;
    } else {
      inRange = distance(state.ship, state.world.comet) < CONFIG.scanRange;
    }
    if (!inRange) {
      state.addLog('Scan broken — drifted out of range.', 'danger');
      state.scan = null;
    } else {
      const rate = state.flare.active ? 0.5 : 1;
      state.scan.progress += dt * rate;
      if (state.scan.progress >= CONFIG.scanSeconds) finishScan();
    }
  }

  // Losing the ship.
  if (state.hull <= 0) {
    endGame(false, 'The Firefly broke apart — hull at zero.');
    return;
  }
  if (state.fuel <= 0) {
    const ns2 = nearestStation(state.world, state.ship.x, state.ship.y);
    const speed = Math.hypot(state.ship.vx, state.ship.vy);
    if (ns2.gap > CONFIG.adriftStationRange && speed < 25) {
      endGame(false, 'Out of fuel, adrift in the dark, too far from any dock.');
      return;
    }
  }

  // Mouse click sets an autopilot waypoint (screen pixels -> world units).
  const click = input.takeClick();
  if (click && !state.ship.docked) {
    const scale = canvas.getBoundingClientRect().width / CONFIG.canvasWidth;
    const camX = Math.max(-120, Math.min(CONFIG.worldWidth - CONFIG.canvasWidth + 120, state.ship.x - CONFIG.canvasWidth / 2));
    const camY = Math.max(-120, Math.min(CONFIG.worldHeight - CONFIG.canvasHeight + 120, state.ship.y - CONFIG.canvasHeight / 2));
    state.ship.waypoint = { x: camX + click.x / scale, y: camY + click.y / scale };
    state.audio.blip();
  }
}

function handleKeys() {
  if (input.pressed('Enter')) {
    if (state.mode === 'title' || state.mode === 'win' || state.mode === 'lose') startGame();
    return;
  }
  if (input.pressed('KeyM')) {
    if (state.mode === 'play') state.mode = 'chart';
    else if (state.mode === 'chart') state.mode = 'play';
    state.audio.blip();
    return;
  }
  if (input.pressed('Escape')) {
    if (state.mode === 'chart') state.mode = 'play';
    else if (state.mode === 'help') state.mode = 'play';
    return;
  }
  if (input.pressed('KeyP')) {
    if (state.mode === 'play') state.mode = 'pause';
    else if (state.mode === 'pause') state.mode = 'play';
    return;
  }
  if (input.pressed('KeyH')) {
    if (state.mode === 'play') state.mode = 'help';
    else if (state.mode === 'help') state.mode = 'play';
    return;
  }
  if (input.pressed('KeyQ')) {
    state.muted = state.audio.toggleMute();
    state.addLog(state.muted ? 'Sound off.' : 'Sound on.', 'info');
    return;
  }
  if (state.mode !== 'play') return;
  if (input.pressed('KeyE')) tryScan();
  if (input.pressed('KeyF')) tryDock();
  if (input.pressed('KeyR')) tryRelight();
}

// --- the loop ---

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleKeys();
  update(dt);
  drawFrame(ctx, state);
  input.endFrame();
  requestAnimationFrame(frame);
}

// A read-only handle for automated play-tests (headless Chrome): the state
// object itself, so a test can assert fuel, scans and beacons really change.
window.__lanternfall = { state, startGame };

// Keep the seeded RNG honest: world gen uses mulberry32 only, never Math.random
// for anything the map depends on. (Particles and flicker use Math.random;
// they are cosmetic and never touch the rules.)
void mulberry32;
requestAnimationFrame(frame);
