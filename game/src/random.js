// A small seeded random generator (mulberry32). The world, the demo scenes and the star
// field all draw from seeded streams, so a given seed always builds the same valley and
// the screenshots in screenshots/ are renders of exactly the scenes they claim to be.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random float in [min, max) from a makeRng stream. */
export function rngRange(rng, min, max) {
  return min + rng() * (max - min);
}

/** Random integer in [min, max] inclusive from a makeRng stream. */
export function rngInt(rng, min, max) {
  return Math.floor(rngRange(rng, min, max + 1));
}

/** A stable 0..1 hash of a tile coordinate, for per-tile decoration that needs no storage. */
export function tileHash(col, row, salt) {
  let h = (col * 374761393 + row * 668265263 + salt * 974634211) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
