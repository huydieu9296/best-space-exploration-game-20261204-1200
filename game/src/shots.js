// shots.js — ?shot= presets for the screenshots. Each one drives the REAL
// game into a rich state through the same code paths a player uses
// (markCharted, lightBeacon, addLogEntry), so a screenshot is never staged.
//   shot=title  — the title screen
//   shot=play   — mid-game: 3 beacons lit, 5 worlds charted, a scan running
//   shot=scan   — a close scan moment on Ashenmoor
//   shot=chart  — the full star chart open
//   shot=beacon — the moment a beacon is relit

import { CONFIG } from './config.js';
import { markCharted, lightBeacon } from './world.js';

function fillLog(state, lines) {
  for (const [text, kind] of lines) state.addLog(text, kind);
}

function setMidGame(state, world) {
  state.mode = 'play';
  state.sol = 4;
  state.solTime = 32;
  state.fuel = 62;
  state.hull = 88;
  state.lumen = 11;
  // Chart five worlds and light three beacons through the real code paths.
  // Each find is stamped at a different ship-time, so the log reads like a
  // real flight instead of one frozen minute.
  const finds = [
    [6, 'embermaw', 'first-light'],
    [12, 'ashenmoor', 'widows-candle'],
    [18, 'virelle', 'pale-choir'],
    [24, 'threnody', null],
    [30, 'morrow', null],
  ];
  for (const [t, wid, bid] of finds) {
    state.solTime = t;
    markCharted(world, wid, (text, kind) => state.addLog(text, kind));
    if (bid) lightBeacon(world, bid, (text, kind) => state.addLog(text, kind));
  }
  state.solTime = 32;
}

export function applyShot(state, world, shot) {
  if (!shot) return false;
  if (shot === 'title') {
    state.mode = 'title';
    return true;
  }
  if (shot === 'play') {
    setMidGame(state, world);
    fillLog(state, [
      ['Fuel scooped at EMBERMAW — plasma tanks +18.', 'info'],
      ['Solar flare warning: scans run half speed on Sol 6.', 'danger'],
    ]);
    // The Firefly, thrusting toward Virelle with a scan running on it.
    const virelle = world.worlds.find((w) => w.id === 'virelle');
    state.ship.x = virelle.x - 420;
    state.ship.y = virelle.y + 180;
    state.ship.vx = 190;
    state.ship.vy = -70;
    state.ship.angle = Math.atan2(-70, 190);
    state.ship.thrusting = true;
    state.scan = { targetId: 'virelle', kind: 'world', progress: CONFIG.scanSeconds * 0.55 };
    state.banner = { text: 'WORLD CHARTED — MORROW', sub: 'Jungle world. Sites: Canopy Roofs, Spore Falls, Root Temples.', kind: 'chart', from: state.time, until: state.time + 999 };
    return true;
  }
  if (shot === 'scan') {
    setMidGame(state, world);
    const ash = world.worlds.find((w) => w.id === 'ashenmoor');
    state.ship.x = ash.x - 300;
    state.ship.y = ash.y + 120;
    state.ship.vx = 60;
    state.ship.vy = -20;
    state.ship.angle = Math.atan2(-20, 60);
    state.ship.thrusting = true;
    state.scan = { targetId: 'ashenmoor', kind: 'world', progress: CONFIG.scanSeconds * 0.8 };
    state.banner = { text: 'SCANNING ASHENMOOR…', sub: 'Volcanic world — hold position until the ring closes.', kind: 'chart', from: state.time, until: state.time + 999 };
    return true;
  }
  if (shot === 'chart') {
    setMidGame(state, world);
    state.mode = 'chart';
    return true;
  }
  if (shot === 'beacon') {
    setMidGame(state, world);
    // A fourth beacon, relit a breath ago, through the real code path.
    lightBeacon(world, 'hollow-verse', (t, k) => state.addLog(t, k));
    state.lumen = 8;
    const b = world.beacons.find((o) => o.id === 'hollow-verse');
    state.ship.x = b.x - 260;
    state.ship.y = b.y + 140;
    state.ship.vx = 40;
    state.ship.vy = -15;
    state.ship.angle = Math.atan2(-15, 40);
    state.ship.thrusting = true;
    state.banner = { text: 'BEACON RELIT — HOLLOW VERSE', sub: '4 of 7 beacons burn. Its light reaches KESTREL DEEP.', kind: 'beacon', from: state.time, until: state.time + 999 };
    state.particles.push({ kind: 'burst', x: b.x, y: b.y, vx: 0, vy: 0, life: 1.2, maxLife: 1.2, size: 26 });
    return true;
  }
  return false;
}
