// Combat on foot: a pistol aimed with the mouse, and a punch up close. Bullets fly
// straight until they hit a building, a pedestrian or a police car; shooting and
// punching bystanders are crimes.
import { COMBAT, WANTED } from './config.js';
import { circleHitsBuilding } from './city.js';

/** Fire one bullet from (x, y) along angle, if the fire delay has passed. */
export function tryShoot(state, events) {
  const player = state.player;
  if (!player.onFoot || player.fireCooldown > 0) return;
  player.fireCooldown = COMBAT.fireDelay;
  const angle = player.aimAngle;
  state.bullets.push({
    x: player.x + Math.cos(angle) * 22,
    y: player.y + Math.sin(angle) * 22,
    vx: Math.cos(angle) * COMBAT.bulletSpeed,
    vy: Math.sin(angle) * COMBAT.bulletSpeed,
    travelled: 0,
  });
  state.gunshotT = 0.6;
  events.push({ type: 'sound', name: 'gunshot' });
  events.push({ type: 'particles', x: player.x + Math.cos(angle) * 26, y: player.y + Math.sin(angle) * 26, color: '#ffe9a8', n: 4 });
  if (state.time - state.lastShootCrimeT > 2) {
    state.lastShootCrimeT = state.time;
    events.push({ type: 'crime', stars: WANTED.shoot, msg: 'Shots fired! The police are coming.' });
  }
}

/** A punch: knock back and hurt whatever is right in front of the player. */
export function tryPunch(state, events) {
  const player = state.player;
  if (!player.onFoot || player.punchCooldown > 0) return;
  player.punchCooldown = COMBAT.punchDelay;
  const px = player.x + Math.cos(player.aimAngle) * 30;
  const py = player.y + Math.sin(player.aimAngle) * 30;
  events.push({ type: 'sound', name: 'punch' });
  for (const ped of state.peds) {
    if (ped.down) continue;
    if (Math.hypot(ped.x - px, ped.y - py) < COMBAT.punchRange) {
      ped.down = true;
      ped.downT = 3;
      const away = Math.atan2(ped.y - player.y, ped.x - player.x);
      ped.x += Math.cos(away) * 36;
      ped.y += Math.sin(away) * 36;
      events.push({ type: 'crime', stars: WANTED.punchPed, msg: 'You punched a pedestrian!' });
      events.push({ type: 'particles', x: ped.x, y: ped.y, color: '#ff5a4e', n: 6 });
      return;
    }
  }
  for (const car of state.cars) {
    if (car.kind === 'police' && !car.disabled && Math.hypot(car.x - px, car.y - py) < COMBAT.punchRange + 14) {
      damagePoliceCar(state, car, events);
      return;
    }
  }
}

/** One bullet hit on a police car: three hits wreck it. */
export function damagePoliceCar(state, car, events) {
  car.health -= 1;
  events.push({ type: 'particles', x: car.x, y: car.y, color: '#ffd94d', n: 8 });
  events.push({ type: 'sound', name: 'crash' });
  if (car.health <= 0 && !car.disabled) {
    car.disabled = true;
    car.disabledT = 0;
    car.speed = 0;
    events.push({ type: 'crime', stars: WANTED.disablePolice, msg: 'You wrecked a police car!' });
    events.push({ type: 'particles', x: car.x, y: car.y, color: '#ff5a4e', n: 16 });
  }
}

/** One step of the bullets: move, and resolve hits. */
export function updateBullets(state, dt, events) {
  const keep = [];
  for (const b of state.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.travelled += COMBAT.bulletSpeed * dt;
    let dead = b.travelled > COMBAT.bulletRange;
    if (!dead && circleHitsBuilding(b.x, b.y, 2, state.city.buildings)) {
      events.push({ type: 'particles', x: b.x, y: b.y, color: '#ffe9a8', n: 3 });
      dead = true;
    }
    if (!dead) {
      for (const ped of state.peds) {
        if (!ped.down && Math.hypot(ped.x - b.x, ped.y - b.y) < 14) {
          ped.down = true;
          ped.downT = 6;
          const away = Math.atan2(ped.y - b.y, ped.x - b.x);
          ped.x += Math.cos(away) * 24;
          ped.y += Math.sin(away) * 24;
          events.push({ type: 'crime', stars: WANTED.killPed, msg: 'You shot a pedestrian!' });
          events.push({ type: 'particles', x: ped.x, y: ped.y, color: '#ff5a4e', n: 8 });
          dead = true;
          break;
        }
      }
    }
    if (!dead) {
      for (const car of state.cars) {
        if (car.kind === 'police' && !car.disabled && Math.hypot(car.x - b.x, car.y - b.y) < 24) {
          damagePoliceCar(state, car, events);
          dead = true;
          break;
        }
      }
    }
    if (!dead) keep.push(b);
  }
  state.bullets = keep;
}
