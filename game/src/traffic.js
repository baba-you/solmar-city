// Traffic and pedestrians. Cars drive along the road grid in lanes, turn at
// intersections and slow for the car ahead; pedestrians walk the sidewalks and run
// from a speeding car or a gunshot.
import { ROAD_W, ROADS_X, ROADS_Y, TRAFFIC, WORLD } from './config.js';
import { clamp, isOnRoad, randomRoadPoint, randomSidewalkPoint } from './city.js';
import { CAR_COLORS, makeCar } from './player.js';

/** Pedestrian shirt colours. */
const PED_COLORS = ['#e0e6ee', '#d94f3d', '#3d7dd9', '#e0b13c', '#7a4fd9', '#3da06a', '#2c2c34', '#e86a2c'];

function makePed(rng, x, y) {
  const p = randomSidewalkPoint(rng);
  return {
    x: x ?? p.x, y: y ?? p.y,
    angle: rng.range(0, Math.PI * 2),
    speed: TRAFFIC.pedSpeed * rng.range(0.8, 1.3),
    color: rng.pick(PED_COLORS),
    down: false, downT: 0, fleeT: 0, fleeX: 0, fleeY: 0,
    turnT: rng.range(1, 5),
  };
}

/** Fill the city with traffic cars, parked cars and pedestrians. */
export function spawnTraffic(state, rng) {
  state.cars = [];
  state.peds = [];
  for (let i = 0; i < TRAFFIC.cars; i += 1) {
    const p = randomRoadPoint(rng);
    const vertical = rng.chance(0.5);
    const dir = rng.chance(0.5) ? 1 : -1;
    const lane = 24;
    const car = makeCar(
      vertical ? p.x + (dir > 0 ? lane : -lane) : p.x,
      vertical ? p.y : p.y + (dir > 0 ? lane : -lane),
      vertical ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI),
      rng.pick(CAR_COLORS), 'traffic',
      TRAFFIC.carSpeed + rng.range(-TRAFFIC.carSpeedJitter, TRAFFIC.carSpeedJitter) + 260,
    );
    car.axis = vertical ? 'y' : 'x';
    car.dir = dir;
    car.cruise = TRAFFIC.carSpeed + rng.range(-TRAFFIC.carSpeedJitter, TRAFFIC.carSpeedJitter);
    car.speed = car.cruise;
    state.cars.push(car);
  }
  // Parked cars the player can steal, near the plaza and the beach. Each faces along
  // its road, so driving off never points a new driver straight at a building.
  const parkedSpots = [
    { x: 1290, y: 1560, angle: -Math.PI / 2 }, { x: 1210, y: 1560, angle: Math.PI / 2 },
    { x: 1790, y: 2260, angle: Math.PI / 2 }, { x: 710, y: 710, angle: Math.PI },
    { x: 2290, y: 1010, angle: -Math.PI / 2 }, { x: 290, y: 1810, angle: 0 },
  ];
  for (const spot of parkedSpots) {
    state.cars.push(makeCar(spot.x, spot.y, spot.angle, rng.pick(CAR_COLORS), 'parked', 520));
  }
  for (let i = 0; i < TRAFFIC.peds; i += 1) state.peds.push(makePed(rng));
}

/** A car ahead in the same lane within lookahead, or null. */
function carAhead(state, car, lookahead) {
  let best = null;
  let bestD = lookahead;
  for (const other of state.cars) {
    if (other === car || other.disabled) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const along = car.axis === 'x' ? dx * car.dir : dy * car.dir;
    const across = car.axis === 'x' ? Math.abs(dy) : Math.abs(dx);
    if (along > 0 && along < bestD && across < 34) {
      bestD = along;
      best = other;
    }
  }
  return best;
}

/** One step of a traffic car: cruise its lane, turn at intersections, brake for traffic. */
function updateTrafficCar(state, car, dt, rng) {
  if (car.disabled) return;
  const nearIntersection =
    ROADS_X.some((rx) => Math.abs(car.x - rx) < 8) && ROADS_Y.some((ry) => Math.abs(car.y - ry) < 8);
  if (nearIntersection && rng.chance(dt * 0.35)) {
    // Turn onto the crossing road.
    if (car.axis === 'x') {
      car.axis = 'y';
      car.dir = rng.chance(0.5) ? 1 : -1;
      car.angle = car.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      car.x = ROADS_X.reduce((a, b) => (Math.abs(b - car.x) < Math.abs(a - car.x) ? b : a)) + (car.dir > 0 ? 24 : -24);
    } else {
      car.axis = 'x';
      car.dir = rng.chance(0.5) ? 1 : -1;
      car.angle = car.dir > 0 ? 0 : Math.PI;
      car.y = ROADS_Y.reduce((a, b) => (Math.abs(b - car.y) < Math.abs(a - car.y) ? b : a)) + (car.dir > 0 ? 24 : -24);
    }
  }
  const ahead = carAhead(state, car, 95);
  const target = ahead ? Math.max(0, ahead.speed - 30) : car.cruise;
  car.speed += clamp(target - car.speed, -320 * dt, 180 * dt);
  const step = car.speed * dt;
  if (car.axis === 'x') car.x += car.dir * step;
  else car.y += car.dir * step;
  // Stay inside the city; turn around at the edge instead of leaving.
  if (car.x < 120 || car.x > WORLD.width - 120) {
    car.dir *= -1;
    car.angle += Math.PI;
    car.x = clamp(car.x, 120, WORLD.width - 120);
  }
  if (car.y < 120 || car.y > WORLD.height - 260) {
    car.dir *= -1;
    car.angle += Math.PI;
    car.y = clamp(car.y, 120, WORLD.height - 260);
  }
  // Keep it on its lane after a turn.
  if (car.axis === 'x') {
    const roadY = ROADS_Y.reduce((a, b) => (Math.abs(b - car.y) < Math.abs(a - car.y) ? b : a));
    car.y += (roadY + (car.dir > 0 ? 24 : -24) - car.y) * Math.min(1, dt * 3);
  } else {
    const roadX = ROADS_X.reduce((a, b) => (Math.abs(b - car.x) < Math.abs(a - car.x) ? b : a));
    car.x += (roadX + (car.dir > 0 ? 24 : -24) - car.x) * Math.min(1, dt * 3);
  }
}

