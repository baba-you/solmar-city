// The wanted level and the police who answer it. Crimes raise the stars; staying
// quiet and out of sight cools them down. Police cars spawn on the roads near the
// player, chase, and ram — a ram hurts, and a wrecked police car is one less chaser.
import { POLICE, WANTED } from './config.js';
import { clamp, randomRoadPoint, routeBetween } from './city.js';
import { driveCarToward, makeCar } from './player.js';

/** Raise the wanted level by n stars (at most 5) and note the time of the crime. */
export function addWanted(state, stars) {
  state.wanted = clamp(state.wanted + stars, 0, 5);
  state.lastCrimeT = state.time;
  state.wantedDecayT = 0;
}

/** The police cars currently on the road. */
function policeCars(state) {
  return state.cars.filter((car) => car.kind === 'police');
}

/** Spawn one police car on a road near the player. */
function spawnPoliceCar(state, rng) {
  let p = randomRoadPoint(rng);
  let tries = 0;
  while (tries < 12) {
    const d = Math.hypot(p.x - state.player.x, p.y - state.player.y);
    if (d > POLICE.spawnDistance * 0.7 && d < POLICE.spawnDistance * 1.6) break;
    p = randomRoadPoint(rng);
    tries += 1;
  }
  const car = makeCar(p.x, p.y, 0, '#f2f2f2', 'police', POLICE.chaseSpeed);
  car.angle = Math.atan2(state.player.y - p.y, state.player.x - p.x);
  car.speed = 300;
  state.cars.push(car);
  return car;
}

/**
 * One step of a chasing police car: follow the roads toward the player (re-planning
 * the route as the player moves), and ram on contact.
 */
function updatePoliceCar(state, car, dt, events) {
  if (car.disabled) return;
  const player = state.player;
  car.repathT = (car.repathT ?? 0) - dt;
  if (!car.route || car.routeIndex >= car.route.length || car.repathT <= 0) {
    car.route = routeBetween(car, player);
    car.routeIndex = 0;
    car.repathT = 1.5;
  }
  const target = car.route[car.routeIndex];
  if (Math.hypot(car.x - target.x, car.y - target.y) < 80) car.routeIndex += 1;
  else driveCarToward(car, target.x, target.y, dt, state.city.buildings);
  const dist = Math.hypot(player.x - car.x, player.y - car.y);
  car.ramCooldown = Math.max(0, car.ramCooldown - dt);
  if (dist < 52 && car.ramCooldown <= 0) {
    car.ramCooldown = POLICE.ramCooldown;
    player.health -= POLICE.ramDamage;
    events.push({ type: 'sound', name: 'crash' });
    events.push({ type: 'particles', x: player.x, y: player.y, color: '#ff5a4e', n: 10 });
    events.push({ type: 'toast', msg: 'The police rammed you!' });
    if (!player.onFoot && player.car) {
      player.car.speed *= 0.6;
      const away = Math.atan2(player.y - car.y, player.x - car.x);
      player.car.x += Math.cos(away) * 14;
      player.car.y += Math.sin(away) * 14;
    }
    if (player.health <= 0) events.push({ type: 'wasted' });
  }
}

/** One step of the whole wanted system: decay, spawns, chases. */
export function updatePolice(state, dt, rng, events) {
  const player = state.player;
  const quietFor = state.time - state.lastCrimeT;
  // Cool down: quiet, and no police car close enough to see the player.
  if (state.wanted > 0 && quietFor > WANTED.quietSeconds) {
    const near = policeCars(state).some((car) => Math.hypot(car.x - player.x, car.y - player.y) < WANTED.policeNear);
    if (!near) {
      state.wantedDecayT += dt;
      if (state.wantedDecayT >= WANTED.decaySeconds) {
        state.wantedDecayT = 0;
        state.wanted -= 1;
        events.push({ type: 'toast', msg: state.wanted === 0 ? 'You lost the heat.' : `Heat cooling down: ${state.wanted} star${state.wanted === 1 ? '' : 's'}.` });
      }
    } else {
      state.wantedDecayT = 0;
    }
  }
  // Keep one police car per star on the road.
  const police = policeCars(state);
  if (state.wanted > police.length) {
    spawnPoliceCar(state, rng);
  } else if (state.wanted === 0 && police.length > 0) {
    // No heat, no chase: the police drive off.
    state.cars = state.cars.filter((car) => car.kind !== 'police');
    events.push({ type: 'toast', msg: 'The police gave up the chase.' });
  }
  for (const car of policeCars(state)) updatePoliceCar(state, car, dt, events);
  // A disabled police car smokes for a while, then is towed away.
  for (const car of state.cars) {
    if (car.kind === 'police' && car.disabled) {
      car.disabledT = (car.disabledT ?? 0) + dt;
      if (state.rng.next() < dt * 8) {
        events.push({ type: 'particles', x: car.x, y: car.y - 6, color: '#555', n: 1 });
      }
      if (car.disabledT > 12) {
        state.cars = state.cars.filter((c) => c !== car);
      }
    }
  }
}
