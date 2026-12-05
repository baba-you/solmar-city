// The player: on foot (WASD, mouse aim) and behind the wheel (WASD + brake, E to get
// in and out). Driving is simple arcade physics: acceleration, braking, reverse and
// speed-sensitive steering, with buildings and the sea as hard limits.
import { BEACH_Y, CAR, PLAYER, WANTED, WATER_Y, WORLD } from './config.js';
import { angleDiff, circleHitsBuilding, clamp, isOnRoad, isWater } from './city.js';

/** Car paint jobs for traffic and parked cars. */
export const CAR_COLORS = ['#d94f3d', '#3d7dd9', '#e0b13c', '#7a4fd9', '#3da06a', '#d97fb0', '#c8c8c8', '#e86a2c'];

/** A car: position, heading, speed, paint and who drives it. */
export function makeCar(x, y, angle, color, kind, maxSpeed = CAR.maxSpeed) {
  return {
    x, y, angle, speed: 0, color, kind, maxSpeed,
    health: 3, ramCooldown: 0, disabled: false, playerOwned: kind === 'player',
  };
}

/** The player, starting on foot in Central Plaza. */
export function createPlayer() {
  return {
    x: 1250, y: 1500, angle: -Math.PI / 2, health: PLAYER.health,
    onFoot: true, car: null, aimAngle: -Math.PI / 2,
    fireCooldown: 0, punchCooldown: 0, walkSpeed: PLAYER.walkSpeed,
  };
}

/** The nearest car within maxDist of (x, y), or null. */
export function nearestCar(cars, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const car of cars) {
    if (car.disabled) continue;
    const d = Math.hypot(car.x - x, car.y - y);
    if (d < bestD) {
      bestD = d;
      best = car;
    }
  }
  return best;
}

/**
 * Steering and throttle that drive a car toward a target point, for the screenshot
 * autopilot. Returns {up, down, left, right} in the input's shape.
 */
export function autopilotInput(car, tx, ty) {
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(desired, car.angle);
  const input = { up: false, down: false, left: false, right: false };
  const dist = Math.hypot(tx - car.x, ty - car.y);
  if (Math.abs(diff) > 2.4) {
    input.down = true;
    input.left = diff < 0;
    input.right = diff > 0;
  } else {
    input.up = dist > 40;
    input.left = diff < -0.12;
    input.right = diff > 0.12;
    if (Math.abs(diff) > 0.9 && Math.abs(car.speed) > 200) input.down = true;
  }
  return input;
}

/** Move a car one step, sliding along buildings and stopping at the sea. */
export function moveCar(car, dt, buildings) {
  const nx = car.x + Math.cos(car.angle) * car.speed * dt;
  const ny = car.y + Math.sin(car.angle) * car.speed * dt;
  if (!circleHitsBuilding(nx, car.y, CAR.radius, buildings)) car.x = nx;
  else car.speed *= 0.55;
  if (!circleHitsBuilding(car.x, ny, CAR.radius, buildings)) car.y = ny;
  else car.speed *= 0.55;
  if (car.y > WATER_Y - 24) {
    car.y = WATER_Y - 24;
    car.speed *= 0.5;
  }
  car.x = clamp(car.x, 40, WORLD.width - 40);
  car.y = clamp(car.y, 40, WORLD.height - 40);
}

/** Drive a car toward a target point with the same physics the player uses. */
export function driveCarToward(car, tx, ty, dt, buildings) {
  const auto = autopilotInput(car, tx, ty);
  drive(car, {
    up: () => auto.up,
    down: () => auto.down,
    left: () => auto.left,
    right: () => auto.right,
  }, dt, buildings, isOnRoad(car.x, car.y));
}

/** Drive the player's car from the input: accelerate, brake, reverse, steer. */
function drive(car, input, dt, buildings, onRoad) {
  const steer = (input.left() ? -1 : 0) + (input.right() ? 1 : 0);
  const speedFactor = clamp(Math.abs(car.speed) / 120, 0, 1);
  const dir = car.speed >= 0 ? 1 : -1;
  car.angle += steer * CAR.turnRate * speedFactor * dir * dt;
  const maxSpeed = onRoad ? car.maxSpeed : car.maxSpeed * 0.55;
  if (input.up()) car.speed += CAR.accel * dt;
  if (input.down()) {
    if (car.speed > 10) car.speed -= CAR.brake * dt;
    else car.speed -= CAR.reverseAccel * dt;
  }
  if (!input.up() && !input.down()) {
    const drag = 260 * dt;
    car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), drag);
  }
  if (!onRoad) car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), 120 * dt);
  car.speed = clamp(car.speed, -CAR.maxReverse, maxSpeed);
  moveCar(car, dt, buildings);
}

