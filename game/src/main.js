// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over. The
// save (cash and story progress) lives in localStorage.
//
// ?seed=N fixes the city's layout and the traffic. ?shot=start|city|drive|chase|mission
// (with &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { SAVE_KEY, STEP } from './config.js';
import { createWorld, drainEvents, resetWorld, stepWorld } from './world.js';
import { createAudio } from './audio.js';
import {
  ACTION_CONFIRM, ACTION_ENTER, ACTION_LOG, ACTION_NEXT_MISSION, ACTION_PAUSE,
  ACTION_PUNCH, ACTION_TRIAL, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { startStoryMission, startTrial } from './missions.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

/** The save: cash, story progress and the best haul. */
function readSave() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const save = JSON.parse(raw);
    if (typeof save.cash !== 'number') return null;
    return save;
  } catch {
    return null;
  }
}

function writeSave() {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify({
      cash: state.cash,
      storyIndex: state.mission.index,
      done: state.mission.done,
      storyDone: state.mission.storyDone,
      best: Math.max(state.cash, readSave()?.best ?? 0),
    }));
  } catch {
    // Storage can be off (private windows): progress then lasts this visit only.
  }
}

function applySave(save) {
  if (!save) return;
  state.cash = save.cash;
  state.mission.index = Math.min(3, save.storyIndex ?? 0);
  if (Array.isArray(save.done)) state.mission.done = save.done.slice(0, 4);
  state.mission.storyDone = !!save.storyDone;
}

function runShot(name) {
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const save = readSave();
  applySave(save);
  let best = save?.best ?? 0;
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  // A read-only hook for automated play-testing (harmless in normal play).
  window.__solmar = { state, getScreen: () => screen, getBest: () => best };

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetWorld(state);
    applySave(readSave());
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Solmar City. Press N for your first job.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    best = Math.max(best, state.cash);
    writeSave();
    audio.setEngine(0, false);
    audio.busted();
    announce(`Wasted. Cash kept $${state.cash}. Best haul $${best}.`);
  }

  function sound(name) {
    if (name === 'blip') audio.blip();
    else if (name === 'pickup') audio.pickup();
    else if (name === 'gunshot') audio.gunshot();
    else if (name === 'punch') audio.punch();
    else if (name === 'crash') audio.crash();
    else if (name === 'missionDone') audio.missionDone();
  }

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_LOG) {
        state.mission.logOpen = !state.mission.logOpen;
      }
      if (actions & ACTION_NEXT_MISSION && !state.mission.active && !state.mission.storyDone) {
        startStoryMission(state, state.mission.index, []);
      }
      if (actions & ACTION_TRIAL) startTrial(state, []);
    }
    // Number keys 1-4 in the open log start or replay that story job.
    if (state.mission.logOpen && !state.mission.active) {
      for (const digit of input.takeDigits()) {
        if (digit >= 1 && digit <= 4) {
          startStoryMission(state, digit - 1, []);
          state.mission.logOpen = false;
        }
      }
    } else {
      input.takeDigits();
    }
  }

  // The title screen's backdrop: the city idles with nobody touching the controls.
  const neutralInput = {
    moveX: () => 0,
    moveY: () => 0,
    up: () => false,
    down: () => false,
    left: () => false,
    right: () => false,
    mouseDown: () => false,
    aim: { x: 1250, y: 1400 },
  };

  function step() {
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE) {
      const events = stepWorld(state, neutralInput, { enter: false, punch: false });
      drainEvents(state, events, { sound, save: writeSave });
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    // Aim at the mouse before stepping, so the player faces the cursor.
    const mouse = input.mouse();
    input.aim = renderer.screenToWorld(state, mouse.x, mouse.y);
    const acts = {
      enter: !!(actions & ACTION_ENTER),
      punch: !!(actions & ACTION_PUNCH),
    };
    const events = stepWorld(state, input, acts);
    if (drainEvents(state, events, { sound, save: writeSave }) === 'wasted') endGame();
    const player = state.player;
    const speed = player.onFoot ? 0 : Math.abs(player.car ? player.car.speed : 0);
    audio.setEngine(speed / 560, !player.onFoot);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    while (accumulator >= STEP) {
      step();
      accumulator -= STEP;
    }
    audio.setSiren(state.wanted, STEP);
    renderer.draw(state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the city run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Solmar City. Press Enter to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
