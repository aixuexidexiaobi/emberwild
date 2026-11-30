// The staged scenes behind ?demo=day|dusk|night|dawn&seed=N, used to take the game's
// screenshots. A scene is not a picture: it arranges a real, running game — a built camp,
// a stocked inventory, wolves placed at the firelight's edge — and lets the simulation
// play on from there, so every screenshot is an honest frame of the game itself.

import { CAMPFIRE_LIGHT, TILE } from './config.js';
import { makeRabbit, makeWolf } from './creatures.js';

function buildCamp(game, wallTiles) {
  const world = game.world;
  const sc = Math.floor(world.spawn.x / TILE);
  const sr = Math.floor(world.spawn.y / TILE);
  world.addStructure('campfire', world.spawn.x, world.spawn.y);
  for (const [dc, dr] of wallTiles) {
    world.addStructure('wall', (sc + dc) * TILE + TILE / 2, (sr + dr) * TILE + TILE / 2);
  }
  return world.campfires()[0];
}

const CAMP_WALLS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0]];

export function stageScene(name, game) {
  const world = game.world;
  const player = game.player;
  const spawn = world.spawn;
  game.creatures.length = 0;
  game.pickups.length = 0;

  if (name === 'dusk') {
    const fire = buildCamp(game, CAMP_WALLS);
    game.clock.t = 0.505;
    game.clock.lastPhase = 'dusk';
    player.x = fire.x + 34;
    player.y = fire.y + 30;
    player.faceX = -1;
    player.hasAxe = true;
    player.inventory = { wood: 6, stone: 4, berry: 3, rawmeat: 1, cookedmeat: 1 };
    game.creatures.push(makeWolf(fire.x + CAMPFIRE_LIGHT + 120, fire.y - 60, 1));
    game.creatures.push(makeRabbit(spawn.x - 260, spawn.y + 170));
    return 'Dusk — night is coming. Stay by the fire.';
  }

  if (name === 'night') {
    const fire = buildCamp(game, CAMP_WALLS);
    game.clock.t = 0.68;
    game.clock.lastPhase = 'night';
    player.x = fire.x + 26;
    player.y = fire.y + 24;
    player.faceX = 1;
    player.hasAxe = true;
    player.health = 76;
    player.hunger = 43;
    player.inventory = { wood: 4, stone: 2, berry: 1, rawmeat: 0, cookedmeat: 1 };
    for (const angle of [-0.5, 0.7, 2.4]) {
      const wolf = makeWolf(
        fire.x + Math.cos(angle) * (CAMPFIRE_LIGHT + 22),
        fire.y + Math.sin(angle) * (CAMPFIRE_LIGHT + 22),
        1,
      );
      wolf.paceAngle = angle + 0.4;
      game.creatures.push(wolf);
    }
    return 'Night 1 — the wolves are hungry';
  }

  if (name === 'dawn') {
    const fire = buildCamp(game, [...CAMP_WALLS, [-1, 1], [1, 1], [0, 2]]);
    game.clock.t = 0.03;
    game.clock.day = 2;
    game.clock.lastPhase = 'dawn';
    player.x = fire.x - 30;
    player.y = fire.y + 28;
    player.faceX = 1;
    player.hasAxe = true;
    player.health = 92;
    player.hunger = 68;
    player.inventory = { wood: 9, stone: 6, berry: 4, rawmeat: 2, cookedmeat: 2 };
    game.stats.built = 9;
    game.stats.gathered = 26;
    game.stats.cooked = 2;
    game.stats.kills = 2;
    game.pickups.push({ item: 'rawmeat', x: fire.x + 120, y: fire.y + 66, bob: 1.2 });
    game.creatures.push(makeRabbit(spawn.x + 230, spawn.y - 150));
    game.creatures.push(makeRabbit(spawn.x - 190, spawn.y - 210));
    return 'Day 2 — you survived the night';
  }

  // 'day' (and the default): mid-morning, mid-chop, the valley at its friendliest.
  game.clock.t = 0.16;
  let tree = null;
  let treeDist = 520;
  for (const node of world.nodes) {
    if (node.type !== 'pine') continue;
    // Pick a pine with open ground around it, so the survivor reads clearly beside it.
    const crowded = world.nodes.some((other) => other !== node && Math.hypot(other.x - node.x, other.y - node.y) < 105);
    if (crowded) continue;
    const d = Math.hypot(node.x - spawn.x, node.y - spawn.y);
    if (d < treeDist) { tree = node; treeDist = d; }
  }
  if (tree !== null) {
    player.x = tree.x - 50;
    player.y = tree.y + 27;
    player.faceX = 1;
    player.swingT = 0.18;
    tree.hp = tree.maxHp - 1;
    tree.shakeT = 0.2;
    game.floaters.push({ x: tree.x, y: tree.y - 66, text: '+1 Wood', color: '#ffd76a', t: 0.35, life: 1.4 });
  }
  player.inventory = { wood: 3, stone: 1, berry: 2, rawmeat: 0, cookedmeat: 0 };
  game.stats.gathered = 5;
  game.creatures.push(makeRabbit(spawn.x + 170, spawn.y - 110));
  game.creatures.push(makeRabbit(spawn.x - 250, spawn.y + 150));
  return 'Day 1 — gather wood before dark';
}
