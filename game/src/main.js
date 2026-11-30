// Emberwild's game loop and rules: it wires the world, the survivor, the creatures, the
// clock, the renderer and the HUD together, and it owns the verbs of play — gathering,
// fighting, cooking, eating, building and crafting — plus the turning points of the day:
// dusk's warning, the wolves that arrive with night, and the relief of surviving to dawn.

import {
  ACTION_COOLDOWN, BUILD_COSTS, CAMPFIRE_FUEL_SECONDS, FOOD_VALUES,
  INTERACT_RANGE, ITEM_LABELS, PLAYER_SPEED, TILE, WORLD_HEIGHT, WORLD_WIDTH,
} from './config.js';
import { DayClock } from './daynight.js';
import { World, NODE_STATS, NODE_YIELDS, moveWithCollision, clamp } from './world.js';
import {
  createPlayer, addItem, itemCount, canAfford, payCost, eatBestFood, updateNeeds, damagePlayer,
} from './player.js';
import {
  makeRabbit, makeWolf, updateRabbit, updateWolf, wolvesForNight, seedCreatureRng, CREATURE_WOLF,
} from './creatures.js';
import { Renderer } from './render.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { stageScene } from './scenes.js';
import { makeRng, rngRange } from './random.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const hud = new Hud();
const input = new Input(canvas);
const sfx = new Sfx();

const params = new URLSearchParams(window.location.search);
const startSeed = Number.parseInt(params.get('seed') ?? '7', 10) || 7;
const demoName = params.get('demo');

let game = createGame(startSeed);
// A read-only window handle on the running game, for local play-testing and debugging.
Object.defineProperty(window, '__emberwild', { get: () => game });
if (demoName !== null) {
  game.mode = 'play';
  hud.hideTitle();
  hud.banner(stageScene(demoName, game), true);
} else {
  hud.showTitle();
}

document.getElementById('start-btn').addEventListener('click', () => {
  sfx.unlock();
  startPlay();
});
document.getElementById('restart-btn').addEventListener('click', () => {
  sfx.unlock();
  restart();
});
window.addEventListener('keydown', (event) => {
  if (game.mode === 'title' && (event.code === 'Enter' || event.code === 'Space')) startPlay();
  else if (game.mode === 'dead' && (event.code === 'KeyR' || event.code === 'Enter')) restart();
});
window.addEventListener('resize', fitCanvas);
fitCanvas();

function fitCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}

function createGame(seed) {
  const world = new World(seed);
  seedCreatureRng(seed);
  const player = createPlayer(world.spawn.x, world.spawn.y + 46);
  const rng = makeRng(seed * 131 + 5);
  const fresh = {
    seed, world, player,
    clock: new DayClock(),
    creatures: [], pickups: [], particles: [], floaters: [], clouds: [], fireflies: [],
    camera: { x: player.x - canvas.width / 2, y: player.y - canvas.height / 2 },
    elapsed: 0, mode: 'title', buildSel: null, ghost: null, prompt: '',
    score: 0, stats: { gathered: 0, built: 0, cooked: 0, kills: 0, eaten: 0 },
    rabbitTimer: 3, deathShown: false,
  };
  for (let i = 0; i < 4; i += 1) {
    const spot = randomGrassPoint(fresh, rng, 190);
    if (spot !== null) fresh.creatures.push(makeRabbit(spot.x, spot.y));
  }
  for (let i = 0; i < 6; i += 1) {
    fresh.clouds.push({ x: rngRange(rng, 0, WORLD_WIDTH), y: rngRange(rng, 0, WORLD_HEIGHT), r: rngRange(rng, 120, 260), vx: rngRange(rng, 5, 11) });
  }
  for (let i = 0; i < 26; i += 1) {
    fresh.fireflies.push({ x: rngRange(rng, 40, WORLD_WIDTH - 40), y: rngRange(rng, 40, WORLD_HEIGHT - 40), phase: rngRange(rng, 0, 6.28) });
  }
  return fresh;
}

function randomGrassPoint(state, rng, minPlayerDist) {
  for (let tries = 0; tries < 40; tries += 1) {
    const x = rngRange(rng, TILE, WORLD_WIDTH - TILE);
    const y = rngRange(rng, TILE, WORLD_HEIGHT - TILE);
    const tile = state.world.tileAt(x, y);
    if (tile === null || tile.kind === 'water') continue;
    if (Math.hypot(x - state.player.x, y - state.player.y) < minPlayerDist) continue;
    return { x, y };
  }
  return null;
}

