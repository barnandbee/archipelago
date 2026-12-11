import { noise2, rng, smoothstep } from './random';
import type { Island } from './types';

/** The parts of an island that decide its shape. */
export type IslandShape = Pick<Island, 'x' | 'z' | 'radius' | 'seed'>;

export const PLATEAU_HEIGHT = 1.2;
const SHORE_HEIGHT = -0.7;
const PLATEAU_FRACTION = 0.8;
const SHORE_FRACTION = 1.08;
/** The outline never strays more than this fraction from the island's radius. */
const MAX_WOBBLE = 0.24;

interface ShapeCoefficients {
  amps: number[];
  phases: number[];
  hillAmp: number;
  hillFreq: number;
}

const HARMONICS = [2, 3, 4, 5];
const shapeCache = new Map<number, ShapeCoefficients>();

/**
 * Each island's seed picks its own mix of lobes and hills, so no two islands
 * share an outline. Cached because terrain height is asked for constantly.
 */
function shapeOf(seed: number): ShapeCoefficients {
  let c = shapeCache.get(seed);
  if (c) return c;
  const rand = rng(Math.floor(seed * 7919) + 101);
  const amps = [0.02 + rand() * 0.08, 0.03 + rand() * 0.08, rand() * 0.05, 0.02 + rand() * 0.04];
  const sum = amps.reduce((a, b) => a + b, 0);
  if (sum > MAX_WOBBLE) for (let i = 0; i < amps.length; i++) amps[i] *= MAX_WOBBLE / sum;
  c = {
    amps,
    phases: HARMONICS.map(() => rand() * Math.PI * 2),
    hillAmp: 0.32 + rand() * 0.42,
    hillFreq: 0.17 + rand() * 0.08,
  };
  shapeCache.set(seed, c);
  return c;
}

/** Wobble so islands are organic rather than circular. */
export function shapeFactor(seed: number, angle: number): number {
  const c = shapeOf(seed);
  let f = 1;
  for (let i = 0; i < HARMONICS.length; i++) f += c.amps[i] * Math.sin(HARMONICS[i] * angle + c.phases[i]);
  return f;
}

export function plateauRadius(island: IslandShape, angle: number): number {
  return island.radius * PLATEAU_FRACTION * shapeFactor(island.seed, angle);
}

export function shoreRadius(island: IslandShape, angle: number): number {
  return island.radius * SHORE_FRACTION * shapeFactor(island.seed, angle);
}

/** Largest extent of the island in any direction. */
export function maxExtent(island: Pick<Island, 'radius'>): number {
  return island.radius * SHORE_FRACTION * (1 + MAX_WOBBLE);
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
    const shape = shapeOf(island.seed);
    const hills = noise2(island.seed, lx * shape.hillFreq, lz * shape.hillFreq) * shape.hillAmp;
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

const STONE_SPACING = 3.3;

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
  // Big, nearly level stones in a fairly straight line: a hop each, with room
  // to slip off if you are careless, but forgiving on a phone.
  const count = Math.max(1, Math.ceil(gap / STONE_SPACING) - 1);
  const step = gap / (count + 1);
  const rand = rng(Math.floor(a.seed * 1000 + b.seed * 7919));
  const stones: Stone[] = [];
  for (let i = 1; i <= count; i++) {
    const along = startDist + step * i;
    const side = (rand() - 0.5) * 0.5;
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
      top: PLATEAU_HEIGHT - 0.3 + Math.sin(i * 1.9 + a.seed) * 0.12,
      radius: 1.15 + rand() * 0.25,
    });
  }
  return stones;
}

// ---------------------------------------------------------------- jetties

export interface Jetty {
  /** Direction the jetty points, from the island centre outward. */
  angle: number;
  /** Distances from the island centre: where the deck begins, starts to slope, meets the shore and ends. */
  start: number;
  slope: number;
  shore: number;
  end: number;
  width: number;
}

