// The survivor: position and motion, health and hunger, the small inventory, and the
// verbs that spend and restore them (gathering pays into the inventory, eating drains it,
// building is paid for from it). Drawing the survivor lives in render.js.

import { BUILD_COSTS, FOOD_ORDER, FOOD_VALUES } from './config.js';

export function createPlayer(x, y) {
  return {
    x, y, r: 14,
    faceX: 1,
    faceY: 0,
    walkPhase: 0,
    moving: false,
    swingT: 0,
    hurtT: 0,
    actionCd: 0,
    health: 100,
    hunger: 100,
    inventory: { wood: 0, stone: 0, berry: 0, rawmeat: 0, cookedmeat: 0 },
    hasAxe: false,
    dead: false,
  };
}

export function addItem(player, item, count) {
  player.inventory[item] = (player.inventory[item] ?? 0) + count;
}

export function itemCount(player, item) {
  return player.inventory[item] ?? 0;
}

export function canAfford(player, cost) {
  return Object.entries(cost).every(([item, count]) => itemCount(player, item) >= count);
}

export function payCost(player, cost) {
  if (!canAfford(player, cost)) return false;
  for (const [item, count] of Object.entries(cost)) player.inventory[item] -= count;
  return true;
}

/** The build/craft cost of a thing, from config. */
export function costOf(kind) {
  return BUILD_COSTS[kind];
}

/**
 * Eat the best food the inventory holds (cooked meat first). Returns the food's key, or
 * null when there is nothing to eat or the survivor is already full.
 */
export function eatBestFood(player) {
  if (player.hunger >= 99.5) return null;
  for (const food of FOOD_ORDER) {
    if (itemCount(player, food) > 0) {
      player.inventory[food] -= 1;
      const values = FOOD_VALUES[food];
      player.hunger = Math.min(100, player.hunger + values.hunger);
      player.health = Math.min(100, player.health + values.health);
      return food;
    }
  }
  return null;
}

/** Hunger drains steadily; an empty stomach starts eating health instead. */
export function updateNeeds(player, dt) {
  player.hunger = Math.max(0, player.hunger - dt * (100 / 170));
  if (player.hunger <= 0) {
    player.health = Math.max(0, player.health - dt * 2.2);
  } else if (player.hunger > 55 && player.health > 0) {
    player.health = Math.min(100, player.health + dt * 0.9);
  }
  if (player.health <= 0) player.dead = true;
}

export function damagePlayer(player, amount) {
  if (player.hurtT > 0 || player.dead) return false;
  player.health = Math.max(0, player.health - amount);
  player.hurtT = 0.8;
  if (player.health <= 0) player.dead = true;
  return true;
}
