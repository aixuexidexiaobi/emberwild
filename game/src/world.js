// The valley: terrain tiles, the pond, resource nodes (pines, oaks, rocks, berry bushes),
// the structures the player builds, and the collision rules everything moves by. The world
// is generated from a seed, so a seed always grows the same valley.

import { TILE, WORLD_COLS, WORLD_ROWS, WORLD_WIDTH, WORLD_HEIGHT } from './config.js';
import { makeRng, rngInt, rngRange } from './random.js';

export const NODE_PINE = 'pine';
export const NODE_OAK = 'oak';
export const NODE_ROCK = 'rock';
export const NODE_BUSH = 'bush';

export const NODE_STATS = {
  pine: { hp: 3, solid: true, label: 'Pine', verb: 'Chop' },
  oak: { hp: 4, solid: true, label: 'Oak', verb: 'Chop' },
  rock: { hp: 3, solid: true, label: 'Boulder', verb: 'Mine' },
  bush: { hp: 1, solid: false, label: 'Emberberry bush', verb: 'Pick' },
};

/** What one finished node pays out, rolled when it falls. */
export const NODE_YIELDS = {
  pine: { wood: 3 },
  oak: { wood: 4 },
  rock: { stone: 3 },
  bush: { berry: 2 },
};

export class World {
  constructor(seed) {
    this.seed = seed;
    this.tiles = [];
    this.nodes = [];
    this.structures = [];
    this.decor = [];
    this.spawn = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };
    this.generate(seed);
  }

  generate(seed) {
    const rng = makeRng(seed * 7919 + 13);
    // Start all grass, with two-tone variation and a few worn dirt patches.
    for (let row = 0; row < WORLD_ROWS; row += 1) {
      const line = [];
      for (let col = 0; col < WORLD_COLS; col += 1) line.push({ kind: 'grass', shade: rngInt(rng, 0, 3) });
      this.tiles.push(line);
    }
    const blob = (cx, cy, radius, kind) => {
      for (let row = Math.max(0, cy - radius); row <= Math.min(WORLD_ROWS - 1, cy + radius); row += 1) {
        for (let col = Math.max(0, cx - radius); col <= Math.min(WORLD_COLS - 1, cx + radius); col += 1) {
          const d = Math.hypot(col - cx, row - cy) + rngRange(rng, -0.4, 0.4);
          if (d <= radius) this.tiles[row][col] = { kind, shade: rngInt(rng, 0, 2) };
        }
      }
    };
    for (let i = 0; i < 7; i += 1) blob(rngInt(rng, 2, WORLD_COLS - 3), rngInt(rng, 2, WORLD_ROWS - 3), rngInt(rng, 1, 3), 'dirt');
    // A pond in one corner quadrant, ringed with sand.
    const pondCol = rngInt(rng, 6, 12) + (rng() < 0.5 ? 0 : WORLD_COLS - 24);
    const pondRow = rngInt(rng, 5, WORLD_ROWS - 10);
    blob(pondCol, pondRow, 3, 'water');
    blob(pondCol + 2, pondRow + 1, 2, 'water');
    for (let row = 1; row < WORLD_ROWS - 1; row += 1) {
      for (let col = 1; col < WORLD_COLS - 1; col += 1) {
        if (this.tiles[row][col].kind === 'water') continue;
        const nearWater = [this.tiles[row - 1][col], this.tiles[row + 1][col], this.tiles[row][col - 1], this.tiles[row][col + 1]]
          .some((t) => t.kind === 'water');
        if (nearWater) this.tiles[row][col] = { kind: 'sand', shade: rngInt(rng, 0, 2) };
      }
    }
    // The spawn clearing sits at the valley centre; keep it free of nodes.
    const clearRadius = TILE * 3.2;
    const farFromSpawn = (x, y) => Math.hypot(x - this.spawn.x, y - this.spawn.y) > clearRadius;
    const scatter = (type, count) => {
      let placed = 0;
      let guard = 0;
      while (placed < count && guard < count * 60) {
        guard += 1;
        const x = rngRange(rng, TILE, WORLD_WIDTH - TILE);
        const y = rngRange(rng, TILE, WORLD_HEIGHT - TILE);
        const tile = this.tileAt(x, y);
        if (tile === null || tile.kind === 'water') continue;
        if (type !== NODE_ROCK && tile.kind === 'sand') continue;
        if (!farFromSpawn(x, y)) continue;
        if (this.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < TILE * 1.15)) continue;
        this.nodes.push({
          type, x, y,
          hp: NODE_STATS[type].hp, maxHp: NODE_STATS[type].hp,
          shakeT: 0, hasBerries: type === NODE_BUSH, regrowT: 0,
          sway: rngRange(rng, 0, Math.PI * 2),
        });
        placed += 1;
      }
    };
    scatter(NODE_PINE, 64);
    scatter(NODE_OAK, 30);
    scatter(NODE_ROCK, 30);
    scatter(NODE_BUSH, 34);
    // Decoration: grass tufts and little emberflowers on grass tiles.
    for (let i = 0; i < 420; i += 1) {
      const x = rngRange(rng, 8, WORLD_WIDTH - 8);
      const y = rngRange(rng, 8, WORLD_HEIGHT - 8);
      const tile = this.tileAt(x, y);
      if (tile === null || tile.kind !== 'grass') continue;
      this.decor.push({ x, y, kind: rng() < 0.24 ? 'flower' : 'tuft', sway: rngRange(rng, 0, Math.PI * 2) });
    }
  }

  tileAt(x, y) {
    const col = Math.floor(x / TILE);
    const row = Math.floor(y / TILE);
    if (col < 0 || row < 0 || col >= WORLD_COLS || row >= WORLD_ROWS) return null;
    return this.tiles[row][col];
  }

  isWaterAt(x, y) {
    const tile = this.tileAt(x, y);
    return tile !== null && tile.kind === 'water';
  }

  /** The live node nearest to a point within range, or null. Bushes without berries still count for the prompt. */
  nearestNode(x, y, range) {
    let best = null;
    let bestDist = range;
    for (const node of this.nodes) {
      if (node.hp <= 0) continue;
      const d = Math.hypot(node.x - x, node.y - y);
      if (d < bestDist) {
        best = node;
        bestDist = d;
      }
    }
    return best;
  }

  /** Place a built structure on the tile containing (x, y); returns it, or null if the tile is unusable. */
  addStructure(type, x, y) {
    const col = Math.floor(x / TILE);
    const row = Math.floor(y / TILE);
    if (col < 1 || row < 1 || col >= WORLD_COLS - 1 || row >= WORLD_ROWS - 1) return null;
    const cx = col * TILE + TILE / 2;
    const cy = row * TILE + TILE / 2;
    const tile = this.tiles[row][col];
    if (tile.kind === 'water') return null;
    if (this.structures.some((s) => s.col === col && s.row === row)) return null;
    if (this.nodes.some((n) => n.hp > 0 && Math.floor(n.x / TILE) === col && Math.floor(n.y / TILE) === row)) return null;
    const structure = {
      type, col, row, x: cx, y: cy,
      hp: type === 'wall' ? 6 : 9999, maxHp: type === 'wall' ? 6 : 9999,
      fuel: type === 'campfire' ? 1 : 0, flicker: Math.random() * Math.PI * 2,
    };
    this.structures.push(structure);
    return structure;
  }

  structureAt(col, row) {
    return this.structures.find((s) => s.col === col && s.row === row) ?? null;
  }

  campfires() {
    return this.structures.filter((s) => s.type === 'campfire');
  }

  /** True when the point stands inside any campfire's glow. */
  inFirelight(x, y, lightRadius) {
    return this.campfires().some((fire) => Math.hypot(fire.x - x, fire.y - y) < lightRadius);
  }
}

