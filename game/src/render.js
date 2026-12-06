// render.js — everything the player ever sees, drawn on one canvas:
// the Reach, the skiff, the HUD, the log, the chart, the title and the ends.
// One clear job: turn state into pixels. It never changes state.

import { CONFIG } from './config.js';
import { darkRadius, litCount, chartedCount } from './world.js';
import { mulberry32, hashSeed } from './random.js';

const P = CONFIG.palette;
const W = CONFIG.canvasWidth;
const H = CONFIG.canvasHeight;

// Suggested survey route, drawn faintly so the map reads as a journey.
const ROUTE = ['embermaw', 'ashenmoor', 'virelle', 'sable', 'kestrel', 'hollow', 'pyrrha', 'morrow', 'threnody', 'ostara', 'freeport'];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = P.panel;
  rr(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = P.panelBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, s, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function bar(ctx, x, y, w, h, frac, color, label, valueText) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, x, y, w, h, 3);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0) {
    rr(ctx, x, y, Math.max(6, w * Math.min(1, frac)), h, 3);
    ctx.fill();
  }
  text(ctx, label, x + 6, y + h - 4, 'bold 11px ui-monospace, Menlo, monospace', '#0a0f18');
  text(ctx, valueText, x + w - 6, y + h - 4, 'bold 11px ui-monospace, Menlo, monospace', P.text, 'right');
}

function cameraFor(state) {
  const s = state.ship;
  const zoom = 1;
  let cx = s.x - W / 2;
  let cy = s.y - H / 2;
  cx = Math.max(-120, Math.min(CONFIG.worldWidth - W + 120, cx));
  cy = Math.max(-120, Math.min(CONFIG.worldHeight - H + 120, cy));
  return { x: cx, y: cy, zoom };
}

export function drawFrame(ctx, state) {
  const world = state.world;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, W, H);

  if (state.mode === 'title') {
    drawTitleBackdrop(ctx, state);
    drawTitle(ctx, state);
    return;
  }

  const cam = cameraFor(state);
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
  ctx.save();
  ctx.translate(-cam.x + shakeX, -cam.y + shakeY);
  drawSpace(ctx, state, cam);
  drawRoutes(ctx, state);
  drawWorlds(ctx, state);
  drawStations(ctx, state);
  drawBeacons(ctx, state);
  drawComet(ctx, state);
  drawAsteroids(ctx, state);
  drawShip(ctx, state);
  drawParticles(ctx, state);
  ctx.restore();

  drawDarkEdge(ctx, state, cam);
  if (state.mode === 'chart') {
    drawHud(ctx, state);
    drawChart(ctx, state);
    return;
  }
  drawHud(ctx, state);
  drawObjective(ctx, state);
  drawMissionPanel(ctx, state);
  drawWorldCard(ctx, state);
  drawLogPanel(ctx, state);
  drawMinimap(ctx, state);
  drawScanOverlay(ctx, state, cam);
  drawBanner(ctx, state);
  drawHints(ctx, state);
  if (state.mode === 'pause') drawCenterOverlay(ctx, 'PAUSED', 'The Reach waits. Press P to keep flying.', state);
  if (state.mode === 'help') drawHelp(ctx, state);
  if (state.mode === 'win') drawEnd(ctx, state, true);
  if (state.mode === 'lose') drawEnd(ctx, state, false);
  if (state.docked) drawDockCard(ctx, state);
}

// --- space ---

function drawSpace(ctx, state, cam) {
  const world = state.world;
  for (const n of world.nebulae) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, n.color + '55');
    g.addColorStop(1, n.color + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of world.stars) {
    const par = 1 - s.layer * 0.18;
    const x = (s.x * par + cam.x * (1 - par)) % CONFIG.worldWidth;
    const y = (s.y * par + cam.y * (1 - par)) % CONFIG.worldHeight;
    const tw = 0.5 + 0.5 * Math.sin(state.time * 1.5 + s.tw);
    ctx.fillStyle = `rgba(232, 238, 247, ${0.35 + 0.55 * tw})`;
    ctx.fillRect(x, y, s.size, s.size);
  }
}

function drawRoutes(ctx, state) {
  ctx.save();
  ctx.strokeStyle = 'rgba(111, 211, 231, 0.22)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 8]);
  ctx.beginPath();
  let started = false;
  for (const id of ROUTE) {
    const w = state.world.worlds.find((o) => o.id === id) || state.world.stations.find((o) => o.id === id);
    if (!w) continue;
    if (!started) { ctx.moveTo(w.x, w.y); started = true; }
    else ctx.lineTo(w.x, w.y);
  }
  ctx.stroke();
  ctx.restore();
}

