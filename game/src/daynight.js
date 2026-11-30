// The day-night clock. One cycle runs dawn -> day -> dusk -> night; the clock reports the
// phase, how dark the world should be drawn, and a clock-face label for the HUD. Night is
// when wolves come out, so the rest of the game asks this module what time it is.

import { DARKNESS_KEYS, DAY_SECONDS } from './config.js';

export const PHASE_DAWN = 'dawn';
export const PHASE_DAY = 'day';
export const PHASE_DUSK = 'dusk';
export const PHASE_NIGHT = 'night';

export class DayClock {
  constructor() {
    /** Time of day, 0..1, where 0 is 06:00 at dawn. Starts mid-morning. */
    this.t = 0.12;
    this.day = 1;
    this.lastPhase = PHASE_DAY;
  }

  /** Advance the clock; returns the new phase when the phase changes, else null. */
  update(dt) {
    this.t += dt / DAY_SECONDS;
    if (this.t >= 1) {
      this.t -= 1;
      this.day += 1;
    }
    const phase = this.phase();
    if (phase !== this.lastPhase) {
      const entered = phase;
      const wasNight = this.lastPhase === PHASE_NIGHT;
      this.lastPhase = phase;
      if (entered === PHASE_DAWN && wasNight) return 'survived';
      return entered;
    }
    return null;
  }

  phase() {
    if (this.t < 0.07) return PHASE_DAWN;
    if (this.t < 0.46) return PHASE_DAY;
    if (this.t < 0.56) return PHASE_DUSK;
    if (this.t < 0.95) return PHASE_NIGHT;
    return PHASE_DAWN;
  }

  isNight() {
    return this.phase() === PHASE_NIGHT;
  }

  /** Darkness 0..1, interpolated between the keyframes in config.js. */
  darkness() {
    const keys = DARKNESS_KEYS;
    for (let i = 0; i < keys.length - 1; i += 1) {
      const [t0, d0] = keys[i];
      const [t1, d1] = keys[i + 1];
      if (this.t >= t0 && this.t <= t1) {
        const f = t1 === t0 ? 0 : (this.t - t0) / (t1 - t0);
        return d0 + (d1 - d0) * f;
      }
    }
    return 0;
  }

  /** A 24-hour clock label; the cycle starts at 06:00. */
  label() {
    const hourFloat = (6 + this.t * 24) % 24;
    const hour = Math.floor(hourFloat);
    const minute = Math.floor((hourFloat - hour) * 60);
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }

  phaseLabel() {
    switch (this.phase()) {
      case PHASE_DAWN: return 'Dawn';
      case PHASE_DAY: return 'Daytime';
      case PHASE_DUSK: return 'Dusk';
      default: return 'Night';
    }
  }
}
