// How an island looks, picked from its seed so every island is a little
// different without the player choosing: grass tone, which trees grow there,
// how many, and how many rocks line the shore. Home keeps the classic look.
// Islands that arrive with an exercise have a look of their own: cooler grass
// and lantern and mushroom trees, so they read as visitors.

import { rng } from './random';
import type { Island } from './types';

export type TreeKind = 'pine' | 'round' | 'birch' | 'cypress' | 'autumn' | 'blossom' | 'lantern' | 'mushroom';

export interface IslandLook {
  grass: string;
  sand: string;
  /** Tree kinds that grow here, with weights. */
  trees: { kind: TreeKind; weight: number }[];
  /** Multiplier on how many trees grow. */
  treeDensity: number;
  rocks: number;
  /** Small per-tree colour wobble, 0..1. */
  leafJitter: number;
}

const GRASSES = ['#8cc663', '#9ccc5c', '#7fbf6a', '#a3c95a', '#86c47a', '#94c26b', '#7cba5e'];
const SANDS = ['#ecd9a4', '#efdcae', '#e8d29a', '#f0e0b6'];

const MIXES: { kind: TreeKind; weight: number }[][] = [
  [
    { kind: 'pine', weight: 0.45 },
    { kind: 'round', weight: 0.55 },
  ],
  [
    { kind: 'birch', weight: 0.6 },
    { kind: 'round', weight: 0.4 },
  ],
  [
    { kind: 'cypress', weight: 0.5 },
    { kind: 'round', weight: 0.3 },
    { kind: 'blossom', weight: 0.2 },
  ],
  [
    { kind: 'autumn', weight: 0.55 },
    { kind: 'birch', weight: 0.25 },
    { kind: 'pine', weight: 0.2 },
  ],
  [
    { kind: 'pine', weight: 0.75 },
    { kind: 'birch', weight: 0.25 },
  ],
  [
    { kind: 'blossom', weight: 0.4 },
    { kind: 'round', weight: 0.6 },
  ],
  [
    { kind: 'round', weight: 0.5 },
    { kind: 'autumn', weight: 0.25 },
    { kind: 'cypress', weight: 0.25 },
  ],
];

const VISITOR_GRASSES = ['#7ec4a6', '#86c2b4', '#8fc79d'];
const VISITOR_SANDS = ['#f2e6c9', '#efe3cf'];
const VISITOR_MIXES: { kind: TreeKind; weight: number }[][] = [
  [
    { kind: 'lantern', weight: 0.55 },
    { kind: 'mushroom', weight: 0.25 },
    { kind: 'birch', weight: 0.2 },
  ],
  [
    { kind: 'mushroom', weight: 0.45 },
    { kind: 'lantern', weight: 0.4 },
    { kind: 'cypress', weight: 0.15 },
  ],
];

const HOME_LOOK: IslandLook = {
  grass: GRASSES[0],
  sand: SANDS[0],
  trees: MIXES[0],
  treeDensity: 1,
  rocks: 6,
  leafJitter: 0.4,
};

const cache = new Map<string, IslandLook>();

export function islandLook(island: Pick<Island, 'seed' | 'home' | 'coach'>): IslandLook {
  if (island.home) return HOME_LOOK;
  const visitor = !!island.coach;
  const key = `${island.seed}|${visitor}`;
  let look = cache.get(key);
  if (look) return look;
  const rand = rng(Math.floor(island.seed * 4513) + 29);
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length) % list.length];
  look = {
    grass: pick(visitor ? VISITOR_GRASSES : GRASSES),
    sand: pick(visitor ? VISITOR_SANDS : SANDS),
    trees: pick(visitor ? VISITOR_MIXES : MIXES),
    treeDensity: 0.7 + rand() * 0.6,
    rocks: 3 + Math.floor(rand() * 7),
    leafJitter: 0.3 + rand() * 0.7,
  };
  cache.set(key, look);
  return look;
}

export function pickTree(look: IslandLook, r: number): TreeKind {
  const total = look.trees.reduce((s, t) => s + t.weight, 0);
  let x = r * total;
  for (const t of look.trees) {
    x -= t.weight;
    if (x <= 0) return t.kind;
  }
  return look.trees[look.trees.length - 1].kind;
}