function worldSpeckles(w) {
  const rng = mulberry32(hashSeed(w.id));
  const pts = [];
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * w.r * 0.92;
    pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, s: 2 + rng() * 5, shade: rng() });
  }
  return pts;
}

function drawWorlds(ctx, state, labels = true) {
  for (const w of state.world.worlds) {
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(w.x, w.y, w.r * 0.7, w.x, w.y, w.r * 1.45);
    glow.addColorStop(0, w.glow + '44');
    glow.addColorStop(1, w.glow + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.r * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Body.
    const g = ctx.createRadialGradient(w.x - w.r * 0.35, w.y - w.r * 0.4, w.r * 0.1, w.x, w.y, w.r);
    g.addColorStop(0, w.glow);
    g.addColorStop(0.55, w.color);
    g.addColorStop(1, '#0a0d16');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
    ctx.fill();

    // Surface speckles, fixed per world so they never shimmer.
    for (const p of worldSpeckles(w)) {
      ctx.fillStyle = p.shade > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.20)';
      ctx.beginPath();
      ctx.arc(w.x + p.x, w.y + p.y, p.s, 0, Math.PI * 2);
      ctx.fill();
    }

    if (w.id === 'embermaw') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 190, 120, 0.5)';
      ctx.lineWidth = 5;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.ellipse(w.x, w.y + i * 34, w.r * 0.95, 12, 0, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (w.id === 'sable') {
      ctx.save();
      ctx.strokeStyle = 'rgba(240, 208, 128, 0.75)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, w.r * 1.7, w.r * 0.42, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240, 208, 128, 0.35)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, w.r * 1.85, w.r * 0.5, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Label: name always, kind + state under it.
    if (labels) {
      text(ctx, w.name, w.x, w.y - w.r - 26, 'bold 15px ui-monospace, Menlo, monospace', w.charted ? P.text : P.dim, 'center');
      text(ctx, w.charted ? w.kind : 'UNCHARTED — press E to scan', w.x, w.y - w.r - 8, '11px ui-monospace, Menlo, monospace', w.charted ? P.cyan : P.amber, 'center');
    }

  }
}

// The scan ring and its percentage, drawn after the panels so they are never
// hidden behind the world card or the mission panel.
function drawScanOverlay(ctx, state, cam) {
  if (!state.scan || state.scan.kind !== 'world') return;
  const w = state.world.worlds.find((o) => o.id === state.scan.targetId);
  if (!w) return;
  const sx = w.x - cam.x;
  const sy = w.y - cam.y;
  const frac = state.scan.progress / CONFIG.scanSeconds;
  ctx.save();
  ctx.strokeStyle = 'rgba(111, 211, 231, 0.25)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(sx, sy, w.r + 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = P.cyan;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(sx, sy, w.r + 18, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  // The percentage sits to the left of the ring, in open space, never over
  // the world card on the right.
  text(ctx, `SCANNING ${Math.floor(frac * 100)}%`, sx - w.r - 16, sy + 5, 'bold 14px ui-monospace, Menlo, monospace', P.cyan, 'right');
}

function drawStations(ctx, state, labels = true) {
  for (const s of state.world.stations) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2;
    ctx.fillStyle = 'rgba(10, 18, 32, 0.9)';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = Math.cos(a) * s.r * 0.55;
      const py = Math.sin(a) * s.r * 0.55;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Dock arms.
    ctx.beginPath();
    ctx.moveTo(-s.r, 0);
    ctx.lineTo(-s.r * 0.55, 0);
    ctx.moveTo(s.r * 0.55, 0);
    ctx.lineTo(s.r, 0);
    ctx.stroke();
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (labels) {
      text(ctx, s.name, s.x, s.y - s.r - 24, 'bold 14px ui-monospace, Menlo, monospace', P.text, 'center');
      text(ctx, s.kind, s.x, s.y - s.r - 7, '11px ui-monospace, Menlo, monospace', s.color, 'center');
    }
    const gap = Math.hypot(state.ship.x - s.x, state.ship.y - s.y) - s.r;
    if (labels && gap < CONFIG.dockRange && !state.ship.docked) {
      text(ctx, 'F — DOCK', s.x, s.y + s.r + 30, 'bold 13px ui-monospace, Menlo, monospace', P.amber, 'center');
    }
  }
}

