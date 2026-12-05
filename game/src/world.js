// The game's rules and state, with no drawing and no browser in it: the city, the
// player, the traffic, the police, the missions and the bullets. step() advances one
// fixed step from the input and returns the events the caller should act on (crimes,
// toasts, sounds, particles, saves, wasted) so the world never knows about screens
// or sound.
import { STEP, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';
import { clamp, createCity } from './city.js';
import { createPlayer, updatePlayer } from './player.js';
import { spawnTraffic, updateTraffic } from './traffic.js';
import { addWanted, updatePolice } from './police.js';
import { createMissionState, updateMissions } from './missions.js';
import { tryPunch, tryShoot, updateBullets } from './combat.js';

/** A fresh game state for a seed. */
export function createWorld(seed) {
  const rng = createRandom(seed);
  const state = {
    seed,
    rng,
    time: 0,
    city: createCity(rng),
    player: createPlayer(),
    cars: [],
    peds: [],
    bullets: [],
    particles: [],
    toasts: [],
    cash: 150,
    wanted: 0,
    lastCrimeT: -1000,
    lastShootCrimeT: -1000,
    wantedDecayT: 0,
    gunshotT: 0,
    crashCooldown: 0,
    mission: createMissionState(),
    camera: { x: 1250, y: 1500, zoom: 1 },
  };
  spawnTraffic(state, rng);
  return state;
}

/** Reset a world to a fresh state with the same seed. */
export function resetWorld(state) {
  const fresh = createWorld(state.seed);
  for (const key of Object.keys(fresh)) state[key] = fresh[key];
}

/** Add a toast message (shown on the HUD for a few seconds). */
export function addToast(state, msg) {
  state.toasts.push({ text: msg, t: 0 });
  if (state.toasts.length > 3) state.toasts.shift();
}

/** Add a burst of particles at (x, y). */
export function addParticles(state, x, y, color, n) {
  for (let i = 0; i < n; i += 1) {
    const angle = state.rng.next() * Math.PI * 2;
    const speed = state.rng.range(40, 180);
    state.particles.push({
      x, y, color,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: state.rng.range(0.3, 0.8),
      maxLife: 0.8,
    });
  }
  if (state.particles.length > 240) state.particles.splice(0, state.particles.length - 240);
}

/**
 * Act on the events a step produced. Returns 'wasted' when the player is down, else
 * null. `hooks` carries the caller's side effects: sound(name), save().
 */
export function drainEvents(state, events, hooks) {
  for (const event of events) {
    if (event.type === 'crime') {
      addWanted(state, event.stars);
      addToast(state, event.msg);
    } else if (event.type === 'toast') {
      addToast(state, event.msg);
    } else if (event.type === 'sound') {
      if (hooks.sound) hooks.sound(event.name);
    } else if (event.type === 'particles') {
      addParticles(state, event.x, event.y, event.color, event.n);
    } else if (event.type === 'save') {
      if (hooks.save) hooks.save();
    } else if (event.type === 'wasted') {
      return 'wasted';
    }
  }
  return null;
}

/**
 * Advance the world one fixed step. `input` is the live (or synthetic) input with
 * moveX/moveY/up/down/left/right/mouseDown/aim, and `acts` holds this frame's
 * one-shot flags ({enter, punch}). Events are returned for the caller to drain.
 */
export function stepWorld(state, input, acts, dt = STEP) {
  const events = [];
  state.time += dt;
  state.gunshotT = Math.max(0, state.gunshotT - dt);
  state.crashCooldown = Math.max(0, state.crashCooldown - dt);

  updatePlayer(state, { ...input, enter: acts.enter }, dt, events);
  if (acts.punch) tryPunch(state, events);
  if (input.mouseDown && input.mouseDown()) tryShoot(state, events);
  updateBullets(state, dt, events);
  updateTraffic(state, dt, state.rng);
  updatePolice(state, dt, state.rng, events);
  updateMissions(state, dt, { enter: acts.enter }, events);

  for (const toast of state.toasts) toast.t += dt;
  state.toasts = state.toasts.filter((toast) => toast.t < 4.5);
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 2.4 * dt;
    p.vy *= 1 - 2.4 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  // The camera follows the player, zooming out a little in a fast car, and never
  // shows past the edge of the world.
  const target = state.player;
  const speed = target.onFoot ? 0 : Math.abs(target.car ? target.car.speed : 0);
  const zoom = target.onFoot ? 1 : 1 - Math.min(0.22, speed / 3200);
  state.camera.x += (target.x - state.camera.x) * Math.min(1, dt * 5);
  state.camera.y += (target.y - state.camera.y) * Math.min(1, dt * 5);
  state.camera.zoom += (zoom - state.camera.zoom) * Math.min(1, dt * 2);
  const halfW = VIEW.width / 2 / state.camera.zoom;
  const halfH = VIEW.height / 2 / state.camera.zoom;
  state.camera.x = clamp(state.camera.x, halfW, WORLD.width - halfW);
  state.camera.y = clamp(state.camera.y, halfH, WORLD.height - halfH);

  return events;
}
