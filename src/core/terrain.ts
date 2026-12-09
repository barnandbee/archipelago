import { noise2, rng, smoothstep } from './random';
import type { Island } from './types';

/** The parts of an island that decide its shape. */
export type IslandShape = Pick<Island, 'x' | 'z' | 'radius' | 'seed'>;

export const PLATEAU_HEIGHT = 1.2;
const SHORE_HEIGHT = -0.7;
const PLATEAU_FRACTION = 0.8;
const SHORE_FRACTION = 1.08;

/** Wobble so islands are organic rather than circular. */
export function shapeFactor(seed: number, angle: number): number {
  return (
    1 +
    0.11 * Math.sin(3 * angle + seed * 1.7) +
    0.06 * Math.sin(5 * angle + seed * 3.1) +
    0.04 * Math.sin(2 * angle + seed * 0.7)
  );
}

export function plateauRadius(island: IslandShape, angle: number): number {
  return island.radius * PLATEAU_FRACTION * shapeFactor(island.seed, angle);
}

export function shoreRadius(island: IslandShape, angle: number): number {
  return island.radius * SHORE_FRACTION * shapeFactor(island.seed, angle);
}

/** Largest extent of the island in any direction. */
export function maxExtent(island: Pick<Island, 'radius'>): number {
  return island.radius * SHORE_FRACTION * 1.21;
}

/**
 * Ground height at a point relative to the island centre, or null if the point
 * is past the shore. The mesh and the collision both use this, so what you see
 * is what you stand on.
 */
export function islandHeightLocal(island: IslandShape, lx: number, lz: number): number | null {
  const r = Math.hypot(lx, lz);
  const angle = Math.atan2(lz, lx);
  const sf = shapeFactor(island.seed, angle);
  const rp = island.radius * PLATEAU_FRACTION * sf;
  const rs = island.radius * SHORE_FRACTION * sf;
  if (r > rs) return null;
  if (r <= rp) {
    const hills = noise2(island.seed, lx * 0.21, lz * 0.21) * 0.5;
    // Flat around the beacon at the centre, flat again at the edge so the slope is even.
    const fade = smoothstep(2.2, 4.5, r) * (1 - smoothstep(rp * 0.72, rp, r));
    return PLATEAU_HEIGHT + Math.max(-0.15, hills) * fade;
  }
  const t = (r - rp) / (rs - rp);
  return PLATEAU_HEIGHT + (SHORE_HEIGHT - PLATEAU_HEIGHT) * smoothstep(0, 1, t);
}

export function islandHeight(island: IslandShape, x: number, z: number): number | null {
  return islandHeightLocal(island, x - island.x, z - island.z);
}

/** True if a local point is on the flat-ish top, with some margin from the edge. */
export function onPlateau(island: IslandShape, lx: number, lz: number, margin = 0.9): boolean {
  const r = Math.hypot(lx, lz);
  return r <= plateauRadius(island, Math.atan2(lz, lx)) * margin;
}

export interface Stone {
  x: number;
  z: number;
  top: number;
  radius: number;
}

/**
 * Stepping stones from one island to another. Deterministic: derived from the
 * two islands, so they never need saving.
 */
export function stonesBetween(a: IslandShape, b: IslandShape, others: IslandShape[] = []): Stone[] {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.001) return [];
  const ux = dx / d;
  const uz = dz / d;
  const angleA = Math.atan2(uz, ux);
  const angleB = Math.atan2(-uz, -ux);
  const startDist = plateauRadius(a, angleA) * 0.97;
  const endDist = d - plateauRadius(b, angleB) * 0.97;
  const gap = endDist - startDist;
  if (gap <= 2.2) return [];
  const count = Math.max(1, Math.ceil(gap / 3.3) - 1);
  const step = gap / (count + 1);
  const rand = rng(Math.floor(a.seed * 1000 + b.seed * 7919));
  const stones: Stone[] = [];
  for (let i = 1; i <= count; i++) {
    const along = startDist + step * i;
    const side = (rand() - 0.5) * 1.0;
    const x = a.x + ux * along - uz * side;
    const z = a.z + uz * along + ux * side;
    const insideOther = [a, b, ...others].some((isl) => {
      const h = islandHeight(isl, x, z);
      return h !== null && h > -0.2;
    });
    if (insideOther) continue;
    stones.push({
      x,
      z,
      top: PLATEAU_HEIGHT - 0.25 + Math.sin(i * 1.9 + a.seed) * 0.32,
      radius: 0.85 + rand() * 0.3,
    });
  }
  return stones;
}