function startPlay() {
  if (game.mode !== 'title') return;
  game.mode = 'play';
  hud.hideTitle();
  hud.banner('Day 1 — gather wood before dark');
}

function restart() {
  const seed = game.seed + 1;
  game = createGame(seed);
  game.mode = 'play';
  hud.hideDeath();
  hud.hideTitle();
  hud.banner('Day 1 — gather wood before dark');
}

// ---- the verbs of play -------------------------------------------------------

function doAction() {
  const player = game.player;
  const world = game.world;
  if (player.actionCd > 0 || player.dead) return;
  player.actionCd = ACTION_COOLDOWN;
  player.swingT = 0.32;

  // A creature in reach is fought first: it is the urgent problem.
  let creature = null;
  let creatureDist = 58;
  for (const c of game.creatures) {
    const d = Math.hypot(c.x - player.x, c.y - player.y);
    if (d < creatureDist) { creature = c; creatureDist = d; }
  }
  if (creature !== null) {
    hitCreature(creature);
    return;
  }

  const node = world.nearestNode(player.x, player.y, INTERACT_RANGE);
  if (node !== null) {
    hitNode(node);
    return;
  }

  const fire = world.campfires().find((f) => Math.hypot(f.x - player.x, f.y - player.y) < 82);
  if (fire !== undefined) {
    if (itemCount(player, 'rawmeat') > 0) {
      player.inventory.rawmeat -= 1;
      addItem(player, 'cookedmeat', 1);
      game.stats.cooked += 1;
      sfx.cook();
      burst(fire.x, fire.y - 16, '#e8e4da', 6, 26, 0.7, 3, -30);
      addFloater(fire.x, fire.y - 44, '+1 Cooked meat', '#ffd76a');
    } else if (fire.fuel < 0.55 && itemCount(player, 'wood') > 0) {
      player.inventory.wood -= 1;
      fire.fuel = 1;
      sfx.place();
      addFloater(fire.x, fire.y - 44, 'The fire roars back up', '#ffb347');
    }
  }
}

function hitCreature(creature) {
  const player = game.player;
  creature.hp -= player.hasAxe ? 2 : 1;
  creature.hurtT = 0.55;
  const away = Math.atan2(creature.y - player.y, creature.x - player.x);
  moveWithCollision(game.world, creature, Math.cos(away) * 16, Math.sin(away) * 16);
  sfx.wolfHit();
  burst(creature.x, creature.y - 8, creature.kind === CREATURE_WOLF ? '#8d99a6' : '#e8e4da', 6, 60, 0.4, 3, 60);
  if (creature.hp <= 0) {
    game.creatures.splice(game.creatures.indexOf(creature), 1);
    game.stats.kills += 1;
    game.pickups.push({ item: 'rawmeat', x: creature.x, y: creature.y, bob: Math.random() * 6 });
    addFloater(creature.x, creature.y - 26, creature.kind === CREATURE_WOLF ? 'Wolf down!' : 'Caught it!', '#ffd76a');
  }
}

function hitNode(node) {
  const player = game.player;
  if (node.type === 'bush') {
    if (node.hasBerries) {
      node.hasBerries = false;
      node.regrowT = 45;
      addItem(player, 'berry', NODE_YIELDS.bush.berry);
      game.stats.gathered += NODE_YIELDS.bush.berry;
      sfx.pickup();
      burst(node.x, node.y - 10, '#ff5d47', 7, 55, 0.5, 3, 70);
      addFloater(node.x, node.y - 40, '+2 Emberberries', '#ff9d8a');
    } else {
      addFloater(node.x, node.y - 40, 'Still regrowing…', '#cfd4c8');
    }
    return;
  }
  const damage = player.hasAxe && node.type !== 'rock' ? 2 : 1;
  node.hp -= damage;
  node.shakeT = 0.28;
  if (node.type === 'rock') {
    sfx.mine();
    burst(node.x, node.y - 10, '#9aa1a9', 6, 65, 0.45, 3, 90);
  } else {
    sfx.chop();
    burst(node.x, node.y - 16, '#a97c46', 6, 65, 0.45, 3, 90);
  }
  if (node.hp <= 0) {
    const yields = NODE_YIELDS[node.type];
    for (const [item, count] of Object.entries(yields)) {
      addItem(player, item, count);
      game.stats.gathered += count;
      addFloater(node.x, node.y - 52, `+${count} ${ITEM_LABELS[item]}`, '#ffd76a');
    }
    sfx.pickup();
  }
}

