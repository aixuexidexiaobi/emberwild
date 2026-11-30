// The valley's animals. Rabbits graze by day and bolt from anything that comes close;
// killing one is where raw meat comes from. Wolves come with the night: they hunt the
// survivor through the dark, but they will not cross a campfire's glow, so a lit camp is
// a wall of light — they pace its edge, snapping, and chew through real walls to get in.

import { CAMPFIRE_LIGHT, TILE } from './config.js';
import { makeRng, rngRange } from './random.js';
import { moveWithCollision } from './world.js';

export const CREATURE_RABBIT = 'rabbit';
export const CREATURE_WOLF = 'wolf';

let creatureRng = makeRng(4242);

export function seedCreatureRng(seed) {
  creatureRng = makeRng(seed * 31 + 7);
}

export function makeRabbit(x, y) {
  return {
    kind: CREATURE_RABBIT, x, y, r: 10,
    hp: 1, faceX: 1, hopPhase: rngRange(creatureRng, 0, 6),
    state: 'graze', wanderT: rngRange(creatureRng, 0.5, 2.5), vx: 0, vy: 0, hurtT: 0,
  };
}

export function makeWolf(x, y, nightNumber) {
  return {
    kind: CREATURE_WOLF, x, y, r: 15,
    hp: 3, faceX: 1, hopPhase: rngRange(creatureRng, 0, 6),
    state: 'hunt', wanderT: 0, vx: 0, vy: 0, hurtT: 0,
    biteCd: 0, paceAngle: rngRange(creatureRng, 0, Math.PI * 2),
    speed: 118 + nightNumber * 7, damage: 9,
  };
}

export function updateRabbit(rabbit, dt, world, player) {
  rabbit.hopPhase += dt * 6;
  if (rabbit.hurtT > 0) rabbit.hurtT -= dt;
  const distToPlayer = Math.hypot(player.x - rabbit.x, player.y - rabbit.y);
  rabbit.wanderT -= dt;
  let dx = 0;
  let dy = 0;
  if (distToPlayer < 95) {
    // Bolt directly away, in quick hops.
    dx = (rabbit.x - player.x) / (distToPlayer || 1);
    dy = (rabbit.y - player.y) / (distToPlayer || 1);
    rabbit.state = 'flee';
  } else {
    rabbit.state = 'graze';
    if (rabbit.wanderT <= 0) {
      rabbit.wanderT = rngRange(creatureRng, 1, 3.5);
      const angle = rngRange(creatureRng, 0, Math.PI * 2);
      rabbit.vx = Math.cos(angle);
      rabbit.vy = Math.sin(angle);
    }
    dx = rabbit.vx * 0.3;
    dy = rabbit.vy * 0.3;
  }
  const speed = rabbit.state === 'flee' ? 150 : 34;
  const hop = rabbit.state === 'flee' ? (0.55 + 0.45 * Math.sin(rabbit.hopPhase * 2)) : 1;
  if (dx !== 0) rabbit.faceX = dx > 0 ? 1 : -1;
  moveWithCollision(world, rabbit, dx * speed * hop * dt, dy * speed * hop * dt);
}

/**
 * Move one wolf for a frame. Returns an event string when something the game must react
 * to happens: 'bite' (it reached the survivor), 'chew' (it is eating through a wall).
 */
export function updateWolf(wolf, dt, world, player) {
  wolf.hopPhase += dt * 7;
  if (wolf.hurtT > 0) wolf.hurtT -= dt;
  if (wolf.biteCd > 0) wolf.biteCd -= dt;
  const distToPlayer = Math.hypot(player.x - wolf.x, player.y - wolf.y);
  const playerLit = world.inFirelight(player.x, player.y, CAMPFIRE_LIGHT);
  const wolfLit = world.inFirelight(wolf.x, wolf.y, CAMPFIRE_LIGHT - 12);

  let dx = 0;
  let dy = 0;
  let speed = wolf.speed;
  let event = null;

  // The fire the wolf is held by, if any: the nearest one.
  let fire = null;
  let fireDist = Infinity;
  for (const f of world.campfires()) {
    const d = Math.hypot(f.x - wolf.x, f.y - wolf.y);
    if (d < fireDist) { fireDist = d; fire = f; }
  }
  if (playerLit && wolfLit && fire !== null) {
    // Caught inside the glow: back straight out of it. Firelight is a wall to a wolf.
    wolf.state = 'pace';
    dx = (wolf.x - fire.x) / (fireDist || 1);
    dy = (wolf.y - fire.y) / (fireDist || 1);
    speed = 96;
    wolf.faceX = player.x > wolf.x ? 1 : -1;
  } else if (playerLit && !wolfLit && fire !== null) {
    // Prowl the edge of the light: keep to the circle just beyond the glow, always
    // steering to a near point on that circle so the wolf never cuts across it.
    wolf.state = 'pace';
    const angleNow = Math.atan2(wolf.y - fire.y, wolf.x - fire.x);
    wolf.paceAngle = angleNow + dt * 0.5;
    const targetX = fire.x + Math.cos(wolf.paceAngle) * (CAMPFIRE_LIGHT + 16);
    const targetY = fire.y + Math.sin(wolf.paceAngle) * (CAMPFIRE_LIGHT + 16);
    dx = targetX - wolf.x;
    dy = targetY - wolf.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    speed = 62;
    wolf.faceX = player.x > wolf.x ? 1 : -1;
  } else if (distToPlayer > 34) {
    wolf.state = 'hunt';
    dx = (player.x - wolf.x) / (distToPlayer || 1);
    dy = (player.y - wolf.y) / (distToPlayer || 1);
    wolf.faceX = dx > 0 ? 1 : -1;
  } else {
    wolf.state = 'attack';
    wolf.faceX = player.x > wolf.x ? 1 : -1;
    if (wolf.biteCd <= 0) {
      wolf.biteCd = 0.85;
      event = 'bite';
    }
  }

  const beforeX = wolf.x;
  const beforeY = wolf.y;
  moveWithCollision(world, wolf, dx * speed * dt, dy * speed * dt);
  const moved = Math.hypot(wolf.x - beforeX, wolf.y - beforeY);
  if (event === null && wolf.state === 'hunt' && moved < speed * dt * 0.25 && distToPlayer < 130) {
    // Something solid is in the way — a wall between the wolf and its dinner. Chew it.
    const col = Math.floor((wolf.x + wolf.faceX * 26) / TILE);
    const row = Math.floor(wolf.y / TILE);
    const wall = world.structureAt(col, row);
    if (wall !== null && wall.type === 'wall') event = 'chew';
  }
  return event;
}

/** Wolves melt away at dawn; rabbits keep the valley stocked while the sun is up. */
export function wolvesForNight(nightNumber) {
  return Math.min(2 + nightNumber, 6);
}
