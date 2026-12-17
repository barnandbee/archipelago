// Where a new build may stand on an island, and finding such a spot without
// walking there (for players who use the Go to list instead of steering).

import { formDef } from './forms';
import { jettyOf, onPlateau, wardrobeSpot } from './terrain';
import type { Island } from './types';

/** Whether a build of this radius can stand at (lx, lz), measured from the island's centre. */
export function buildSpotOk(island: Island, lx: number, lz: number, radius: number): boolean {
  const clearOfBeacon = Math.hypot(lx, lz) > (island.home ? 3.2 : 2.4) + radius * 0.6;
  const clearOfBuilds = island.builds.every((b) => Math.hypot(b.x - lx, b.z - lz) > formDef(b.form).radius + radius + 0.35);
  // Keep the jetty's landing and Home's wardrobe free.
  const j = jettyOf(island);
  const along = lx * Math.cos(j.angle) + lz * Math.sin(j.angle);
  const across = -lx * Math.sin(j.angle) + lz * Math.cos(j.angle);
  const clearOfJetty = along < j.start - radius - 0.8 || Math.abs(across) > j.width / 2 + radius + 0.5;
  const w = island.home ? wardrobeSpot(island) : null;
  const clearOfWardrobe = !w || Math.hypot(lx - w.x, lz - w.z) > radius + 1.4;
  return onPlateau(island, lx, lz, 0.9) && clearOfBeacon && clearOfBuilds && clearOfJetty && clearOfWardrobe;
}

/**
 * A free spot for a build, nearest the beacon first, starting on the side the
 * jetty faces so it is in view when you arrive. Null if the island is full.
 */
export function findBuildSpot(island: Island, radius: number): { x: number; z: number; rot: number } | null {
  const start = jettyOf(island).angle + Math.PI / 3;
  const inner = (island.home ? 3.2 : 2.4) + radius * 0.6 + 0.3;
  for (let r = inner; r < island.radius; r += 0.5) {
    for (let k = 0; k < 18; k++) {
      // 0, +20°, -20°, +40°, ... around the starting side.
      const step = Math.ceil(k / 2) * (k % 2 ? 1 : -1);
      const a = start + (step * Math.PI) / 9;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (buildSpotOk(island, x, z, radius)) return { x, z, rot: Math.atan2(x, z) };
    }
  }
  return null;
}