/** One step of a pedestrian: stroll the sidewalk, or run from danger. */
function updatePed(state, ped, dt, rng) {
  if (ped.down) {
    ped.downT -= dt;
    if (ped.downT <= 0) ped.down = false;
    return;
  }
  const player = state.player;
  const playerSpeed = player.onFoot ? 0 : Math.abs(player.car ? player.car.speed : 0);
  const dPlayer = Math.hypot(ped.x - player.x, ped.y - player.y);
  const danger = state.gunshotT > 0 && dPlayer < 320;
  if ((playerSpeed > 200 && dPlayer < 220) || danger) {
    ped.fleeT = 1.6;
    ped.fleeX = ped.x - player.x;
    ped.fleeY = ped.y - player.y;
  }
  if (ped.fleeT > 0) {
    ped.fleeT -= dt;
    const len = Math.hypot(ped.fleeX, ped.fleeY) || 1;
    ped.x += (ped.fleeX / len) * TRAFFIC.pedFleeSpeed * dt;
    ped.y += (ped.fleeY / len) * TRAFFIC.pedFleeSpeed * dt;
    ped.angle = Math.atan2(ped.fleeY, ped.fleeX);
  } else {
    ped.turnT -= dt;
    if (ped.turnT <= 0) {
      ped.turnT = rng.range(2, 7);
      // Head along a road: pick a nearby road line and walk beside it.
      const vertical = rng.chance(0.5);
      ped.angle = vertical ? (rng.chance(0.5) ? Math.PI / 2 : -Math.PI / 2) : (rng.chance(0.5) ? 0 : Math.PI);
    }
    ped.x += Math.cos(ped.angle) * ped.speed * dt;
    ped.y += Math.sin(ped.angle) * ped.speed * dt;
    if (!isOnRoad(ped.x, ped.y)) {
      // Drift back toward the nearest road so peds stay on the streets.
      const rx = ROADS_X.reduce((a, b) => (Math.abs(b - ped.x) < Math.abs(a - ped.x) ? b : a));
      const ry = ROADS_Y.reduce((a, b) => (Math.abs(b - ped.y) < Math.abs(a - ped.y) ? b : a));
      if (Math.abs(ped.x - rx) < Math.abs(ped.y - ry)) ped.x += Math.sign(rx - ped.x) * ped.speed * dt * 0.6;
      else ped.y += Math.sign(ry - ped.y) * ped.speed * dt * 0.6;
    }
  }
  ped.x = clamp(ped.x, 40, WORLD.width - 40);
  ped.y = clamp(ped.y, 40, WORLD.height - 60);
}

/** One step of all traffic and pedestrians; respawns strays near the player. */
export function updateTraffic(state, dt, rng) {
  for (const car of state.cars) {
    if (car.kind === 'traffic') updateTrafficCar(state, car, dt, rng);
  }
  for (const ped of state.peds) updatePed(state, ped, dt, rng);
  // Keep the streets busy near the player: recycle anything far away.
  const player = state.player;
  for (const car of state.cars) {
    if (car.kind !== 'traffic') continue;
    if (Math.hypot(car.x - player.x, car.y - player.y) > 1700) {
      const p = randomRoadPoint(rng);
      const vertical = rng.chance(0.5);
      const dir = rng.chance(0.5) ? 1 : -1;
      car.x = vertical ? p.x + (dir > 0 ? 24 : -24) : p.x;
      car.y = vertical ? p.y : p.y + (dir > 0 ? 24 : -24);
      car.axis = vertical ? 'y' : 'x';
      car.dir = dir;
      car.angle = vertical ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI);
      car.speed = car.cruise;
    }
  }
  for (let i = 0; i < state.peds.length; i += 1) {
    const ped = state.peds[i];
    if (Math.hypot(ped.x - player.x, ped.y - player.y) > 1700) {
      state.peds[i] = makePed(rng, player.x + rng.range(-700, 700), player.y + rng.range(-500, 500));
    }
  }
}