function drawBeacons(ctx, state, labels = true) {
  for (const b of state.world.beacons) {
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 2.5);
    if (b.lit) {
      // A lit beacon throws a slow turning beam across the Reach.
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(state.time * 0.25 + hashSeed(b.id));
      const beam = ctx.createLinearGradient(0, 0, 260, 0);
      beam.addColorStop(0, 'rgba(255, 210, 122, 0.5)');
      beam.addColorStop(1, 'rgba(255, 210, 122, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(260, -26);
      ctx.lineTo(260, 26);
      ctx.lineTo(0, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = P.gold;
      ctx.shadowColor = P.gold;
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 179, 71, ${0.4 + 0.4 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 14 + 4 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#3a2f1d';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = P.amber;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (labels) {
      text(ctx, b.name, b.x, b.y - 26, 'bold 12px ui-monospace, Menlo, monospace', b.lit ? P.gold : P.amber, 'center');
      text(ctx, b.lit ? 'LIT' : 'DARK — R to relight (3 LUMEN)', b.x, b.y + 30, '10px ui-monospace, Menlo, monospace', b.lit ? P.green : P.dim, 'center');
    }
  }
}

function drawComet(ctx, state) {
  const c = state.world.comet;
  ctx.save();
  ctx.strokeStyle = 'rgba(180, 220, 255, 0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(c.x, c.y);
  ctx.lineTo(c.x - c.vx * 6, c.y - c.vy * 6);
  ctx.stroke();
  ctx.fillStyle = '#dfeeff';
  ctx.beginPath();
  ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  text(ctx, 'COMET', c.x, c.y - 24, 'bold 12px ui-monospace, Menlo, monospace', P.dim, 'center');
  text(ctx, c.charted ? 'CHARTED' : 'UNCHARTED', c.x, c.y + 30, '10px ui-monospace, Menlo, monospace', c.charted ? P.green : P.amber, 'center');
}

function drawAsteroids(ctx, state) {
  ctx.fillStyle = '#7a6a58';
  ctx.strokeStyle = '#4a3f33';
  ctx.lineWidth = 1;
  for (const a of state.world.asteroids) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rot);
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const rad = a.r * (0.75 + 0.25 * Math.sin(i * 2.7 + a.rot));
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawShip(ctx, state) {
  const s = state.ship;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  if (s.thrusting) {
    const flick = 14 + Math.sin(state.time * 40) * 6 + Math.random() * 6;
    const flame = ctx.createLinearGradient(-14, 0, -14 - flick - 14, 0);
    flame.addColorStop(0, 'rgba(255, 220, 130, 0.95)');
    flame.addColorStop(0.5, 'rgba(255, 140, 60, 0.8)');
    flame.addColorStop(1, 'rgba(255, 80, 40, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-14 - flick - 12, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a slim survey skiff with a lamp on its nose.
  ctx.fillStyle = '#dfe8f5';
  ctx.strokeStyle = '#5c7a9e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -10);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-12, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(8, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Autopilot waypoint marker.
  if (s.waypoint) {
    ctx.save();
    ctx.strokeStyle = P.cyan;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(s.waypoint.x, s.waypoint.y, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    text(ctx, 'WAYPOINT', s.waypoint.x, s.waypoint.y - 18, '11px ui-monospace, Menlo, monospace', P.cyan, 'center');
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const frac = p.life / p.maxLife;
    if (p.kind === 'trail') {
      ctx.fillStyle = `rgba(255, 170, 80, ${0.7 * frac})`;
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255, 220, 130, ${0.9 * frac})`;
    } else {
      ctx.fillStyle = `rgba(255, 210, 122, ${0.9 * frac})`;
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * frac + 1, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The Long Dark, closing in from the edge of the map.
function drawDarkEdge(ctx, state, cam) {
  const cx = CONFIG.worldWidth / 2 - cam.x;
  const cy = CONFIG.worldHeight / 2 - cam.y;
  const r = darkRadius(state.sol);
  const g = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r);
  g.addColorStop(0, 'rgba(2, 3, 8, 0)');
  g.addColorStop(0.85, 'rgba(2, 3, 8, 0.25)');
  g.addColorStop(1, 'rgba(2, 3, 8, 0.88)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(150, 90, 200, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 14]);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

// --- HUD and panels ---

function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(4, 8, 16, 0.92)';
  ctx.fillRect(0, 0, W, 46);
  ctx.strokeStyle = P.panelBorder;
  ctx.beginPath();
  ctx.moveTo(0, 46);
  ctx.lineTo(W, 46);
  ctx.stroke();
  text(ctx, 'ISV FIREFLY', 14, 19, 'bold 15px ui-monospace, Menlo, monospace', P.gold);
  text(ctx, 'LANTERNFALL', 14, 36, '10px ui-monospace, Menlo, monospace', P.faint);
  bar(ctx, 170, 12, 150, 16, state.fuel / CONFIG.fuelMax, P.fuel, 'FUEL', `${Math.floor(state.fuel)}`);
  bar(ctx, 170, 30, 150, 12, state.hull / CONFIG.hullMax, state.hull < 30 ? P.red : P.hull, 'HULL', `${Math.floor(state.hull)}`);
  const right = [
    ['LUMEN', `${state.lumen}`, P.lumen],
    ['BEACONS', `${litCount(state.world)}/7`, P.gold],
    ['CHARTED', `${chartedCount(state.world)}/9`, P.cyan],
    ['SOL', `${state.sol}/12`, state.sol >= 10 ? P.red : P.text],
  ];
  let x = 560;
  for (const [label, val, color] of right) {
    text(ctx, label, x, 19, '10px ui-monospace, Menlo, monospace', P.dim);
    text(ctx, val, x, 37, 'bold 16px ui-monospace, Menlo, monospace', color);
    x += label === 'LUMEN' ? 110 : 120;
  }
  const clock = `SOL ${state.sol} · ${clockString(state)}`;
  text(ctx, clock, W - 16, 19, 'bold 15px ui-monospace, Menlo, monospace', P.text, 'right');
  text(ctx, state.flare.active ? '⚠ SOLAR FLARE — scans at half speed' : 'THE REACH IS DARK. RELIGHT IT.', W - 16, 37, '10px ui-monospace, Menlo, monospace', state.flare.active ? P.red : P.faint, 'right');
}

function clockString(state) {
  const hours = Math.floor((state.solTime / CONFIG.solSeconds) * 24);
  const minutes = Math.floor((((state.solTime / CONFIG.solSeconds) * 24) - hours) * 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function drawObjective(ctx, state) {
  const lit = litCount(state.world);
  const obj = lit >= 7
    ? 'All seven beacons burn. Bring the Firefly home — the Reach is lit again.'
    : `Relight the beacons: ${lit}/7 lit. Next: ${nextBeaconHint(state)}`;
  ctx.fillStyle = 'rgba(4, 8, 16, 0.75)';
  ctx.fillRect(0, 46, W, 24);
  text(ctx, '◈ ' + obj, 14, 63, '12px ui-monospace, Menlo, monospace', P.gold);
}

function nextBeaconHint(state) {
  const b = state.world.beacons.find((o) => !o.lit);
  if (!b) return 'return to Freeport Kestrel';
  const d = Math.hypot(state.ship.x - b.x, state.ship.y - b.y);
  return `${b.name} burns dark near ${b.near} — ${Math.round(d)} units out, needs 3 LUMEN`;
}

function drawMissionPanel(ctx, state) {
  const x = 984;
  const y = 78;
  const w = 284;
  const h = 190;
  panel(ctx, x, y, w, h);
  text(ctx, 'MISSION — RELIGHT THE REACH', x + 12, y + 20, 'bold 12px ui-monospace, Menlo, monospace', P.gold);
  ctx.strokeStyle = P.panelBorder;
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 28);
  ctx.lineTo(x + w - 12, y + 28);
  ctx.stroke();
  let yy = y + 48;
  for (const b of state.world.beacons) {
    text(ctx, b.lit ? '◆' : '◇', x + 14, yy, '13px ui-monospace, Menlo, monospace', b.lit ? P.gold : P.faint);
    text(ctx, b.name, x + 32, yy, '12px ui-monospace, Menlo, monospace', b.lit ? P.text : P.dim);
    text(ctx, b.lit ? 'LIT' : 'DARK', x + w - 12, yy, '11px ui-monospace, Menlo, monospace', b.lit ? P.green : P.red, 'right');
    yy += 20;
  }
  text(ctx, `Charted ${chartedCount(state.world)}/9 worlds`, x + 12, y + h - 12, '11px ui-monospace, Menlo, monospace', P.cyan);
}

function drawWorldCard(ctx, state) {
  const near = state.near;
  if (!near) return;
  const x = 984;
  const y = 280;
  const w = 284;
  const h = 204;
  panel(ctx, x, y, w, h);
  if (near.kind === 'world') {
    const wd = near.ref;
    text(ctx, wd.name, x + 12, y + 22, 'bold 15px ui-monospace, Menlo, monospace', P.text);
    text(ctx, wd.kind + (wd.charted ? ' · CHARTED' : ' · UNCHARTED'), x + 12, y + 40, '11px ui-monospace, Menlo, monospace', wd.charted ? P.green : P.amber);
    wrapText(ctx, wd.blurb, x + 12, y + 60, w - 24, 15, '12px ui-monospace, Menlo, monospace', P.dim);
    text(ctx, 'SITES', x + 12, y + 128, 'bold 11px ui-monospace, Menlo, monospace', P.cyan);
    wd.sites.forEach((s, i) => text(ctx, '· ' + s, x + 12, y + 146 + i * 15, '11px ui-monospace, Menlo, monospace', P.text));
    if (!wd.charted) text(ctx, 'E — SCAN THIS WORLD', x + 12, y + h - 12, 'bold 12px ui-monospace, Menlo, monospace', P.amber);
    else text(ctx, 'Charted. The log holds its story.', x + 12, y + h - 12, '11px ui-monospace, Menlo, monospace', P.dim);
  } else if (near.kind === 'station') {
    const st = near.ref;
    text(ctx, st.name, x + 12, y + 22, 'bold 15px ui-monospace, Menlo, monospace', P.text);
    text(ctx, st.kind, x + 12, y + 40, '11px ui-monospace, Menlo, monospace', st.color);
    wrapText(ctx, st.blurb, x + 12, y + 60, w - 24, 15, '12px ui-monospace, Menlo, monospace', P.dim);
    text(ctx, 'F — DOCK', x + 12, y + h - 12, 'bold 12px ui-monospace, Menlo, monospace', P.amber);
  } else if (near.kind === 'beacon') {
    const b = near.ref;
    text(ctx, b.name, x + 12, y + 22, 'bold 15px ui-monospace, Menlo, monospace', P.text);
    text(ctx, b.lit ? 'BEACON · LIT' : 'BEACON · DARK', x + 12, y + 40, '11px ui-monospace, Menlo, monospace', b.lit ? P.green : P.red);
    wrapText(ctx, b.lit ? 'Its light is back in the sky. The Reach remembers this one.' : 'A dead lighthouse. It needs 3 LUMEN and a lamplighter with steady hands.', x + 12, y + 60, w - 24, 15, '12px ui-monospace, Menlo, monospace', P.dim);
    if (!b.lit) text(ctx, 'R — RELIGHT (3 LUMEN)', x + 12, y + h - 12, 'bold 12px ui-monospace, Menlo, monospace', state.lumen >= CONFIG.relightCostLumen ? P.amber : P.red);
  }
}

function wrapText(ctx, s, x, y, maxW, lineH, font, color) {
  ctx.font = font;
  const words = s.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      text(ctx, line, x, yy, font, color);
      line = word;
      yy += lineH;
    } else {
      line = test;
    }
  }
  if (line) text(ctx, line, x, yy, font, color);
  return yy;
}

function drawLogPanel(ctx, state) {
  const x = 12;
  const y = 556;
  const w = 416;
  const h = 232;
  panel(ctx, x, y, w, h);
  text(ctx, 'DISCOVERY LOG', x + 12, y + 20, 'bold 12px ui-monospace, Menlo, monospace', P.cyan);
  text(ctx, `${state.log.length} entries`, x + w - 12, y + 20, '10px ui-monospace, Menlo, monospace', P.faint, 'right');
  ctx.strokeStyle = P.panelBorder;
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 28);
  ctx.lineTo(x + w - 12, y + 28);
  ctx.stroke();
  if (state.log.length === 0) {
    text(ctx, 'Nothing found yet. Fly to a world and press E.', x + 12, y + 52, '12px ui-monospace, Menlo, monospace', P.dim);
    return;
  }
  let yy = y + 50;
  for (const entry of state.log.slice(0, 6)) {
    const color = entry.kind === 'danger' ? P.red : entry.kind === 'beacon' ? P.gold : entry.kind === 'chart' ? P.cyan : P.text;
    text(ctx, entry.time, x + 12, yy, 'bold 10px ui-monospace, Menlo, monospace', P.faint);
    const wrapped = wrapLogLine(ctx, entry.text, x + 12, yy + 14, w - 24);
    yy += 14 + wrapped * 13 + 8;
    if (yy > y + h - 10) break;
    void color;
  }
}

function wrapLogLine(ctx, s, x, y, maxW) {
  const font = '12px ui-monospace, Menlo, monospace';
  ctx.font = font;
  const words = s.split(' ');
  let line = '';
  let lines = 0;
  let yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      text(ctx, line, x, yy, font, P.text);
      line = word;
      yy += 13;
      lines++;
      if (lines >= 2) break;
    } else {
      line = test;
    }
  }
  if (line && lines < 2) {
    text(ctx, line, x, yy, font, P.text);
    lines++;
  }
  return lines;
}

function drawMinimap(ctx, state) {
  const x = 984;
  const y = 556;
  const w = 284;
  const h = 232;
  panel(ctx, x, y, w, h);
  text(ctx, 'REACH CHART', x + 12, y + 20, 'bold 12px ui-monospace, Menlo, monospace', P.cyan);
  const mx = x + 10;
  const my = y + 30;
  const mw = w - 20;
  const mh = h - 44;
  const sx = mw / CONFIG.worldWidth;
  const sy = mh / CONFIG.worldHeight;
  ctx.fillStyle = 'rgba(2, 4, 10, 0.9)';
  ctx.fillRect(mx, my, mw, mh);
  // Dark edge circle on the minimap.
  const dcx = mx + (CONFIG.worldWidth / 2) * sx;
  const dcy = my + (CONFIG.worldHeight / 2) * sy;
  ctx.strokeStyle = 'rgba(150, 90, 200, 0.5)';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(dcx, dcy, darkRadius(state.sol) * sx, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const wd of state.world.worlds) {
    ctx.fillStyle = wd.charted ? wd.color : '#5a6a84';
    ctx.beginPath();
    ctx.arc(mx + wd.x * sx, my + wd.y * sy, wd.charted ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const b of state.world.beacons) {
    ctx.fillStyle = b.lit ? P.gold : P.red;
    ctx.beginPath();
    ctx.arc(mx + b.x * sx, my + b.y * sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of state.world.stations) {
    ctx.fillStyle = s.color;
    ctx.fillRect(mx + s.x * sx - 4, my + s.y * sy - 4, 8, 8);
  }
  // The ship, blinking.
  if (Math.floor(state.time * 2) % 2 === 0) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx + state.ship.x * sx, my + state.ship.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, 'M — full star chart', x + 12, y + h - 8, '10px ui-monospace, Menlo, monospace', P.faint);
}

function drawBanner(ctx, state) {
  const b = state.banner;
  if (!b || state.time > b.until) return;
  const alpha = Math.min(1, (b.until - state.time) / 0.5, (state.time - b.from) / 0.2 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const w = 660;
  const x = (W - w) / 2;
  const y = 84;
  ctx.fillStyle = 'rgba(6, 10, 20, 0.92)';
  rr(ctx, x, y, w, 64, 10);
  ctx.fill();
  ctx.strokeStyle = b.kind === 'beacon' ? P.gold : P.cyan;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, b.text, W / 2, y + 28, 'bold 20px ui-monospace, Menlo, monospace', b.kind === 'beacon' ? P.gold : P.cyan, 'center');
  if (b.sub) text(ctx, b.sub, W / 2, y + 50, '13px ui-monospace, Menlo, monospace', P.text, 'center');
  ctx.restore();
}

function drawHints(ctx, state) {
  if (state.mode !== 'play') return;
  text(ctx, 'WASD thrust · Click to autopilot · E scan · F dock · R relight · M chart · H help · Q sound', W / 2, 792, '11px ui-monospace, Menlo, monospace', P.faint, 'center');
}

function drawDockCard(ctx, state) {
  const st = state.world.stations.find((s) => s.id === state.docked);
  if (!st) return;
  const w = 520;
  const h = 170;
  const x = (W - w) / 2;
  const y = 300;
  ctx.fillStyle = 'rgba(3, 6, 12, 0.72)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, x, y, w, h);
  text(ctx, 'DOCKED — ' + st.name, x + 20, y + 32, 'bold 18px ui-monospace, Menlo, monospace', st.color);
  if (st.id === 'freeport') {
    wrapText(ctx, 'Fuel tanks full. Hull patched for 4 LUMEN. The dockmaster waves you on — the Reach is waiting.', x + 20, y + 58, w - 40, 18, '13px ui-monospace, Menlo, monospace', P.text);
    text(ctx, 'F or thrust — UNDOCK', x + 20, y + h - 20, 'bold 13px ui-monospace, Menlo, monospace', P.amber);
  } else {
    wrapText(ctx, 'Cold corridors, dead shrines, and one good salvage locker. You pry it open by lamplight.', x + 20, y + 58, w - 40, 18, '13px ui-monospace, Menlo, monospace', P.text);
    text(ctx, 'F or thrust — UNDOCK', x + 20, y + h - 20, 'bold 13px ui-monospace, Menlo, monospace', P.amber);
  }
}

// --- title, chart, help, ends ---

function drawTitleBackdrop(ctx, state) {
  const cam = { x: 800, y: 700 };
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawSpace(ctx, state, cam);
  // No labels on the title backdrop: a half-clipped label in the corner reads
  // as clutter behind the title text.
  drawWorlds(ctx, { ...state, scan: null }, false);
  drawStations(ctx, state, false);
  drawBeacons(ctx, state, false);
  ctx.restore();
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(3, 6, 12, 0.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'L A N T E R N F A L L', W / 2, 150, 'bold 72px Georgia, "Times New Roman", serif', P.gold, 'center');
  text(ctx, 'RELIGHT THE CINDER REACH', W / 2, 190, 'bold 20px ui-monospace, Menlo, monospace', P.cyan, 'center');
  wrapText(ctx, 'The Cinder Reach went dark when its seven beacon-lighthouses died. You pilot the survey skiff ISV Firefly, the last lamplighter. Relight all seven beacons before Sol 12 ends — or the Long Dark swallows the Reach whole.', W / 2 - 340, 240, 680, 22, '15px Georgia, serif', P.text);
  panel(ctx, W / 2 - 330, 330, 660, 190);
  text(ctx, 'HOW TO FLY', W / 2, 360, 'bold 15px ui-monospace, Menlo, monospace', P.gold, 'center');
  const lines = [
    'WASD / ARROWS — thrust (fuel burns, the ship drifts)',
    'CLICK — set an autopilot waypoint',
    'E — scan a nearby world · F — dock at a station',
    'R — relight a beacon (costs 3 LUMEN) · M — star chart',
    'Scoop plasma at EMBERMAW to refuel · P pause · H help',
  ];
  lines.forEach((l, i) => text(ctx, l, W / 2, 388 + i * 24, '14px ui-monospace, Menlo, monospace', P.text, 'center'));
  const blink = 0.55 + 0.45 * Math.sin(state.time * 3);
  ctx.globalAlpha = blink;
  text(ctx, 'PRESS ENTER TO LAUNCH', W / 2, 590, 'bold 22px ui-monospace, Menlo, monospace', P.amber, 'center');
  ctx.globalAlpha = 1;
  text(ctx, '7 beacons · 9 worlds · 12 sols · 1 last lamplighter', W / 2, 640, '13px ui-monospace, Menlo, monospace', P.dim, 'center');
}

function drawChart(ctx, state) {
  ctx.fillStyle = 'rgba(3, 6, 12, 0.95)';
  ctx.fillRect(0, 70, W, H - 70);
  const mx = 70;
  const my = 110;
  const mw = 1140;
  const mh = 600;
  const sx = mw / CONFIG.worldWidth;
  const sy = mh / CONFIG.worldHeight;
  text(ctx, 'STAR CHART — THE CINDER REACH', 70, 100, 'bold 20px ui-monospace, Menlo, monospace', P.gold);
  text(ctx, `SOL ${state.sol}/12 · ${litCount(state.world)}/7 beacons lit · ${chartedCount(state.world)}/9 worlds charted`, W - 70, 100, '13px ui-monospace, Menlo, monospace', P.text, 'right');
  ctx.fillStyle = 'rgba(2, 4, 10, 0.9)';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = P.panelBorder;
  ctx.strokeRect(mx, my, mw, mh);
  // Dark edge.
  ctx.strokeStyle = 'rgba(150, 90, 200, 0.5)';
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.arc(mx + (CONFIG.worldWidth / 2) * sx, my + (CONFIG.worldHeight / 2) * sy, darkRadius(state.sol) * sx, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Routes.
  ctx.strokeStyle = 'rgba(111, 211, 231, 0.25)';
  ctx.setLineDash([4, 8]);
  ctx.beginPath();
  let started = false;
  for (const id of ROUTE) {
    const w = state.world.worlds.find((o) => o.id === id) || state.world.stations.find((o) => o.id === id);
    if (!w) continue;
    const px = mx + w.x * sx;
    const py = my + w.y * sy;
    if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  for (const wd of state.world.worlds) {
    const px = mx + wd.x * sx;
    const py = my + wd.y * sy;
    ctx.fillStyle = wd.color;
    ctx.beginPath();
    ctx.arc(px, py, wd.charted ? 9 : 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = wd.charted ? '#ffffff88' : '#5a6a84';
    ctx.stroke();
    text(ctx, wd.name, px + 14, py - 2, 'bold 13px ui-monospace, Menlo, monospace', wd.charted ? P.text : P.dim);
    text(ctx, wd.charted ? wd.kind : 'UNCHARTED', px + 14, py + 13, '11px ui-monospace, Menlo, monospace', wd.charted ? P.cyan : P.amber);
  }
  for (const b of state.world.beacons) {
    const px = mx + b.x * sx;
    const py = my + b.y * sy;
    ctx.fillStyle = b.lit ? P.gold : P.red;
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, b.name, px + 10, py + 4, '11px ui-monospace, Menlo, monospace', b.lit ? P.gold : P.dim);
  }
  for (const s of state.world.stations) {
    const px = mx + s.x * sx;
    const py = my + s.y * sy;
    ctx.fillStyle = s.color;
    ctx.fillRect(px - 6, py - 6, 12, 12);
    text(ctx, s.name, px + 12, py + 4, 'bold 12px ui-monospace, Menlo, monospace', s.color);
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mx + state.ship.x * sx, my + state.ship.y * sy, 6, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'ISV FIREFLY', mx + state.ship.x * sx + 12, my + state.ship.y * sy + 4, 'bold 12px ui-monospace, Menlo, monospace', '#ffffff');
  text(ctx, 'M or ESC — close chart · The dashed violet ring is the Long Dark. Beyond it, hulls fail.', 70, 740, '12px ui-monospace, Menlo, monospace', P.faint);
}

function drawCenterOverlay(ctx, title, sub, state) {
  ctx.fillStyle = 'rgba(3, 6, 12, 0.66)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, title, W / 2, H / 2 - 10, 'bold 44px Georgia, serif', P.gold, 'center');
  text(ctx, sub, W / 2, H / 2 + 30, '15px ui-monospace, Menlo, monospace', P.text, 'center');
}

function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(3, 6, 12, 0.8)';
  ctx.fillRect(0, 0, W, H);
  const w = 620;
  const h = 420;
  const x = (W - w) / 2;
  const y = 160;
  panel(ctx, x, y, w, h);
  text(ctx, 'HOW TO FLY — ISV FIREFLY', x + 24, y + 36, 'bold 18px ui-monospace, Menlo, monospace', P.gold);
  const lines = [
    ['WASD / ARROWS', 'Thrust. Fuel burns; the ship drifts — plan your burns.'],
    ['CLICK', 'Set an autopilot waypoint. The skiff flies itself there.'],
    ['E', 'Scan a nearby world (2.5 s). Charting finds sites and salvage.'],
    ['F', 'Dock at a station. Freeport refuels and repairs; the Hollow Saint hides salvage.'],
    ['R', 'Relight a dark beacon. Costs 3 LUMEN. Seven beacons win the Reach.'],
    ['M', 'Open the star chart. ESC or M closes it.'],
    ['EMBERMAW', 'Fly its atmosphere ring to scoop plasma fuel — it cooks the hull.'],
    ['THE LONG DARK', 'The violet ring closes every sol. Beyond it, hulls fail.'],
    ['P / H / Q', 'Pause · this help · sound on/off.'],
  ];
  let yy = y + 70;
  for (const [key, desc] of lines) {
    text(ctx, key, x + 24, yy, 'bold 13px ui-monospace, Menlo, monospace', P.amber);
    text(ctx, desc, x + 150, yy, '12px ui-monospace, Menlo, monospace', P.text);
    yy += 30;
  }
  text(ctx, 'H or ESC — close', x + 24, y + h - 20, '12px ui-monospace, Menlo, monospace', P.faint);
}

function drawEnd(ctx, state, won) {
  ctx.fillStyle = won ? 'rgba(10, 20, 8, 0.82)' : 'rgba(20, 6, 8, 0.82)';
  ctx.fillRect(0, 0, W, H);
  const r = state.result || { lines: [], total: 0 };
  text(ctx, won ? 'THE REACH IS LIT' : 'THE DARK TAKES THE REACH', W / 2, 170, 'bold 46px Georgia, serif', won ? P.gold : P.red, 'center');
  text(ctx, won ? 'All seven beacons burn again. The lamplighter comes home.' : state.loseReason || 'The Firefly is gone.', W / 2, 210, '15px ui-monospace, Menlo, monospace', P.text, 'center');
  panel(ctx, W / 2 - 260, 250, 520, 250);
  text(ctx, 'SCORE', W / 2, 282, 'bold 15px ui-monospace, Menlo, monospace', P.gold, 'center');
  let yy = 312;
  for (const line of r.lines) {
    text(ctx, line.label, W / 2 - 230, yy, '13px ui-monospace, Menlo, monospace', P.text);
    text(ctx, String(line.value), W / 2 + 230, yy, 'bold 13px ui-monospace, Menlo, monospace', P.gold, 'right');
    yy += 26;
  }
  ctx.strokeStyle = P.panelBorder;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 230, yy + 4);
  ctx.lineTo(W / 2 + 230, yy + 4);
  ctx.stroke();
  text(ctx, 'TOTAL', W / 2 - 230, yy + 32, 'bold 15px ui-monospace, Menlo, monospace', P.text);
  text(ctx, String(r.total), W / 2 + 230, yy + 32, 'bold 18px ui-monospace, Menlo, monospace', P.gold, 'right');
  const blink = 0.55 + 0.45 * Math.sin(state.time * 3);
  ctx.globalAlpha = blink;
  text(ctx, 'PRESS ENTER TO FLY AGAIN', W / 2, 580, 'bold 20px ui-monospace, Menlo, monospace', P.amber, 'center');
  ctx.globalAlpha = 1;
}
