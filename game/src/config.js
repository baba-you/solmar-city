// Every tuning number and colour in one place. The camera shows a 1280x720 window
// onto a 3600x2600 city; nothing below depends on the browser window's size.

export const WORLD = { width: 3600, height: 2600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The logical window the renderer paints. */
export const VIEW = { width: 1280, height: 720 };

/** Roads: vertical lines at these x, horizontal lines at these y, each ROAD_W wide. */
export const ROAD_W = 96;
export const ROADS_X = [250, 750, 1250, 1750, 2250, 2750, 3250];
export const ROADS_Y = [250, 650, 1050, 1450, 1850, 2200];

/** The beach strip and the water line along the south edge of the city. */
export const BEACH_Y = 2350;
export const WATER_Y = 2500;

export const PLAYER = {
  radius: 13,
  walkSpeed: 235,
  health: 100,
};

export const CAR = {
  accel: 430,
  brake: 780,
  reverseAccel: 320,
  maxSpeed: 560,
  maxReverse: 170,
  turnRate: 2.7,
  radius: 18,
};

export const TRAFFIC = {
  cars: 14,
  peds: 26,
  carSpeed: 150,
  carSpeedJitter: 45,
  pedSpeed: 55,
  pedFleeSpeed: 175,
};

export const POLICE = {
  maxCars: 5,
  chaseSpeed: 540,
  ramDamage: 9,
  ramCooldown: 0.9,
  spawnDistance: 850,
};

export const WANTED = {
  stealCar: 1,
  hitPed: 2,
  shoot: 1,
  punchPed: 1,
  killPed: 1,
  disablePolice: 1,
  /** Seconds with no new crime before the heat starts to cool. */
  quietSeconds: 10,
  /** Seconds of quiet per star lost, while no police car is close. */
  decaySeconds: 7,
  /** A police car closer than this keeps the heat from cooling. */
  policeNear: 650,
};

export const COMBAT = {
  bulletSpeed: 900,
  bulletRange: 620,
  fireDelay: 0.22,
  bulletDamage: 1,
  punchRange: 42,
  punchDamage: 1,
  punchDelay: 0.45,
};

export const PALETTE = {
  grass: '#79a95b',
  grassDark: '#6b9a4e',
  park: '#5d9c46',
  sand: '#e3cd96',
  water: '#2f7fc4',
  waterDeep: '#2568a8',
  sidewalk: '#b9b3a4',
  road: '#3d4148',
  roadLine: '#e8d44d',
  buildingRoof: '#c96f4a',
  buildingWall: '#8a7f74',
  text: '#f4f1e6',
  muted: '#cfc9b8',
  panel: 'rgba(12, 16, 24, 0.72)',
  star: '#ffd94d',
  cash: '#7ee081',
  danger: '#ff5a4e',
  marker: '#ffd94d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the save (cash, story progress) is kept between visits (this browser only). */
export const SAVE_KEY = 'solmar-city.save.v1';
