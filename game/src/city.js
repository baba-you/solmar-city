// Solmar City itself: the street grid, the buildings in each block, the park, the
// beach and the waterfront, plus every question the rest of the game asks about the
// map (is this a road, does this circle hit a building, where is a road point).
import { BEACH_Y, ROAD_W, ROADS_X, ROADS_Y, WATER_Y, WORLD } from './config.js';

/** Roof colours for the city's buildings, warm and sun-soaked. */
const ROOFS = ['#c96f4a', '#b85c5c', '#7d8ba0', '#a08b5f', '#6f8f6a', '#96684f', '#5f7d8a'];

/** The park block: between these two vertical roads and these two horizontal ones. */
const PARK = { x0: 1298, y0: 1098, x1: 1702, y1: 1402 };

/** Clamp a value into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** The smallest absolute angle between two headings, in radians. */
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** True when the point is on asphalt (within half a road's width of a road line). */
export function isOnRoad(x, y) {
  for (const rx of ROADS_X) if (Math.abs(x - rx) <= ROAD_W / 2) return true;
  for (const ry of ROADS_Y) if (Math.abs(y - ry) <= ROAD_W / 2) return true;
  return false;
}

/** True when the point is on a sidewalk: beside a road but not on it. */
export function isSidewalk(x, y) {
  const edge = ROAD_W / 2 + 26;
  for (const rx of ROADS_X) {
    if (Math.abs(x - rx) <= edge && Math.abs(x - rx) > ROAD_W / 2) return true;
  }
  for (const ry of ROADS_Y) {
    if (Math.abs(y - ry) <= edge && Math.abs(y - ry) > ROAD_W / 2) return true;
  }
  return false;
}

/** True when the point is in the sea. */
export function isWater(x, y) {
  return y >= WATER_Y;
}

/** True when the point is on the sand. */
export function isBeach(x, y) {
  return y >= BEACH_Y && y < WATER_Y;
}

/** The building (if any) whose rectangle a circle of radius r at (x, y) overlaps. */
export function circleHitsBuilding(x, y, r, buildings) {
  for (const b of buildings) {
    if (x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h) return b;
  }
  return null;
}

/** The nearest point on any road centre line to (x, y). */
export function nearestRoadPoint(x, y) {
  let best = null;
  let bestD = Infinity;
  for (const rx of ROADS_X) {
    const d = Math.abs(x - rx);
    if (d < bestD) {
      bestD = d;
      best = { x: rx, y: clamp(y, 60, WORLD.height - 60) };
    }
  }
  for (const ry of ROADS_Y) {
    const d = Math.abs(y - ry);
    if (d < bestD) {
      bestD = d;
      best = { x: clamp(x, 60, WORLD.width - 60), y: ry };
    }
  }
  return best;
}

/** A random intersection of the grid. */
export function randomIntersection(rng) {
  return { x: rng.pick(ROADS_X), y: rng.pick(ROADS_Y) };
}

/** A random point on a road, away from the water. */
export function randomRoadPoint(rng) {
  if (rng.chance(0.5)) {
    return { x: rng.pick(ROADS_X), y: rng.range(80, BEACH_Y - 80) };
  }
  return { x: rng.range(80, WORLD.width - 80), y: rng.pick(ROADS_Y) };
}

/** The intersection nearest a point. */
export function nearestIntersection(x, y) {
  let best = { ix: 0, iy: 0 };
  let bestD = Infinity;
  for (let ix = 0; ix < ROADS_X.length; ix += 1) {
    for (let iy = 0; iy < ROADS_Y.length; iy += 1) {
      const d = Math.hypot(ROADS_X[ix] - x, ROADS_Y[iy] - y);
      if (d < bestD) {
        bestD = d;
        best = { ix, iy };
      }
    }
  }
  return best;
}

/**
 * The shortest route along the roads from `from` to `to`: the intersections on the
 * way, then the destination itself. Breadth-first search on the intersection grid.
 */
export function routeBetween(from, to) {
  const start = nearestIntersection(from.x, from.y);
  const goal = nearestIntersection(to.x, to.y);
  const key = (ix, iy) => `${ix},${iy}`;
  const prev = new Map();
  const queue = [start];
  prev.set(key(start.ix, start.iy), null);
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.ix === goal.ix && cur.iy === goal.iy) break;
    for (const [nix, niy] of [[cur.ix + 1, cur.iy], [cur.ix - 1, cur.iy], [cur.ix, cur.iy + 1], [cur.ix, cur.iy - 1]]) {
      if (nix < 0 || nix >= ROADS_X.length || niy < 0 || niy >= ROADS_Y.length) continue;
      if (prev.has(key(nix, niy))) continue;
      prev.set(key(nix, niy), cur);
      queue.push({ ix: nix, iy: niy });
    }
  }
  if (!prev.has(key(goal.ix, goal.iy))) return [{ x: to.x, y: to.y }];
  const path = [];
  let cur = goal;
  while (cur) {
    path.unshift({ x: ROADS_X[cur.ix], y: ROADS_Y[cur.iy] });
    cur = prev.get(key(cur.ix, cur.iy));
  }
  path.push({ x: to.x, y: to.y });
  return path;
}

