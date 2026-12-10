import { describe, expect, it } from 'vitest';
import { HOME_RADIUS, SLOT_COUNT, slotAt } from '../src/core/layout';
import { planRoute } from '../src/core/route';
import { createWorld, raiseIsland } from '../src/core/rules';
import {
  islandHeight,
  jettyHeightLocal,
  jettyOf,
  jettyTip,
  JETTY_HEIGHT,
  maxExtent,
  PLATEAU_HEIGHT,
  shapeFactor,
  stonesBetween,
} from '../src/core/terrain';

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
          expect(gap).toBeLessThan(1.2);
          expect(Math.abs(cur.top - prev.top)).toBeLessThan(0.3);
          expect(cur.radius).toBeGreaterThanOrEqual(1.15);
        }
      }
    }
  });
});

describe('island shapes', () => {
  it('differ from seed to seed and stay within their bounds', () => {
    const a = Array.from({ length: 12 }, (_, k) => shapeFactor(1.23, (k / 12) * Math.PI * 2));
    const b = Array.from({ length: 12 }, (_, k) => shapeFactor(7.89, (k / 12) * Math.PI * 2));
    expect(a).not.toEqual(b);
    for (let i = 0; i < SLOT_COUNT; i++) {
      for (let k = 0; k < 90; k++) {
        const f = shapeFactor(slotAt(i).seed, (k / 90) * Math.PI * 2);
        expect(f).toBeLessThanOrEqual(1.24 + 1e-9);
        expect(f).toBeGreaterThanOrEqual(0.76 - 1e-9);
      }
    }
  });
});

describe('jetties and the rowboat', () => {
  it('runs from the island top out over the water', () => {
    for (const island of [{ ...home, home: true }, ...Array.from({ length: 16 }, (_, i) => slotAt(i))]) {
      const j = jettyOf(island);
      const tip = jettyTip(island);
      expect(islandHeight(island, tip.x, tip.z)).toBeNull();
      expect(jettyHeightLocal(j, tip.x - island.x, tip.z - island.z)).toBe(JETTY_HEIGHT);
      const startX = Math.cos(j.angle) * (j.start + 0.1);
      const startZ = Math.sin(j.angle) * (j.start + 0.1);
      expect(jettyHeightLocal(j, startX, startZ)).toBeGreaterThan(PLATEAU_HEIGHT);
    }
  });

  it('rows around islands rather than through them', () => {
    const s = createWorld('Ash', 'Play', 0);
    const ids: string[] = [];
    let from = 'home';
    for (let i = 0; i < 14; i++) {
      const isl = raiseIsland(s, { name: `I${i}`, qualities: ['craft'], ora: 0, fromId: from }, 0);
      ids.push(isl.id);
      if (i % 3 === 2) from = isl.id;
    }
    for (const to of ids) {
      const pts = planRoute(s.islands, 'home', to);
      expect(pts.length).toBeGreaterThanOrEqual(4);
      // Check the middle legs (between pushing off and coming in) at many points.
      for (let k = 1; k < pts.length - 2; k++) {
        for (let t = 0; t <= 1; t += 0.05) {
          const x = pts[k].x + (pts[k + 1].x - pts[k].x) * t;
          const z = pts[k].z + (pts[k + 1].z - pts[k].z) * t;
          for (const isl of s.islands) {
            expect(Math.hypot(x - isl.x, z - isl.z)).toBeGreaterThan(maxExtent(isl) + 0.5);
          }
        }
      }
    }
  });
});