/** Deck height at the end of a jetty, just above the water. */
export const JETTY_HEIGHT = 0.45;
const HOME_JETTY_ANGLE = -0.75 * Math.PI;

/**
 * Every island has a jetty. Home's points into a gap between the first ring
 * of islands; the others point sideways from the direction of Home, so they
 * stay clear of the stepping stones that lead back.
 */
export function jettyOf(island: IslandShape & { home?: boolean }): Jetty {
  let angle = HOME_JETTY_ANGLE;
  if (!island.home && Math.hypot(island.x, island.z) > 0.01) {
    const toHome = Math.atan2(-island.z, -island.x);
    const side = Math.floor(island.seed * 10) % 2 === 0 ? 1 : -1;
    angle = toHome + side * 1.75;
  }
  const rp = plateauRadius(island, angle);
  const rs = shoreRadius(island, angle);
  return { angle, start: rp * 0.82, slope: rp, shore: rs * 0.97, end: rs + 3.4, width: 1.7 };
}

/** Deck height at a local point, or null if the point is not on the jetty. */
export function jettyHeightLocal(j: Jetty, lx: number, lz: number): number | null {
  const ux = Math.cos(j.angle);
  const uz = Math.sin(j.angle);
  const along = lx * ux + lz * uz;
  const across = -lx * uz + lz * ux;
  if (along < j.start || along > j.end || Math.abs(across) > j.width / 2) return null;
  const top = PLATEAU_HEIGHT + 0.06;
  if (along <= j.slope) return top;
  if (along >= j.shore) return JETTY_HEIGHT;
  return top + (JETTY_HEIGHT - top) * ((along - j.slope) / (j.shore - j.slope));
}

/** A world-space point on an island's jetty, given distance along it and to its side. */
export function jettyPoint(island: IslandShape & { home?: boolean }, along: number, across = 0): { x: number; z: number } {
  const j = jettyOf(island);
  const ux = Math.cos(j.angle);
  const uz = Math.sin(j.angle);
  return { x: island.x + ux * along - uz * across, z: island.z + uz * along + ux * across };
}

/**
 * Where the rowboat ties up beside the end of the jetty. `heading` is where
 * its bow points (towards land); `out` is the way to open water.
 */
export function mooringOf(island: IslandShape & { home?: boolean }): { x: number; z: number; heading: number; out: number } {
  const j = jettyOf(island);
  const p = jettyPoint(island, j.end - 1.4, j.width / 2 + 0.85);
  return { ...p, heading: j.angle + Math.PI, out: j.angle };
}

/** The spot at the end of the jetty where you get in and out of the boat. */
export function jettyTip(island: IslandShape & { home?: boolean }): { x: number; z: number } {
  const j = jettyOf(island);
  return jettyPoint(island, j.end - 0.9, 0);
}

// ---------------------------------------------------------------- Home's wardrobe

const WARDROBE_ANGLES = [-0.26, 0.79, 2.88];

/** Where the Ora flag stands on Home, in Home's local coordinates: behind the well, seen on arrival. */
export const FLAG_SPOT = { x: 2.6, z: -3.7 };

/** Where the tapestry table stands on Home: left of the well as you arrive. */
export const TAPESTRY_SPOT = { x: -4.4, z: -0.3 };

/**
 * Where the wardrobe stands on Home: the first of a few spots, all in gaps
 * between the paths to the first islands, that no build already occupies.
 */
export function wardrobeSpot(home: Pick<Island, 'x' | 'z' | 'radius' | 'seed' | 'builds'>): { x: number; z: number } {
  const r = 5.2;
  for (const a of WARDROBE_ANGLES) {
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (home.builds.every((b) => Math.hypot(b.x - x, b.z - z) > 2.4)) return { x, z };
  }
  return { x: Math.cos(WARDROBE_ANGLES[0]) * r, z: Math.sin(WARDROBE_ANGLES[0]) * r };
}