function tryEat() {
  const eaten = eatBestFood(game.player);
  if (eaten !== null) {
    game.stats.eaten += 1;
    sfx.eat();
    addFloater(game.player.x, game.player.y - 40, `+${FOOD_VALUES[eaten].hunger} food`, '#b7f0a0');
  } else if (game.player.hunger >= 99.5) {
    hud.toast('You are full');
  } else {
    hud.toast('Nothing to eat — pick berries or hunt a rabbit');
  }
}

function tryCraftAxe() {
  const player = game.player;
  if (player.hasAxe) {
    hud.toast('You already carry a stone axe');
    return;
  }
  if (!canAfford(player, BUILD_COSTS.axe)) {
    hud.toast('A stone axe needs 2 wood and 3 stone');
    return;
  }
  payCost(player, BUILD_COSTS.axe);
  player.hasAxe = true;
  game.stats.built += 1;
  sfx.craft();
  addFloater(player.x, player.y - 44, 'Crafted: Stone Axe', '#ffd76a');
}

function canPlaceAt(x, y) {
  const world = game.world;
  const col = Math.floor(x / TILE);
  const row = Math.floor(y / TILE);
  if (col < 1 || row < 1 || col >= 43 || row >= 31) return false;
  if (world.tiles[row][col].kind === 'water') return false;
  if (world.structureAt(col, row) !== null) return false;
  if (world.nodes.some((n) => n.hp > 0 && Math.floor(n.x / TILE) === col && Math.floor(n.y / TILE) === row)) return false;
  return true;
}

function tryPlace() {
  if (game.ghost === null || !game.ghost.valid) return;
  const kind = game.buildSel;
  const cost = BUILD_COSTS[kind];
  if (!canAfford(game.player, cost)) {
    hud.toast(`Not enough ${Object.keys(cost).join(' and ')} for a ${kind}`);
    return;
  }
  const placed = game.world.addStructure(kind, game.ghost.col * TILE + TILE / 2, game.ghost.row * TILE + TILE / 2);
  if (placed === null) return;
  payCost(game.player, cost);
  game.stats.built += 1;
  sfx.place();
  burst(placed.x, placed.y, '#c9a86a', 8, 55, 0.5, 3, 80);
  addFloater(placed.x, placed.y - 40, kind === 'campfire' ? 'Firelight keeps wolves back' : 'Wall raised', '#ffd76a');
  if (kind === 'campfire') game.buildSel = null;
}

// ---- the day's turning points -------------------------------------------------

function spawnNightWolves() {
  const world = game.world;
  const player = game.player;
  const count = wolvesForNight(game.clock.day);
  const rng = makeRng(game.seed * 977 + game.clock.day * 131);
  for (let i = 0; i < count; i += 1) {
    for (let tries = 0; tries < 24; tries += 1) {
      const angle = rngRange(rng, 0, Math.PI * 2);
      const x = clamp(player.x + Math.cos(angle) * 580, TILE, WORLD_WIDTH - TILE);
      const y = clamp(player.y + Math.sin(angle) * 580, TILE, WORLD_HEIGHT - TILE);
      if (world.isWaterAt(x, y)) continue;
      game.creatures.push(makeWolf(x, y, game.clock.day));
      break;
    }
  }
}

function onPhaseChange(event) {
  if (event === 'dusk') {
    hud.banner('Dusk — build a fire before dark');
  } else if (event === 'night') {
    spawnNightWolves();
    sfx.howl();
    hud.banner(`Night ${game.clock.day} — the wolves are hunting`);
  } else if (event === 'survived') {
    game.creatures = game.creatures.filter((c) => c.kind !== CREATURE_WOLF);
    sfx.dawnChime();
    hud.banner(`Day ${game.clock.day} — you survived the night`);
  }
}

// ---- per-frame update -----------------------------------------------------------

function burst(x, y, color, count, speed, life, size, gravity) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.65);
    game.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 18,
      t: 0, life: life * (0.6 + Math.random() * 0.7), color, size, gravity,
    });
  }
}

function addFloater(x, y, text, color) {
  game.floaters.push({ x, y, text, color, t: 0, life: 1.35 });
}

function computeScore() {
  const s = game.stats;
  return s.gathered * 2 + s.built * 15 + s.cooked * 5 + s.kills * 20 + (game.clock.day - 1) * 100;
}

