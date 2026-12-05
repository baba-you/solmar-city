// Missions and side work. Four story jobs with a through-line — a pickup, a getaway,
// a collection and a final run — plus repeatable taxi fares and time trials, all paying
// cash. The mission log (M) lists the story; N starts the next job; 1-4 replay one.
import { randomRoadPoint, randomSidewalkPoint } from './city.js';
import { addWanted } from './police.js';

export const STORY = [
  {
    name: 'The Pickup',
    brief: 'Marco needs a package from the docks. Grab it, then drop it at Rosa\u2019s Cafe.',
    reward: 300,
  },
  {
    name: 'Heat on the Tail',
    brief: 'The drop was watched. Three stars on you — lose the tail and reach the South Hideout.',
    reward: 450,
  },
  {
    name: 'The Collection',
    brief: 'Five cash bags are stashed around Solmar. Collect them all before the clock runs out.',
    reward: 600,
  },
  {
    name: 'The Final Run',
    brief: 'One last stash on the promenade. Take it to the North Hideout with the whole city after you.',
    reward: 1000,
  },
];

const COLLECT_TIME = 150;
const TRIAL_TIME = 90;

/** Fresh mission state. */
export function createMissionState() {
  return {
    active: false,
    index: 0,
    stage: 0,
    target: null,
    timer: 0,
    bags: [],
    collected: 0,
    done: [false, false, false, false],
    storyDone: false,
    taxi: { active: false, stage: 'pickup', passenger: null, dest: null, fare: 0, timer: 0 },
    trial: { active: false, checkpoints: [], index: 0, timer: 0 },
    logOpen: false,
  };
}

/** Where the current job points, for the marker and the minimap. */
export function currentTarget(state) {
  const m = state.mission;
  if (m.active) return m.target;
  if (m.taxi.active) return m.taxi.stage === 'pickup' ? m.taxi.passenger : m.taxi.dest;
  if (m.trial.active) return m.trial.checkpoints[m.trial.index] ?? null;
  return null;
}

/** The objective line the HUD shows. */
export function objectiveText(state) {
  const m = state.mission;
  if (m.active) {
    const job = STORY[m.index];
    if (m.index === 0) return m.stage === 0 ? `${job.name}: pick up the package at the Docks` : `${job.name}: deliver it to Rosa\u2019s Cafe`;
    if (m.index === 1) return `${job.name}: reach the South Hideout — stay alive`;
    if (m.index === 2) return `${job.name}: collect the cash bags (${m.collected}/5) — ${Math.ceil(m.timer)}s left`;
    return m.stage === 0 ? `${job.name}: grab the stash on the Promenade` : `${job.name}: deliver it to the North Hideout`;
  }
  if (m.taxi.active) {
    return m.taxi.stage === 'pickup'
      ? `Taxi: pick up the passenger (press E) — fare $${m.taxi.fare}`
      : `Taxi: drop the passenger off — $${m.taxi.fare}`;
  }
  if (m.trial.active) {
    return `Time trial: reach checkpoint ${m.trial.index + 1}/3 — ${Math.ceil(m.trial.timer)}s left`;
  }
  if (m.storyDone) return 'Story complete — free roam. Press M for jobs, T for a time trial.';
  return 'Free roam — press N for the next story job, M for the mission log.';
}

/** Start story job `index` (0-3). */
export function startStoryMission(state, index, events) {
  const m = state.mission;
  const places = state.city.places;
  m.active = true;
  m.index = index;
  m.stage = 0;
  m.timer = 0;
  m.bags = [];
  m.collected = 0;
  if (index === 0) m.target = { ...places.docks };
  else if (index === 1) {
    m.target = { ...places.hideoutSouth };
    addWanted(state, 3);
  } else if (index === 2) {
    m.timer = COLLECT_TIME;
    for (let i = 0; i < 5; i += 1) {
      const p = randomRoadPoint(state.rng);
      m.bags.push({ x: p.x, y: p.y, taken: false });
    }
    m.target = m.bags[0];
  } else {
    m.target = { ...places.promenade };
  }
  events.push({ type: 'toast', msg: `New job: ${STORY[index].name} — $${STORY[index].reward}` });
  events.push({ type: 'sound', name: 'blip' });
}

/** Finish the active story job: pay up and open the next one. */
function completeStoryMission(state, events) {
  const m = state.mission;
  const job = STORY[m.index];
  state.cash += job.reward;
  m.done[m.index] = true;
  m.active = false;
  m.target = null;
  if (m.index === 3) m.storyDone = true;
  else m.index += 1;
  events.push({ type: 'toast', msg: `Job done: ${job.name} — you earned $${job.reward}!` });
  events.push({ type: 'sound', name: 'missionDone' });
  events.push({ type: 'save' });
  if (!m.storyDone) events.push({ type: 'toast', msg: 'Press N for the next job.' });
}

