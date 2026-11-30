// Emberwild tuning constants: world size, the day clock, build costs and food values.
// Everything the other modules need to agree on lives here, so balancing is one file.

export const TILE = 48;
export const WORLD_COLS = 44;
export const WORLD_ROWS = 32;
export const WORLD_WIDTH = WORLD_COLS * TILE;
export const WORLD_HEIGHT = WORLD_ROWS * TILE;

/** Seconds one full day-night cycle lasts; night is the dangerous third of it. */
export const DAY_SECONDS = 260;

export const PLAYER_SPEED = 172;
export const PLAYER_RADIUS = 14;
export const INTERACT_RANGE = 64;
export const ACTION_COOLDOWN = 0.27;

/** How far a campfire's protective glow reaches, in pixels. Wolves will not cross it. */
export const CAMPFIRE_LIGHT = 185;
export const CAMPFIRE_FUEL_SECONDS = 150;

export const BUILD_COSTS = {
  campfire: { wood: 5 },
  wall: { wood: 2 },
  axe: { wood: 2, stone: 3 },
};

export const FOOD_VALUES = {
  cookedmeat: { hunger: 45, health: 12, label: 'Cooked meat' },
  rawmeat: { hunger: 16, health: 0, label: 'Raw meat' },
  berry: { hunger: 12, health: 3, label: 'Emberberries' },
};

/** The order the eat key prefers food in: the best meal first. */
export const FOOD_ORDER = ['cookedmeat', 'berry', 'rawmeat'];

export const ITEM_LABELS = {
  wood: 'Wood',
  stone: 'Stone',
  berry: 'Emberberries',
  rawmeat: 'Raw meat',
  cookedmeat: 'Cooked meat',
};

/** Cycle keyframes for how dark the world is: [time of day, darkness 0..1]. */
export const DARKNESS_KEYS = [
  [0.0, 0.3],
  [0.07, 0.0],
  [0.44, 0.02],
  [0.55, 0.72],
  [0.72, 0.85],
  [0.9, 0.78],
  [0.97, 0.3],
  [1.0, 0.3],
];