/** A random point on a sidewalk, for a pedestrian to stand on. */
export function randomSidewalkPoint(rng) {
  const p = randomRoadPoint(rng);
  const off = ROAD_W / 2 + 26;
  if (rng.chance(0.5)) p.x += rng.chance(0.5) ? off : -off;
  else p.y += rng.chance(0.5) ? off : -off;
  p.x = clamp(p.x, 40, WORLD.width - 40);
  p.y = clamp(p.y, 40, BEACH_Y - 40);
  return p;
}

/**
 * Build the city from a seeded random source. Returns the buildings, the trees, the
 * park and the beach, and the places the story happens (the docks, the cafe, the
 * hideouts and the promenade).
 */
export function createCity(rng) {
  const buildings = [];
  const trees = [];
  const half = ROAD_W / 2 + 14;
  for (let ix = 0; ix < ROADS_X.length - 1; ix += 1) {
    for (let iy = 0; iy < ROADS_Y.length - 1; iy += 1) {
      const x0 = ROADS_X[ix] + half;
      const x1 = ROADS_X[ix + 1] - half;
      const y0 = ROADS_Y[iy] + half;
      const y1 = ROADS_Y[iy + 1] - half;
      if (y0 >= BEACH_Y) continue;
      // The park block stays open: lawn and trees, no buildings.
      if (x0 >= PARK.x0 && x1 <= PARK.x1 && y0 >= PARK.y0 && y1 <= PARK.y1) {
        for (let t = 0; t < 14; t += 1) {
          trees.push({ x: rng.range(x0 + 20, x1 - 20), y: rng.range(y0 + 20, y1 - 20), r: rng.range(9, 15) });
        }
        continue;
      }
      const count = rng.int(1, 3);
      for (let b = 0; b < count; b += 1) {
        const w = rng.range(90, Math.min(210, x1 - x0 - 20));
        const h = rng.range(80, Math.min(190, y1 - y0 - 20));
        const x = rng.range(x0 + 8, x1 - w - 8);
        const y = rng.range(y0 + 8, y1 - h - 8);
        let overlaps = false;
        for (const other of buildings) {
          if (x < other.x + other.w + 16 && x + w + 16 > other.x && y < other.y + other.h + 16 && y + h + 16 > other.y) {
            overlaps = true;
            break;
          }
        }
        if (!overlaps) buildings.push({ x, y, w, h, roof: rng.pick(ROOFS) });
      }
      if (rng.chance(0.5)) {
        trees.push({ x: rng.range(x0 + 10, x1 - 10), y: rng.range(y0 + 10, y1 - 10), r: rng.range(8, 13) });
      }
    }
  }
  // Palms along the beach promenade.
  for (let x = 180; x < WORLD.width - 100; x += 170) {
    trees.push({ x: x + rng.range(-30, 30), y: BEACH_Y - 34, r: 12, palm: true });
  }
  return {
    buildings,
    trees,
    park: PARK,
    places: {
      docks: { x: 3250, y: 2200, label: 'Docks' },
      cafe: { x: 750, y: 650, label: "Rosa's Cafe" },
      hideoutSouth: { x: 1750, y: 2200, label: 'South Hideout' },
      hideoutNorth: { x: 250, y: 250, label: 'North Hideout' },
      promenade: { x: 1750, y: 2320, label: 'Promenade' },
      plaza: { x: 1250, y: 1450, label: 'Central Plaza' },
    },
  };
}