/** Spawn a waiting taxi passenger somewhere on a sidewalk. */
function spawnTaxiPassenger(state) {
  const m = state.mission;
  const p = randomSidewalkPoint(state.rng);
  m.taxi.passenger = { x: p.x, y: p.y, label: 'Passenger' };
  m.taxi.dest = null;
  m.taxi.stage = 'pickup';
  m.taxi.active = true;
}

/** Start a time trial: three checkpoints, ninety seconds. */
export function startTrial(state, events) {
  const m = state.mission;
  if (m.trial.active) return;
  m.trial.active = true;
  m.trial.index = 0;
  m.trial.timer = TRIAL_TIME;
  m.trial.checkpoints = [];
  for (let i = 0; i < 3; i += 1) {
    const p = randomRoadPoint(state.rng);
    m.trial.checkpoints.push({ x: p.x, y: p.y, label: `Checkpoint ${i + 1}` });
  }
  events.push({ type: 'toast', msg: 'Time trial started — reach all 3 checkpoints in 90s for $200!' });
  events.push({ type: 'sound', name: 'blip' });
}

function near(player, target, radius) {
  return target && Math.hypot(player.x - target.x, player.y - target.y) < radius;
}

/** One step of missions, taxi and trials. */
export function updateMissions(state, dt, input, events) {
  const m = state.mission;
  const player = state.player;

  // Story jobs.
  if (m.active) {
    if (m.index === 2) {
      m.timer -= dt;
      if (m.timer <= 0) {
        m.active = false;
        m.target = null;
        events.push({ type: 'toast', msg: 'Too slow — the collection failed. Press N to try again.' });
      } else {
        for (const bag of m.bags) {
          if (!bag.taken && Math.hypot(player.x - bag.x, player.y - bag.y) < 42) {
            bag.taken = true;
            m.collected += 1;
            state.cash += 50;
            events.push({ type: 'sound', name: 'pickup' });
            events.push({ type: 'particles', x: bag.x, y: bag.y, color: '#7ee081', n: 10 });
            const next = m.bags.find((b) => !b.taken);
            m.target = next ?? null;
            if (m.collected >= 5) completeStoryMission(state, events);
          }
        }
      }
    } else if (near(player, m.target, 70)) {
      if (m.index === 0 && m.stage === 0) {
        m.stage = 1;
        m.target = { ...state.city.places.cafe };
        events.push({ type: 'toast', msg: 'Package secured. Now get it to Rosa\u2019s Cafe.' });
        events.push({ type: 'sound', name: 'pickup' });
      } else if (m.index === 3 && m.stage === 0) {
        m.stage = 1;
        m.target = { ...state.city.places.hideoutNorth };
        addWanted(state, 4);
        events.push({ type: 'toast', msg: 'Stash grabbed — four stars! Run for the North Hideout!' });
        events.push({ type: 'sound', name: 'pickup' });
      } else {
        completeStoryMission(state, events);
      }
    }
  }

  // Taxi fares: a passenger waits, then a destination pays.
  if (!m.taxi.active && !m.active && state.rng.next() < dt * 0.05) spawnTaxiPassenger(state);
  if (m.taxi.active) {
    if (m.taxi.stage === 'pickup') {
      if (near(player, m.taxi.passenger, 55) && input.enter) {
        const dest = randomRoadPoint(state.rng);
        m.taxi.dest = { x: dest.x, y: dest.y, label: 'Drop-off' };
        m.taxi.fare = 40 + Math.round(Math.hypot(dest.x - m.taxi.passenger.x, dest.y - m.taxi.passenger.y) / 40);
        m.taxi.stage = 'dropoff';
        events.push({ type: 'toast', msg: `Passenger aboard — take them to the marker for $${m.taxi.fare}.` });
        events.push({ type: 'sound', name: 'pickup' });
      }
    } else if (near(player, m.taxi.dest, 70)) {
      state.cash += m.taxi.fare;
      events.push({ type: 'toast', msg: `Fare paid: $${m.taxi.fare}.` });
      events.push({ type: 'sound', name: 'missionDone' });
      events.push({ type: 'save' });
      m.taxi.active = false;
      m.taxi.passenger = null;
      m.taxi.dest = null;
    }
  }

  // Time trials.
  if (m.trial.active) {
    m.trial.timer -= dt;
    if (m.trial.timer <= 0) {
      m.trial.active = false;
      events.push({ type: 'toast', msg: 'Time trial failed — press T to try again.' });
    } else if (near(player, m.trial.checkpoints[m.trial.index], 70)) {
      m.trial.index += 1;
      events.push({ type: 'sound', name: 'pickup' });
      if (m.trial.index >= 3) {
        m.trial.active = false;
        state.cash += 200;
        events.push({ type: 'toast', msg: 'Time trial complete — $200!' });
        events.push({ type: 'sound', name: 'missionDone' });
        events.push({ type: 'save' });
      }
    }
  }
}
