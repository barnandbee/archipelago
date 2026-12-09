import { rng } from './random';
import type { Island } from './types';

export const HOME_RADIUS = 9;

export interface Slot {
  index: number;
  x: number;
  z: number;
  radius: number;
  seed: number;
}

const RINGS = [
  { dist: 26, count: 6, offset: 0.25 },
  { dist: 51, count: 10, offset: 0.0 },
  { dist: 76, count: 14, offset: 0.12 },
  { dist: 101, count: 18, offset: 0.05 },
];

export const SLOT_COUNT = RINGS.reduce((n, r) => n + r.count, 0);

/** Where the nth new island would sit. Rings of slots around Home, with a little jitter. */
export function slotAt(index: number): Slot {
  let i = index;
  for (const ring of RINGS) {
    if (i < ring.count) {
      const rand = rng(1009 + index * 31);
      const angle = ((i + ring.offset) / ring.count) * Math.PI * 2 + (rand() - 0.5) * 0.12;
      const dist = ring.dist + (rand() - 0.5) * 3;
      return {
        index,
        x: Math.cos(angle) * dist,
        z: Math.sin(angle) * dist,
        radius: 6 + rand() * 1.6,
        seed: Math.floor(rand() * 100000) / 100,
      };
    }
    i -= ring.count;
  }
  throw new Error(`No slot ${index}`);
}

/** The free slot closest to a given island, so new islands grow outward from where you stand. */
export function nearestFreeSlot(islands: Pick<Island, 'slot'>[], from: Pick<Island, 'x' | 'z'>): Slot | null {
  const used = new Set(islands.map((i) => i.slot));
  let best: Slot | null = null;
  let bestDist = Infinity;
  for (let s = 0; s < SLOT_COUNT; s++) {
    if (used.has(s)) continue;
    const slot = slotAt(s);
    const d = Math.hypot(slot.x - from.x, slot.z - from.z);
    if (d < bestDist - 0.01) {
      best = slot;
      bestDist = d;
    }
  }
  return best;
}