/** Walk the player on foot from the input, blocked by buildings and the sea. */
function walk(player, input, dt, buildings, cars) {
  const mx = input.moveX();
  const my = input.moveY();
  const len = Math.hypot(mx, my);
  if (len > 0) {
    const step = (player.walkSpeed * dt) / len;
    const nx = player.x + mx * step;
    const ny = player.y + my * step;
    if (!circleHitsBuilding(nx, player.y, PLAYER.radius, buildings) && !isWater(nx, player.y)) player.x = nx;
    if (!circleHitsBuilding(player.x, ny, PLAYER.radius, buildings) && !isWater(player.x, ny)) player.y = ny;
    player.angle = Math.atan2(my, mx);
  }
  // Shoved out of any car the player walks into.
  for (const car of cars) {
    const dx = player.x - car.x;
    const dy = player.y - car.y;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < PLAYER.radius + 20) {
      player.x = car.x + (dx / d) * (PLAYER.radius + 20);
      player.y = car.y + (dy / d) * (PLAYER.radius + 20);
    }
  }
  player.x = clamp(player.x, 30, WORLD.width - 30);
  player.y = clamp(player.y, 30, BEACH_Y + 120);
}

/**
 * One step of the player. `input` is the live input (or a synthetic one from the
 * autopilot); `events` collects crimes, toasts and sounds for the world to act on.
 */
export function updatePlayer(state, input, dt, events) {
  const player = state.player;
  const city = state.city;
  player.fireCooldown = Math.max(0, player.fireCooldown - dt);
  player.punchCooldown = Math.max(0, player.punchCooldown - dt);

  if (player.onFoot) {
    walk(player, input, dt, city.buildings, state.cars);
    // Aim at the mouse (world position comes from the caller via input.aim).
    if (input.aim) player.aimAngle = Math.atan2(input.aim.y - player.y, input.aim.x - player.x);
    if (input.enter) {
      const car = nearestCar(state.cars, player.x, player.y, 62);
      if (car && car.kind !== 'police') {
        player.onFoot = false;
        player.car = car;
        car.kind = 'player';
        if (!car.playerOwned) {
          car.playerOwned = true;
          events.push({ type: 'crime', stars: WANTED.stealCar, msg: 'Car stolen! The heat is on.' });
          events.push({ type: 'sound', name: 'blip' });
        }
      } else if (!car) {
        events.push({ type: 'toast', msg: 'No car nearby — walk up to one and press E.' });
      }
    }
  } else {
    const car = player.car;
    if (!car || car.disabled) {
      player.onFoot = true;
      player.car = null;
      player.x = car ? car.x : player.x;
      player.y = car ? car.y + 30 : player.y;
      return;
    }
    const onRoad = isOnRoad(car.x, car.y);
    drive(car, input, dt, city.buildings, onRoad);
    player.x = car.x;
    player.y = car.y;
    player.angle = car.angle;
    if (input.enter) {
      player.onFoot = true;
      player.car = null;
      player.x = car.x + Math.cos(car.angle + Math.PI / 2) * 34;
      player.y = car.y + Math.sin(car.angle + Math.PI / 2) * 34;
      car.speed = 0;
      car.kind = 'parked';
      events.push({ type: 'sound', name: 'blip' });
    }
    // Running a pedestrian over is a crime.
    if (Math.abs(car.speed) > 120) {
      for (const ped of state.peds) {
        if (ped.down) continue;
        if (Math.hypot(ped.x - car.x, ped.y - car.y) < 28) {
          ped.down = true;
          ped.downT = 5;
          ped.fleeT = 0;
          const away = Math.atan2(ped.y - car.y, ped.x - car.x);
          ped.x += Math.cos(away) * 30;
          ped.y += Math.sin(away) * 30;
          events.push({ type: 'crime', stars: WANTED.hitPed, msg: 'You ran someone over!' });
          events.push({ type: 'sound', name: 'crash' });
          events.push({ type: 'particles', x: ped.x, y: ped.y, color: '#ff5a4e', n: 10 });
        }
      }
    }
    // Bumping traffic: both cars slow down and take a knock.
    if (state.crashCooldown <= 0) {
      for (const other of state.cars) {
        if (other === car || other.kind === 'player' || other.disabled) continue;
        const d = Math.hypot(other.x - car.x, other.y - car.y);
        if (d < 44 && Math.abs(car.speed) > 90) {
          const push = Math.atan2(other.y - car.y, other.x - car.x);
          other.x += Math.cos(push) * 26;
          other.y += Math.sin(push) * 26;
          car.speed *= 0.55;
          state.crashCooldown = 0.6;
          events.push({ type: 'sound', name: 'crash' });
          events.push({ type: 'particles', x: car.x, y: car.y, color: '#ffd94d', n: 8 });
          break;
        }
      }
    }
  }
}
