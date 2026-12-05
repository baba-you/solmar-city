// The screenshot scenes behind ?shot=start|city|drive|chase|mission. Each one plays
// the real rules forward from a fresh world for a fixed number of steps, steered by
// an autopilot that follows the road grid (a shortest path between intersections, so
// the car never cuts a corner through a building), so the frame is what a short game
// really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { routeBetween } from './city.js';
import { autopilotInput, nearestCar } from './player.js';
import { addWanted } from './police.js';
import { startStoryMission } from './missions.js';
import { drainEvents, resetWorld, stepWorld } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const AMBIENT_SECONDS = 5;
const CITY_SECONDS = 8;
const DRIVE_SECONDS = 18;
const CHASE_SECONDS = 7;
const MISSION_SECONDS = 10;

/** A stand-in for the live input that the autopilot steers by setting keys. */
function fakeInput() {
  const keys = { up: false, down: false, left: false, right: false };
  return {
    moveX() {
      return (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    },
    moveY() {
      return (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    },
    up() {
      return keys.up;
    },
    down() {
      return keys.down;
    },
    left() {
      return keys.left;
    },
    right() {
      return keys.right;
    },
    mouseDown() {
      return false;
    },
    aim: { x: 0, y: 0 },
    setAuto(auto) {
      keys.up = auto.up;
      keys.down = auto.down;
      keys.left = auto.left;
      keys.right = auto.right;
    },
  };
}

/**
 * Drive the player's car along the roads for `seconds`, asking `nextDestination`
 * for a new destination whenever the current route runs out. Returns 'wasted' when
 * the player is down, else null.
 */
function driveRoute(state, input, seconds, nextDestination) {
  const hooks = { sound() {}, save() {} };
  let route = null;
  let routeIndex = 0;
  for (let i = 0; i < seconds / STEP; i += 1) {
    const player = state.player;
    if (player.onFoot || !player.car) break;
    if (!route || routeIndex >= route.length) {
      const dest = nextDestination(state);
      if (!dest) break;
      route = routeBetween(player, dest);
      routeIndex = 0;
    }
    const target = route[routeIndex];
    if (Math.hypot(player.x - target.x, player.y - target.y) < 80) {
      routeIndex += 1;
      continue;
    }
    input.setAuto(autopilotInput(player.car, target.x, target.y));
    input.aim = { x: player.x + 200, y: player.y };
    const events = stepWorld(state, input, { enter: false, punch: false });
    if (drainEvents(state, events, hooks) === 'wasted') return 'wasted';
  }
  return null;
}

/** Step the world with nobody touching the controls. */
function idleFor(state, input, seconds) {
  const hooks = { sound() {}, save() {} };
  for (let i = 0; i < seconds / STEP; i += 1) {
    input.setAuto({ up: false, down: false, left: false, right: false });
    const events = stepWorld(state, input, { enter: false, punch: false });
    if (drainEvents(state, events, hooks) === 'wasted') break;
  }
}

/** Put the player in the parked car by the plaza, as if they had just stolen it. */
function putPlayerInCar(state) {
  const player = state.player;
  const car = nearestCar(state.cars, player.x, player.y, 400);
  if (!car) return false;
  car.kind = 'player';
  car.playerOwned = true;
  player.onFoot = false;
  player.car = car;
  player.x = car.x;
  player.y = car.y;
  return true;
}

/** A tour of intersections that shows off the city. */
const TOUR = [
  { x: 1250, y: 1450 }, { x: 1750, y: 1450 }, { x: 1750, y: 1050 },
  { x: 2250, y: 1050 }, { x: 2250, y: 650 }, { x: 2750, y: 650 },
  { x: 2750, y: 1050 }, { x: 3250, y: 1050 }, { x: 3250, y: 1450 },
  { x: 2750, y: 1450 }, { x: 2750, y: 1850 }, { x: 2250, y: 1850 },
  { x: 2250, y: 2200 }, { x: 1750, y: 2200 }, { x: 1750, y: 1850 },
  { x: 1250, y: 1850 },
];

/** Clear the side work and toasts so the staged scene's own HUD shows. */
function tidyScene(state) {
  state.mission.taxi.active = false;
  state.mission.taxi.passenger = null;
  state.mission.taxi.dest = null;
  state.toasts = [];
}

/**
 * Set `state` to the named scene and return the screen to draw over it and the best
 * haul to show. Unknown names stage the title, like the starter's start scene.
 */
export function stageShot(name, state) {
  resetWorld(state);
  const input = fakeInput();
  if (name !== 'drive' && name !== 'chase' && name !== 'mission' && name !== 'city') {
    idleFor(state, input, AMBIENT_SECONDS);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'city') {
    // On foot on the sand, the sea behind and the promenade ahead, traffic passing.
    state.player.x = 1750;
    state.player.y = 2400;
    state.player.aimAngle = -Math.PI / 2;
    state.camera.x = 1750;
    state.camera.y = 2280;
    idleFor(state, input, CITY_SECONDS);
    tidyScene(state);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  putPlayerInCar(state);
  if (name === 'drive') {
    let tourIndex = 0;
    driveRoute(state, input, DRIVE_SECONDS, () => {
      const target = TOUR[tourIndex % TOUR.length];
      tourIndex += 1;
      return target;
    });
    tidyScene(state);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'chase') {
    // The first job is on — the package waits at the Docks — and three stars are
    // already on the player, with police closing in from behind.
    startStoryMission(state, 0, []);
    addWanted(state, 3);
    driveRoute(state, input, CHASE_SECONDS, () => ({ ...state.city.places.docks }));
    tidyScene(state);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // mission: the collection job, racing between the cash bags with the clock running.
  startStoryMission(state, 2, []);
  driveRoute(state, input, MISSION_SECONDS, (s) => {
    const next = s.mission.bags.find((bag) => !bag.taken);
    return next ? { x: next.x, y: next.y } : null;
  });
  tidyScene(state);
  return { screen: SCREEN_PLAY, best: 0 };
}