/**
 * Move a circle through the world, sliding along whatever blocks it: water, solid nodes,
 * walls and the world edge. Returns the new position. Shared by the player and creatures.
 */
export function moveWithCollision(world, entity, dx, dy) {
  const radius = entity.r;
  let nx = clamp(entity.x + dx, radius, WORLD_WIDTH - radius);
  let ny = clamp(entity.y + dy, radius, WORLD_HEIGHT - radius);
  if (world.isWaterAt(nx, entity.y) || hitsSolid(world, nx, entity.y, radius)) nx = entity.x;
  if (world.isWaterAt(entity.x, ny) || hitsSolid(world, entity.x, ny, radius)) ny = entity.y;
  if (world.isWaterAt(nx, ny) || hitsSolid(world, nx, ny, radius)) {
    nx = entity.x;
    ny = entity.y;
  }
  entity.x = nx;
  entity.y = ny;
}

function hitsSolid(world, x, y, radius) {
  for (const node of world.nodes) {
    if (node.hp <= 0 || !NODE_STATS[node.type].solid) continue;
    if (Math.abs(node.x - x) < radius + 13 && Math.abs(node.y - y) < radius + 13) return true;
  }
  for (const s of world.structures) {
    if (s.type !== 'wall') continue;
    if (Math.abs(s.x - x) < radius + TILE / 2 - 4 && Math.abs(s.y - y) < radius + 12) return true;
  }
  return false;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
