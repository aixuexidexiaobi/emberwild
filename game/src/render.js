// All of Emberwild's drawing: the valley floor, trees and rocks, the survivor and the
// animals, built things, and the day-night light that falls over all of it. Everything is
// drawn with canvas shapes — the game ships no image files. A separate light canvas is
// punched with the glow of campfires and the survivor's small lantern, then laid over the
// scene, so at night the world really does go dark beyond the firelight.

import { TILE, WORLD_COLS, WORLD_ROWS, CAMPFIRE_LIGHT } from './config.js';
import { makeRng } from './random.js';
import { NODE_BUSH, NODE_OAK, NODE_PINE } from './world.js';

const GRASS_SHADES = ['#67a34c', '#6ca850', '#62a047', '#6fab52'];
const DIRT_SHADES = ['#8a6a44', '#93744c', '#81643f'];
const SAND_SHADES = ['#d8bf7d', '#dec586', '#d2b874'];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d');
    const starRng = makeRng(20261);
    this.stars = [];
    for (let i = 0; i < 150; i += 1) {
      this.stars.push({ x: starRng(), y: starRng() * 0.75, r: starRng() * 1.3 + 0.4, tw: starRng() * 6.28 });
    }
  }

  draw(game) {
    const { ctx, canvas } = this;
    const view = { w: canvas.width, h: canvas.height };
    const cam = game.camera;
    const time = game.elapsed;
    ctx.fillStyle = '#274435';
    ctx.fillRect(0, 0, view.w, view.h);
    this.drawTerrain(game, cam, time);
    this.drawCloudShadows(game, cam);
    this.drawEntities(game, cam, time);
    this.drawBuildGhost(game, cam);
    this.drawLighting(game, cam, time, view);
    this.drawFireflies(game, cam, time);
    this.drawFloaters(game, cam);
    this.drawVignette(game, view);
  }

  drawTerrain(game, cam, time) {
    const { ctx } = this;
    const world = game.world;
    const col0 = Math.max(0, Math.floor(cam.x / TILE));
    const row0 = Math.max(0, Math.floor(cam.y / TILE));
    const col1 = Math.min(WORLD_COLS - 1, Math.ceil((cam.x + this.canvas.width) / TILE));
    const row1 = Math.min(WORLD_ROWS - 1, Math.ceil((cam.y + this.canvas.height) / TILE));
    for (let row = row0; row <= row1; row += 1) {
      for (let col = col0; col <= col1; col += 1) {
        const tile = world.tiles[row][col];
        const sx = col * TILE - cam.x;
        const sy = row * TILE - cam.y;
        if (tile.kind === 'grass') ctx.fillStyle = GRASS_SHADES[tile.shade];
        else if (tile.kind === 'dirt') ctx.fillStyle = DIRT_SHADES[tile.shade];
        else if (tile.kind === 'sand') ctx.fillStyle = SAND_SHADES[tile.shade];
        else ctx.fillStyle = '#3d7191';
        ctx.fillRect(sx, sy, TILE + 1, TILE + 1);
        if (tile.kind === 'water') {
          ctx.strokeStyle = 'rgba(190, 225, 245, 0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          const wobble = Math.sin(time * 1.6 + col * 1.7 + row * 2.3) * 3;
          ctx.moveTo(sx + 8, sy + 16 + wobble);
          ctx.quadraticCurveTo(sx + 24, sy + 10 + wobble, sx + 40, sy + 16 + wobble);
          ctx.moveTo(sx + 10, sy + 32 - wobble);
          ctx.quadraticCurveTo(sx + 24, sy + 38 - wobble, sx + 38, sy + 32 - wobble);
          ctx.stroke();
        }
        if (tile.kind === 'grass' && (col * 7 + row * 13) % 11 === 0) {
          ctx.fillStyle = 'rgba(40, 80, 35, 0.18)';
          ctx.fillRect(sx + 10 + ((col * 29) % 22), sy + 12 + ((row * 31) % 20), 3, 3);
        }
      }
    }
    // Tufts and emberflowers, drawn with the grass they grow in.
    for (const decor of world.decor) {
      const sx = decor.x - cam.x;
      const sy = decor.y - cam.y;
      if (sx < -20 || sy < -20 || sx > this.canvas.width + 20 || sy > this.canvas.height + 20) continue;
      const sway = Math.sin(time * 1.8 + decor.sway) * 1.6;
      if (decor.kind === 'tuft') {
        ctx.strokeStyle = '#4d8a3a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 3 + sway, sy - 8);
        ctx.moveTo(sx + 3, sy);
        ctx.lineTo(sx + 4 + sway, sy - 9);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#4d8a3a';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + sway, sy - 7);
        ctx.stroke();
        ctx.fillStyle = '#ff9d45';
        ctx.beginPath();
        ctx.arc(sx + sway, sy - 9, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd76a';
        ctx.beginPath();
        ctx.arc(sx + sway, sy - 9, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawCloudShadows(game, cam) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(23, 38, 24, 0.13)';
    for (const cloud of game.clouds) {
      const sx = cloud.x - cam.x;
      const sy = cloud.y - cam.y;
      ctx.beginPath();
      ctx.ellipse(sx, sy, cloud.r, cloud.r * 0.55, 0, 0, Math.PI * 2);
      ctx.ellipse(sx + cloud.r * 0.5, sy + 8, cloud.r * 0.6, cloud.r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Everything that stands on the ground, painted back to front by its feet's y. */
  drawEntities(game, cam, time) {
    const drawables = [];
    for (const node of game.world.nodes) {
      if (node.hp <= 0) continue;
      drawables.push({ y: node.y + 12, draw: () => this.drawNode(game, node, cam, time) });
    }
    for (const s of game.world.structures) {
      drawables.push({ y: s.y + 14, draw: () => this.drawStructure(game, s, cam, time) });
    }
    for (const pickup of game.pickups) {
      drawables.push({ y: pickup.y + 4, draw: () => this.drawPickup(pickup, cam, time) });
    }
    for (const creature of game.creatures) {
      if (creature.hp <= 0) continue;
      drawables.push({ y: creature.y + 10, draw: () => this.drawCreature(game, creature, cam, time) });
    }
    drawables.push({ y: game.player.y + 12, draw: () => this.drawPlayer(game, cam, time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    this.drawParticles(game, cam);
  }

  shadow(x, y, rx, ry) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(20, 30, 16, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawNode(game, node, cam, time) {
    const { ctx } = this;
    const sx = node.x - cam.x;
    const sy = node.y - cam.y;
    if (sx < -90 || sy < -120 || sx > this.canvas.width + 90 || sy > this.canvas.height + 60) return;
    const shake = node.shakeT > 0 ? Math.sin(time * 55) * 3 * node.shakeT * 4 : 0;
    const x = sx + shake;
    if (node.type === NODE_PINE) {
      this.shadow(sx, sy + 12, 16, 5);
      ctx.fillStyle = '#6d4a2c';
      ctx.fillRect(x - 3, sy - 8, 6, 20);
      const sway = Math.sin(time * 1.4 + node.sway) * 2;
      const layers = [['#2c5a30', 46, -34], ['#35703b', 38, -52], ['#3f8145', 29, -68]];
      for (const [color, halfWidth, top] of layers) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x - halfWidth, sy + top + 34);
        ctx.lineTo(x + sway, sy + top);
        ctx.lineTo(x + halfWidth, sy + top + 34);
        ctx.closePath();
        ctx.fill();
      }
    } else if (node.type === NODE_OAK) {
      this.shadow(sx, sy + 12, 19, 6);
      ctx.fillStyle = '#74522f';
      ctx.fillRect(x - 4, sy - 14, 8, 26);
      const sway = Math.sin(time * 1.2 + node.sway) * 1.6;
      const blobs = [[-16, -30, 17], [14, -34, 19], [0, -46, 21], [-4, -24, 18], [18, -18, 13]];
      const greens = ['#4c8a3f', '#559a46', '#5fa34d', '#4c8a3f', '#67ab52'];
      blobs.forEach(([bx, by, r], i) => {
        ctx.fillStyle = greens[i];
        ctx.beginPath();
        ctx.arc(x + bx + sway, sy + by, r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#ffb347';
      for (const [fx, fy] of [[-12, -38], [10, -26], [2, -50]]) {
        ctx.beginPath();
        ctx.arc(x + fx + sway, sy + fy, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (node.type === 'rock') {
      this.shadow(sx, sy + 10, 18, 6);
      ctx.fillStyle = '#878d94';
      ctx.beginPath();
      ctx.moveTo(x - 18, sy + 10);
      ctx.lineTo(x - 13, sy - 8);
      ctx.lineTo(x - 3, sy - 16);
      ctx.lineTo(x + 11, sy - 12);
      ctx.lineTo(x + 18, sy + 4);
      ctx.lineTo(x + 14, sy + 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a7adb5';
      ctx.beginPath();
      ctx.moveTo(x - 3, sy - 16);
      ctx.lineTo(x + 11, sy - 12);
      ctx.lineTo(x + 4, sy + 2);
      ctx.lineTo(x - 8, sy - 2);
      ctx.closePath();
      ctx.fill();
    } else if (node.type === NODE_BUSH) {
      this.shadow(sx, sy + 9, 15, 5);
      const full = node.hasBerries;
      const greens = full ? ['#3f7d36', '#4c9040', '#579f49'] : ['#6d7a44', '#77834c', '#7f8a54'];
      [[-10, 0, 11], [10, 0, 11], [0, -8, 13]].forEach(([bx, by, r], i) => {
        ctx.fillStyle = greens[i];
        ctx.beginPath();
        ctx.arc(x + bx, sy + by, r, 0, Math.PI * 2);
        ctx.fill();
      });
      if (full) {
        ctx.fillStyle = '#ff5d47';
        for (const [fx, fy] of [[-9, -6], [6, -12], [11, 1], [-2, 2], [-13, 3]]) {
          ctx.beginPath();
          ctx.arc(x + fx, sy + fy, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (node.hp < node.maxHp) {
      const w = 30;
      ctx.fillStyle = 'rgba(12, 12, 12, 0.55)';
      ctx.fillRect(sx - w / 2, sy - 84, w, 5);
      ctx.fillStyle = '#ffd76a';
      ctx.fillRect(sx - w / 2 + 1, sy - 83, (w - 2) * (node.hp / node.maxHp), 3);
    }
  }

  drawStructure(game, s, cam, time) {
    const { ctx } = this;
    const sx = s.x - cam.x;
    const sy = s.y - cam.y;
    if (sx < -80 || sy < -80 || sx > this.canvas.width + 80 || sy > this.canvas.height + 80) return;
    if (s.type === 'wall') {
      this.shadow(sx, sy + 12, 24, 6);
      const damage = 1 - s.hp / s.maxHp;
      ctx.fillStyle = '#7d5a34';
      roundRect(ctx, sx - 23, sy - 8, 46, 11, 5);
      ctx.fill();
      ctx.fillStyle = '#8f6a3e';
      roundRect(ctx, sx - 23, sy + 2, 46, 11, 5);
      ctx.fill();
      ctx.fillStyle = '#6d4e2b';
      ctx.fillRect(sx - 20, sy - 12, 5, 26);
      ctx.fillRect(sx + 15, sy - 12, 5, 26);
      if (damage > 0.25) {
        ctx.strokeStyle = 'rgba(30, 18, 8, 0.7)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx - 8, sy - 7);
        ctx.lineTo(sx - 2, sy + 1);
        ctx.lineTo(sx - 9, sy + 9);
        if (damage > 0.6) {
          ctx.moveTo(sx + 10, sy - 6);
          ctx.lineTo(sx + 5, sy + 3);
        }
        ctx.stroke();
      }
      return;
    }
    // Campfire: a ring of stones, crossed logs, and a flame that breathes with its fuel.
    this.shadow(sx, sy + 12, 20, 6);
    ctx.fillStyle = '#5d5348';
    ctx.fillRect(sx - 13, sy + 2, 26, 7);
    ctx.save();
    ctx.translate(sx, sy + 4);
    ctx.rotate(0.5);
    ctx.fillStyle = '#6d4a2c';
    ctx.fillRect(-13, -3, 26, 6);
    ctx.rotate(-1.0);
    ctx.fillRect(-13, -3, 26, 6);
    ctx.restore();
    ctx.fillStyle = '#8d9299';
    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(angle) * 17, sy + 6 + Math.sin(angle) * 6, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
    const fuel = Math.max(0.15, s.fuel);
    const flicker = 1 + Math.sin(time * 12 + s.flicker) * 0.14 + Math.sin(time * 29 + s.flicker * 2) * 0.07;
    const flameH = 30 * fuel * flicker;
    const flame = [[16, '#e8641e'], [11, '#ff9d2e'], [6.5, '#ffd76a']];
    for (const [w, color] of flame) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(sx - w, sy + 2);
      ctx.quadraticCurveTo(sx, sy - flameH, sx + w, sy + 2);
      ctx.quadraticCurveTo(sx, sy + 7, sx - w, sy + 2);
      ctx.fill();
    }
  }

  drawPickup(pickup, cam, time) {
    const { ctx } = this;
    const sx = pickup.x - cam.x;
    const sy = pickup.y - cam.y + Math.sin(time * 3 + pickup.bob) * 2.5;
    this.shadow(pickup.x - cam.x, pickup.y - cam.y + 6, 9, 3.5);
    // A haunch of raw meat on the grass.
    ctx.fillStyle = '#c65b54';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 10, 7, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2e3c8';
    ctx.beginPath();
    ctx.arc(sx + 8, sy - 5, 3.4, 0, Math.PI * 2);
    ctx.arc(sx + 11, sy - 8, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(sx + 4, sy - 6, 6, 3);
  }

  drawCreature(game, creature, cam, time) {
    const { ctx } = this;
    const sx = creature.x - cam.x;
    const sy = creature.y - cam.y;
    if (sx < -70 || sy < -70 || sx > this.canvas.width + 70 || sy > this.canvas.height + 70) return;
    const flash = creature.hurtT > 0.35;
    if (creature.kind === 'rabbit') {
      const hop = Math.abs(Math.sin(creature.hopPhase * 2)) * (creature.state === 'flee' ? 7 : 2.5);
      this.shadow(sx, sy + 9, 11, 4);
      const body = flash ? '#f3b1a6' : '#d7dade';
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(sx, sy - hop, 11, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx + creature.faceX * 9, sy - 5 - hop, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = body;
      for (const tilt of [-0.25, 0.2]) {
        ctx.save();
        ctx.translate(sx + creature.faceX * 7, sy - 10 - hop);
        ctx.rotate(tilt);
        ctx.beginPath();
        ctx.ellipse(0, -6, 2.6, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#2b2320';
      ctx.beginPath();
      ctx.arc(sx + creature.faceX * 12, sy - 6 - hop, 1.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    // Wolf: a dark shape with a long snout, pricked ears and ember eyes.
    const trot = Math.sin(creature.hopPhase * 2) * 3;
    this.shadow(sx, sy + 12, 19, 6);
    const body = flash ? '#c96a5e' : '#41464f';
    const dark = '#31353d';
    ctx.strokeStyle = dark;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx - creature.faceX * 14, sy - 8);
    ctx.lineTo(sx - creature.faceX * 14, sy + 6);
    ctx.moveTo(sx + creature.faceX * 12, sy - 6);
    ctx.lineTo(sx + creature.faceX * 12, sy + 6);
    ctx.stroke();
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(sx, sy - 8, 19, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = body;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx - creature.faceX * 17, sy - 12);
    ctx.quadraticCurveTo(sx - creature.faceX * 27, sy - 16 + trot, sx - creature.faceX * 30, sy - 8 + trot);
    ctx.stroke();
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx + creature.faceX * 20, sy - 13, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(sx + creature.faceX * 20 - 2, sy - 11, creature.faceX * 11, 5.5);
    ctx.beginPath();
    ctx.moveTo(sx + creature.faceX * 13, sy - 19);
    ctx.lineTo(sx + creature.faceX * 16, sy - 27);
    ctx.lineTo(sx + creature.faceX * 19, sy - 19);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#15161a';
    ctx.beginPath();
    ctx.arc(sx + creature.faceX * 31, sy - 9, 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (creature.state === 'pace' || creature.state === 'attack') {
      ctx.fillStyle = '#e8e4da';
      for (let i = 0; i < 3; i += 1) {
        const tx = sx + creature.faceX * (24 + i * 3.4);
        ctx.beginPath();
        ctx.moveTo(tx, sy - 5.5);
        ctx.lineTo(tx + creature.faceX * 1.6, sy - 2.4);
        ctx.lineTo(tx + creature.faceX * 3, sy - 5.5);
        ctx.closePath();
        ctx.fill();
      }
    }
    const glow = 0.45 + game.clock.darkness() * 0.55;
    ctx.fillStyle = `rgba(255, 176, 66, ${glow})`;
    ctx.beginPath();
    ctx.arc(sx + creature.faceX * 21, sy - 15, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPlayer(game, cam, time) {
    const { ctx } = this;
    const player = game.player;
    const sx = player.x - cam.x;
    const sy = player.y - cam.y;
    const bob = player.moving ? Math.abs(Math.sin(player.walkPhase)) * 2.4 : Math.sin(time * 2.2) * 0.7;
    this.shadow(sx, sy + 12, 13, 5);
    const f = player.faceX;
    // Legs.
    ctx.fillStyle = '#4a3a2c';
    const stride = player.moving ? Math.sin(player.walkPhase) * 5 : 0;
    ctx.fillRect(sx - 6 + stride * 0.4, sy + 2, 5, 10 - Math.abs(stride) * 0.4);
    ctx.fillRect(sx + 1 - stride * 0.4, sy + 2, 5, 10 - Math.abs(stride) * 0.4);
    // Tunic body.
    ctx.fillStyle = player.hurtT > 0.45 ? '#d96a55' : '#b5542c';
    roundRect(ctx, sx - 9, sy - 12 - bob, 18, 17, 6);
    ctx.fill();
    ctx.fillStyle = '#7d3c1e';
    ctx.fillRect(sx - 9, sy - 2 - bob, 18, 3);
    // Head with a green hood.
    ctx.fillStyle = '#e8b98a';
    ctx.beginPath();
    ctx.arc(sx + f * 1.5, sy - 19 - bob, 7.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f6d4e';
    ctx.beginPath();
    ctx.arc(sx + f * 1.5, sy - 20 - bob, 8, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(sx + f * 9, sy - 14 - bob, sx + f * 5, sy - 13 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2b2320';
    ctx.beginPath();
    ctx.arc(sx + f * 4.6, sy - 18.6 - bob, 1.3, 0, Math.PI * 2);
    ctx.fill();
    // Arm: swings a tool when acting, rests otherwise.
    ctx.save();
    ctx.translate(sx + f * 8, sy - 8 - bob);
    if (player.swingT > 0) {
      const swing = Math.sin((0.32 - player.swingT) / 0.32 * Math.PI);
      ctx.rotate(f * (-0.5 + swing * 1.5));
    } else {
      ctx.rotate(f * 0.25);
    }
    ctx.fillStyle = '#b5542c';
    ctx.fillRect(f > 0 ? 0 : -11, -2.4, 11, 4.8);
    if (player.hasAxe) {
      ctx.strokeStyle = '#8a6844';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(f * 8, 0);
      ctx.lineTo(f * 17, -3);
      ctx.stroke();
      ctx.fillStyle = '#9aa1a9';
      ctx.beginPath();
      ctx.moveTo(f * 15, -8);
      ctx.lineTo(f * 21, -6);
      ctx.lineTo(f * 19, 1);
      ctx.lineTo(f * 14, -1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawParticles(game, cam) {
    const { ctx } = this;
    for (const p of game.particles) {
      const alpha = Math.max(0, 1 - p.t / p.life);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.fillRect(p.x - cam.x - p.size / 2, p.y - cam.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  drawBuildGhost(game, cam) {
    if (game.buildSel === null || game.ghost === null) return;
    const { ctx } = this;
    const { col, row, valid } = game.ghost;
    const sx = col * TILE - cam.x;
    const sy = row * TILE - cam.y;
    ctx.fillStyle = valid ? 'rgba(120, 230, 130, 0.3)' : 'rgba(240, 90, 80, 0.32)';
    ctx.fillRect(sx + 1, sy + 1, TILE - 2, TILE - 2);
    ctx.strokeStyle = valid ? '#aef2b0' : '#ff9a8a';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + 1, sy + 1, TILE - 2, TILE - 2);
    ctx.globalAlpha = 0.65;
    const fake = { type: game.buildSel, col, row, x: col * TILE + TILE / 2, y: row * TILE + TILE / 2, hp: 6, maxHp: 6, fuel: 0.8, flicker: 0 };
    this.drawStructure(game, fake, cam, game.elapsed);
    ctx.globalAlpha = 1;
  }

  drawLighting(game, cam, time, view) {
    const dark = game.clock.darkness();
    const phase = game.clock.phase();
    const { ctx } = this;
    if (phase === 'dusk' || phase === 'dawn') {
      const warmth = phase === 'dusk'
        ? Math.sin((game.clock.t - 0.46) / 0.1 * Math.PI)
        : Math.sin((game.clock.t - 0.95) / 0.05 * Math.PI) * 0.7;
      ctx.fillStyle = `rgba(255, 116, 44, ${Math.max(0, warmth) * 0.13})`;
      ctx.fillRect(0, 0, view.w, view.h);
    }
    if (dark <= 0.01) return;
    const lctx = this.lightCtx;
    if (this.lightCanvas.width !== view.w || this.lightCanvas.height !== view.h) {
      this.lightCanvas.width = view.w;
      this.lightCanvas.height = view.h;
    }
    lctx.clearRect(0, 0, view.w, view.h);
    lctx.fillStyle = `rgba(8, 10, 34, ${dark})`;
    lctx.fillRect(0, 0, view.w, view.h);
    lctx.globalCompositeOperation = 'destination-out';
    const punch = (sx, sy, radius, strength) => {
      const gradient = lctx.createRadialGradient(sx, sy, radius * 0.15, sx, sy, radius);
      gradient.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      lctx.fillStyle = gradient;
      lctx.beginPath();
      lctx.arc(sx, sy, radius, 0, Math.PI * 2);
      lctx.fill();
    };
    punch(game.player.x - cam.x, game.player.y - cam.y, 105, 0.5);
    for (const fire of game.world.campfires()) {
      const flicker = 1 + Math.sin(time * 9 + fire.flicker) * 0.05;
      punch(fire.x - cam.x, fire.y - cam.y, CAMPFIRE_LIGHT * flicker * Math.max(0.4, fire.fuel), 0.97);
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.lightCanvas, 0, 0);
    // Stars come out as it gets dark.
    if (dark > 0.35) {
      ctx.fillStyle = '#dfe8ff';
      for (const star of this.stars) {
        const twinkle = 0.6 + 0.4 * Math.sin(time * 2 + star.tw);
        ctx.globalAlpha = (dark - 0.35) * 1.4 * twinkle;
        ctx.fillRect(star.x * view.w, star.y * view.h, star.r, star.r);
      }
      ctx.globalAlpha = 1;
    }
    // Firelight warmth over the dark.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const fire of game.world.campfires()) {
      const sx = fire.x - cam.x;
      const sy = fire.y - cam.y;
      const radius = CAMPFIRE_LIGHT * 0.8;
      const gradient = ctx.createRadialGradient(sx, sy, 8, sx, sy, radius);
      gradient.addColorStop(0, 'rgba(255, 140, 50, 0.20)');
      gradient.addColorStop(1, 'rgba(255, 140, 50, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawFireflies(game, cam, time) {
    const dark = game.clock.darkness();
    if (dark < 0.3) return;
    const { ctx } = this;
    for (const fly of game.fireflies) {
      const sx = fly.x + Math.sin(time * 0.7 + fly.phase) * 16 - cam.x;
      const sy = fly.y + Math.cos(time * 0.9 + fly.phase * 1.7) * 11 - cam.y;
      const glow = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.3 + fly.phase));
      ctx.fillStyle = `rgba(214, 255, 140, ${glow * (dark - 0.2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawFloaters(game, cam) {
    const { ctx } = this;
    ctx.textAlign = 'center';
    ctx.font = '700 15px system-ui, sans-serif';
    for (const floater of game.floaters) {
      const rise = floater.t * 34;
      const alpha = Math.max(0, 1 - floater.t / floater.life);
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(16, 20, 12, 0.8)';
      const sx = floater.x - cam.x;
      const sy = floater.y - cam.y - rise;
      ctx.strokeText(floater.text, sx, sy);
      ctx.fillStyle = floater.color;
      ctx.fillText(floater.text, sx, sy);
    }
    ctx.globalAlpha = 1;
  }

  drawVignette(game, view) {
    const { ctx } = this;
    const gradient = ctx.createRadialGradient(view.w / 2, view.h / 2, view.h * 0.42, view.w / 2, view.h / 2, view.h * 0.85);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
    gradient.addColorStop(1, 'rgba(6, 8, 4, 0.30)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, view.w, view.h);
    if (game.player.health < 32 && !game.player.dead) {
      const pulse = 0.16 + 0.08 * Math.sin(game.elapsed * 5);
      const red = ctx.createRadialGradient(view.w / 2, view.h / 2, view.h * 0.3, view.w / 2, view.h / 2, view.h * 0.8);
      red.addColorStop(0, 'rgba(160, 20, 10, 0)');
      red.addColorStop(1, `rgba(160, 20, 10, ${pulse})`);
      ctx.fillStyle = red;
      ctx.fillRect(0, 0, view.w, view.h);
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
