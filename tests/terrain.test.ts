import { describe, expect, it } from 'vitest';
import { HOME_RADIUS, SLOT_COUNT, slotAt } from '../src/core/layout';
import { islandHeight, maxExtent, PLATEAU_HEIGHT, stonesBetween } from '../src/core/terrain';

const home = { x: 0, z: 0, radius: HOME_RADIUS, seed: 3.7 };

describe('layout', () => {
  it('never lets two islands overlap', () => {
    const all = [home, ...Array.from({ length: SLOT_COUNT }, (_, i) => slotAt(i))];
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const d = Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z);
        expect(d).toBeGreaterThan(maxExtent(all[i]) + maxExtent(all[j]) + 1);
      }
    }
  });
});

describe('stepping stones', () => {
  it('connects Home to every first-ring island with jumpable gaps', () => {
    for (let i = 0; i < 6; i++) {
      const slot = slotAt(i);
      const stones = stonesBetween(home, slot);
      expect(stones.length).toBeGreaterThan(0);
      const points = [
        { x: 0, z: 0, top: PLATEAU_HEIGHT, radius: 0 },
        ...stones,
      ];
      for (let k = 1; k < points.length; k++) {
        const prev = points[k - 1];
        const cur = points[k];
        if (k === 1) {
          // first stone: gap from the island edge along the path
          const h = islandHeight(home, cur.x, cur.z);
          expect(h === null || h < 0).toBe(true);
        } else {
          const gap = Math.hypot(cur.x - prev.x, cur.z - prev.z) - cur.radius - prev.radius;
          expect(gap).toBeLessThan(2.6);
          expect(Math.abs(cur.top - prev.top)).toBeLessThan(0.8);
        }
      }
    }
  });
});
