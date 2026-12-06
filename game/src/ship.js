// ship.js — the survey skiff ISV Firefly: thrust, drift, autopilot, fuel,
// hull, scooping, docking and collisions. One clear job: how the ship moves.

import { CONFIG } from './config.js';
import { distance } from './world.js';

export function createShip() {
  return {
    x: 1800, y: 1330, // parked just off Freeport Kestrel
    vx: 0, vy: 0,
    angle: -Math.PI / 2, // nose up, into the Reach
    thrusting: false,
    waypoint: null, // {x, y} set by mouse click; autopilot steers to it
    docked: null, // station id while docked
    scoopHeat: 0,
    invulnerableUntil: 0,
  };
}

export function updateShip(ship, input, state, world, dt) {
  if (ship.docked) {
    ship.vx = 0;
    ship.vy = 0;
    ship.thrusting = false;
    return;
  }
  const now = state.time;
  let ax = 0;
  let ay = 0;
  let burning = false;

  // Keyboard thrust: WASD or arrows. The ship has real inertia — it drifts.
  const up = input.held('KeyW') || input.held('ArrowUp');
  const down = input.held('KeyS') || input.held('ArrowDown');
  const left = input.held('KeyA') || input.held('ArrowLeft');
  const right = input.held('KeyD') || input.held('ArrowRight');
  if (up) { ay -= 1; burning = true; }
  if (down) { ay += 1; burning = true; }
  if (left) { ax -= 1; burning = true; }
  if (right) { ax += 1; burning = true; }

  // Mouse autopilot: click a point and the skiff flies itself there.
  if (ship.waypoint) {
    const dx = ship.waypoint.x - ship.x;
    const dy = ship.waypoint.y - ship.y;
    const d = Math.hypot(dx, dy);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (d < 40 && speed < 60) {
      ship.waypoint = null;
    } else {
      const want = Math.min(CONFIG.maxSpeed * 0.7, d * 1.2);
      const wvx = (dx / d) * want;
      const wvy = (dy / d) * want;
      ax += (wvx - ship.vx) / CONFIG.maxSpeed;
      ay += (wvy - ship.vy) / CONFIG.maxSpeed;
      burning = true;
    }
  }

  if (burning && state.fuel > 0) {
    const len = Math.hypot(ax, ay) || 1;
    const burn = ship.waypoint ? CONFIG.autoFuelPerSecond : CONFIG.thrustFuelPerSecond;
    state.fuel = Math.max(0, state.fuel - burn * dt);
    ship.vx += (ax / len) * CONFIG.thrustAccel * dt;
    ship.vy += (ay / len) * CONFIG.thrustAccel * dt;
    ship.thrusting = true;
    // Face the thrust.
    const targetAngle = Math.atan2(ay, ax);
    ship.angle = turnToward(ship.angle, targetAngle, 6 * dt);
    spawnTrail(state, ship);
  } else {
    ship.thrusting = false;
  }

  // Drag and the speed cap.
  const dragFactor = Math.max(0, 1 - CONFIG.drag * dt);
  ship.vx *= dragFactor;
  ship.vy *= dragFactor;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CONFIG.maxSpeed) {
    ship.vx = (ship.vx / speed) * CONFIG.maxSpeed;
    ship.vy = (ship.vy / speed) * CONFIG.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(40, Math.min(CONFIG.worldWidth - 40, ship.x));
  ship.y = Math.max(40, Math.min(CONFIG.worldHeight - 40, ship.y));

  // Worlds are solid: bounce off their surfaces.
  for (const w of world.worlds) {
    const d = distance(ship, w);
    if (d < w.r + 14) {
      const nx = (ship.x - w.x) / (d || 1);
      const ny = (ship.y - w.y) / (d || 1);
      ship.x = w.x + nx * (w.r + 14);
      ship.y = w.y + ny * (w.r + 14);
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) {
        ship.vx -= 2 * dot * nx;
        ship.vy -= 2 * dot * ny;
        ship.vx *= 0.6;
        ship.vy *= 0.6;
      }
    }
  }

  // Asteroids hurt: a hit costs hull, knocks the ship and flashes the screen.
  if (now > ship.invulnerableUntil) {
    for (const a of world.asteroids) {
      const d = distance(ship, a);
      if (d < a.r + 12) {
        state.hull = Math.max(0, state.hull - CONFIG.asteroidDamage);
        ship.invulnerableUntil = now + 1;
        state.shake = 10;
        const nx = (ship.x - a.x) / (d || 1);
        const ny = (ship.y - a.y) / (d || 1);
        ship.vx = nx * 220;
        ship.vy = ny * 220;
        state.audio.hit();
        state.addLog(`HULL HIT — asteroid strike, -${CONFIG.asteroidDamage} hull.`, 'danger');
        break;
      }
    }
  }

  // Scooping plasma at Embermaw refuels the skiff, and cooks it a little.
  const ember = world.worlds.find((w) => w.id === 'embermaw');
  const emberD = distance(ship, ember);
  if (emberD > ember.r + 10 && emberD < ember.r + CONFIG.scoopRange) {
    state.fuel = Math.min(CONFIG.fuelMax, state.fuel + CONFIG.scoopFuelPerSecond * dt);
    state.hull = Math.max(0, state.hull - CONFIG.scoopHullPerSecond * dt);
    ship.scoopHeat = Math.min(1, ship.scoopHeat + dt * 0.5);
    if (Math.random() < dt * 2) spawnScoopSpark(state, ship);
  } else {
    ship.scoopHeat = Math.max(0, ship.scoopHeat - dt * 0.4);
  }
}

function turnToward(angle, target, maxStep) {
  let diff = target - angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= maxStep) return target;
  return angle + Math.sign(diff) * maxStep;
}

function spawnTrail(state, ship) {
  const backX = ship.x - Math.cos(ship.angle) * 16;
  const backY = ship.y - Math.sin(ship.angle) * 16;
  state.particles.push({
    kind: 'trail', x: backX, y: backY,
    vx: -Math.cos(ship.angle) * 40 + (Math.random() - 0.5) * 30,
    vy: -Math.sin(ship.angle) * 40 + (Math.random() - 0.5) * 30,
    life: 0.5, maxLife: 0.5, size: 5,
  });
}

function spawnScoopSpark(state, ship) {
  state.particles.push({
    kind: 'spark', x: ship.x + (Math.random() - 0.5) * 30, y: ship.y + (Math.random() - 0.5) * 30,
    vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60,
    life: 0.6, maxLife: 0.6, size: 3,
  });
}