function computePrompt() {
  const player = game.player;
  const world = game.world;
  if (game.buildSel !== null) {
    const name = game.buildSel === 'campfire' ? 'Campfire' : 'Log Wall';
    const afford = canAfford(player, BUILD_COSTS[game.buildSel]);
    return afford ? `Placing: ${name} — click to build · right-click to cancel` : `Not enough wood for a ${name} — right-click to cancel`;
  }
  const wolf = game.creatures.find((c) => c.kind === CREATURE_WOLF && Math.hypot(c.x - player.x, c.y - player.y) < 72);
  if (wolf !== undefined) return 'E — Fight the wolf!';
  const node = world.nearestNode(player.x, player.y, INTERACT_RANGE);
  if (node !== null) {
    if (node.type === 'bush') return node.hasBerries ? 'E — Pick emberberries' : 'This bush is bare';
    return `E — ${NODE_STATS[node.type].verb} the ${NODE_STATS[node.type].label.toLowerCase()}`;
  }
  const fire = world.campfires().find((f) => Math.hypot(f.x - player.x, f.y - player.y) < 82);
  if (fire !== undefined) {
    if (itemCount(player, 'rawmeat') > 0) return 'E — Cook raw meat at the fire';
    if (fire.fuel < 0.55 && itemCount(player, 'wood') > 0) return 'E — Feed wood to the fire';
    return 'The firelight keeps you safe';
  }
  if (player.hunger < 82 && (itemCount(player, 'cookedmeat') + itemCount(player, 'berry') + itemCount(player, 'rawmeat')) > 0) {
    return 'F — Eat something';
  }
  return '';
}

function updatePlay(dt) {
  const player = game.player;
  const world = game.world;
  const events = input.drain();
  if (events.any > 0) sfx.unlock();

  const phaseEvent = game.clock.update(dt);
  if (phaseEvent !== null) onPhaseChange(phaseEvent);

  // Movement.
  const move = input.moveVector();
  player.moving = move.x !== 0 || move.y !== 0;
  if (player.moving) {
    player.walkPhase += dt * 11;
    if (move.x !== 0) player.faceX = move.x > 0 ? 1 : -1;
    player.faceY = move.y;
    moveWithCollision(world, player, move.x * PLAYER_SPEED * dt, move.y * PLAYER_SPEED * dt);
  }
  if (player.swingT > 0) player.swingT -= dt;
  if (player.hurtT > 0) player.hurtT -= dt;
  if (player.actionCd > 0) player.actionCd -= dt;

  // One-shot inputs.
  for (let i = 0; i < events.actions; i += 1) {
    if (game.buildSel === null) doAction();
  }
  for (let i = 0; i < events.eats; i += 1) tryEat();
  for (const key of events.buildKeys) {
    if (key === 'axe') tryCraftAxe();
    else game.buildSel = game.buildSel === key ? null : key;
  }
  for (const click of events.clicks) {
    if (game.buildSel !== null) tryPlace();
    else doAction();
  }
  if (events.cancels > 0) game.buildSel = null;

  // Build ghost follows the mouse.
  if (game.buildSel === 'campfire' || game.buildSel === 'wall') {
    const worldX = input.mouseX + game.camera.x;
    const worldY = input.mouseY + game.camera.y;
    const col = Math.floor(worldX / TILE);
    const row = Math.floor(worldY / TILE);
    game.ghost = { col, row, valid: canPlaceAt(worldX, worldY) };
  } else {
    game.ghost = null;
  }

  // Nodes recover and stop shaking.
  for (const node of world.nodes) {
    if (node.shakeT > 0) node.shakeT -= dt;
    if (node.type === 'bush' && !node.hasBerries) {
      node.regrowT -= dt;
      if (node.regrowT <= 0) node.hasBerries = true;
    }
  }

  // Campfires burn down and throw embers.
  for (let i = world.structures.length - 1; i >= 0; i -= 1) {
    const s = world.structures[i];
    if (s.type !== 'campfire') continue;
    s.fuel -= dt / CAMPFIRE_FUEL_SECONDS;
    if (Math.random() < dt * 7) {
      game.particles.push({
        x: s.x + rngRange(Math.random, -7, 7), y: s.y - 6,
        vx: rngRange(Math.random, -6, 6), vy: rngRange(Math.random, -46, -26),
        t: 0, life: rngRange(Math.random, 0.5, 1), color: Math.random() < 0.5 ? '#ffb347' : '#ff7a2e', size: 2.4, gravity: -12,
      });
    }
    if (s.fuel <= 0) {
      world.structures.splice(i, 1);
      burst(s.x, s.y, '#6d6d6d', 10, 30, 0.9, 4, -20);
      hud.toast('Your campfire burned out');
    }
  }

  // Creatures.
  for (const creature of [...game.creatures]) {
    if (creature.kind === CREATURE_WOLF) {
      const event = updateWolf(creature, dt, world, player);
      if (event === 'bite') {
        if (damagePlayer(player, creature.damage)) {
          sfx.hurt();
          const away = Math.atan2(player.y - creature.y, player.x - creature.x);
          moveWithCollision(world, player, Math.cos(away) * 13, Math.sin(away) * 13);
          burst(player.x, player.y - 12, '#d94f3d', 7, 60, 0.4, 3, 70);
        }
      } else if (event === 'chew') {
        const col = Math.floor((creature.x + creature.faceX * 26) / TILE);
        const row = Math.floor(creature.y / TILE);
        const wall = world.structureAt(col, row);
        if (wall !== null && wall.type === 'wall') {
          wall.hp -= dt * 2.4;
          if (Math.random() < dt * 9) burst(wall.x, wall.y - 6, '#a97c46', 2, 40, 0.35, 2.4, 80);
          if (wall.hp <= 0) {
            world.structures.splice(world.structures.indexOf(wall), 1);
            sfx.place();
            addFloater(wall.x, wall.y - 30, 'The wall gives way!', '#ff9a8a');
          }
        }
      }
    } else {
      updateRabbit(creature, dt, world, player);
    }
  }

  // Keep the valley stocked with rabbits while the sun is up.
  if (!game.clock.isNight()) {
    game.rabbitTimer -= dt;
    const rabbits = game.creatures.filter((c) => c.kind !== CREATURE_WOLF).length;
    if (rabbits < 4 && game.rabbitTimer <= 0) {
      game.rabbitTimer = 4;
      const rng = makeRng((game.elapsed * 1000) | 0);
      const spot = randomGrassPoint(game, rng, 280);
      if (spot !== null) game.creatures.push(makeRabbit(spot.x, spot.y));
    }
  }

  // Pickups walk into the inventory.
  for (let i = game.pickups.length - 1; i >= 0; i -= 1) {
    const pickup = game.pickups[i];
    if (Math.hypot(pickup.x - player.x, pickup.y - player.y) < 30) {
      addItem(player, pickup.item, 1);
      game.stats.gathered += 1;
      sfx.pickup();
      addFloater(player.x, player.y - 38, `+1 ${ITEM_LABELS[pickup.item]}`, '#ffd76a');
      game.pickups.splice(i, 1);
    }
  }

  updateNeeds(player, dt);
  game.score = computeScore();
  game.prompt = player.dead ? '' : computePrompt();

  if (player.dead && !game.deathShown) {
    game.deathShown = true;
    game.mode = 'dead';
    hud.showDeath(game);
  }
}

