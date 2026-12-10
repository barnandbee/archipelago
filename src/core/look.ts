// How an island looks, picked from its seed so every island is a little
// different without the player choosing: grass tone, which trees grow there,
// how many, and how many rocks line the shore. Home keeps the classic look.

import { rng } from './random';
import type { Island } from './types';

export type TreeKind = 'pine' | 'round' | 'birch' | 'cypress' | 'autumn' | 'blossom';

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

const HOME_LOOK: IslandLook = {
  grass: GRASSES[0],
  sand: SANDS[0],
  trees: MIXES[0],
  treeDensity: 1,
  rocks: 6,
  leafJitter: 0.4,
};

const cache = new Map<number, IslandLook>();

export function islandLook(island: Pick<Island, 'seed' | 'home'>): IslandLook {
  if (island.home) return HOME_LOOK;
  let look = cache.get(island.seed);
  if (look) return look;
  const rand = rng(Math.floor(island.seed * 4513) + 29);
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length) % list.length];
  look = {
    grass: pick(GRASSES),
    sand: pick(SANDS),
    trees: pick(MIXES),
    treeDensity: 0.7 + rand() * 0.6,
    rocks: 3 + Math.floor(rand() * 7),
    leafJitter: 0.3 + rand() * 0.7,
  };
  cache.set(island.seed, look);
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