function updateAmbient(dt) {
  for (const cloud of game.clouds) {
    cloud.x += cloud.vx * dt;
    if (cloud.x - cloud.r > WORLD_WIDTH) cloud.x = -cloud.r;
  }
  for (let i = game.particles.length - 1; i >= 0; i -= 1) {
    const p = game.particles[i];
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.gravity ?? 0) * dt;
    if (p.t >= p.life) game.particles.splice(i, 1);
  }
  for (let i = game.floaters.length - 1; i >= 0; i -= 1) {
    const f = game.floaters[i];
    f.t += dt;
    if (f.t >= f.life) game.floaters.splice(i, 1);
  }
}

function updateCamera(dt) {
  const view = { w: canvas.width, h: canvas.height };
  let targetX;
  let targetY;
  if (game.mode === 'title') {
    targetX = game.world.spawn.x + Math.cos(game.elapsed * 0.07) * 150 - view.w / 2;
    targetY = game.world.spawn.y + Math.sin(game.elapsed * 0.05) * 110 - view.h / 2;
  } else {
    targetX = game.player.x - view.w / 2;
    targetY = game.player.y - view.h / 2;
  }
  targetX = clamp(targetX, 0, Math.max(0, WORLD_WIDTH - view.w));
  targetY = clamp(targetY, 0, Math.max(0, WORLD_HEIGHT - view.h));
  const blend = Math.min(1, dt * 5.5);
  game.camera.x += (targetX - game.camera.x) * blend;
  game.camera.y += (targetY - game.camera.y) * blend;
}

let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  game.elapsed += dt;
  if (game.mode === 'play') updatePlay(dt);
  else input.drain();
  if (game.mode === 'title') {
    for (const creature of game.creatures) {
      if (creature.kind !== CREATURE_WOLF) updateRabbit(creature, dt, game.world, game.player);
    }
  }
  updateAmbient(dt);
  updateCamera(dt);
  renderer.draw(game);
  if (game.mode !== 'title') hud.update(game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
