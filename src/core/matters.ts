// Equilibrium: what matters, set against where the Ora goes. The player says how
// much each island matters to them (1 to 5). Each island's share of that is
// compared with its share of the Ora given to islands, so gaps show: an island
// that matters a lot but gets little, or one that takes more than it matters.
// The aim is equilibrium: every island rated and every gap about right.

import { isVisiting } from './rules';
import type { Island, WorldState } from './types';

export const MATTERS_MAX = 5;
/** Shares closer than this count as about right. */
export const MATTERS_EVEN = 0.08;

export type MattersGap = 'less' | 'more' | 'even';

export interface MattersRow {
  island: Island;
  /** 1..5, or undefined if not rated yet. */
  matters?: number;
  /** Its share of everything rated, 0..1, or null if not rated. */
  mattersShare: number | null;
  /** Its share of the Ora given to islands, 0..1. */
  oraShare: number;
  /** How its Ora compares with how much it matters, or null if not rated. */
  gap: MattersGap | null;
}

/** The islands that can be weighed: the player's own, not Home or temporary ones. */
export function weighedIslands(state: WorldState): Island[] {
  return state.islands.filter((i) => !i.home && !isVisiting(i));
}

export function setMatters(state: WorldState, islandId: string, value: number): void {
  const island = weighedIslands(state).find((i) => i.id === islandId);
  if (!island) return;
  const v = Math.round(value);
  if (v >= 1 && v <= MATTERS_MAX) island.matters = v;
  else delete island.matters;
}

export function allRated(state: WorldState): boolean {
  const islands = weighedIslands(state);
  return islands.length > 0 && islands.every((i) => i.matters !== undefined);
}

export function mattersRows(state: WorldState): MattersRow[] {
  const islands = weighedIslands(state);
  const mattersTotal = islands.reduce((s, i) => s + (i.matters ?? 0), 0);
  const oraTotal = islands.reduce((s, i) => s + i.ora, 0);
  return islands.map((island) => {
    const oraShare = oraTotal > 0 ? island.ora / oraTotal : 0;
    if (island.matters === undefined || mattersTotal === 0) {
      return { island, mattersShare: null, oraShare, gap: null };
    }
    const mattersShare = island.matters / mattersTotal;
    const diff = oraShare - mattersShare;
    const gap: MattersGap = diff <= -MATTERS_EVEN ? 'less' : diff >= MATTERS_EVEN ? 'more' : 'even';
    return { island, matters: island.matters, mattersShare, oraShare, gap };
  });
}

/** A short line for the journal, e.g. "The studio 4, Running 2". */
export function mattersSummary(state: WorldState): string {
  return weighedIslands(state)
    .filter((i) => i.matters !== undefined)
    .map((i) => `${i.name} ${i.matters}`)
    .join(', ');
}

export type EquilibriumStatus =
  /** No islands to weigh yet. */
  | 'none'
  /** Islands, but none rated. */
  | 'unrated'
  /** Some islands rated, some not. */
  | 'partial'
  /** Every island rated and every gap about right. */
  | 'balanced'
  /** Every island rated, with at least one gap. */
  | 'off';

export interface Equilibrium {
  status: EquilibriumStatus;
  less: string[];
  more: string[];
  unrated: string[];
}

/** Where the player stands against the aim of equilibrium. */
export function equilibrium(state: WorldState): Equilibrium {
  const rows = mattersRows(state);
  const less = rows.filter((r) => r.gap === 'less').map((r) => r.island.name);
  const more = rows.filter((r) => r.gap === 'more').map((r) => r.island.name);
  const unrated = rows.filter((r) => r.gap === null).map((r) => r.island.name);
  let status: EquilibriumStatus;
  if (!rows.length) status = 'none';
  else if (unrated.length === rows.length) status = 'unrated';
  else if (unrated.length) status = 'partial';
  else status = less.length || more.length ? 'off' : 'balanced';
  return { status, less, more, unrated };
}

/** In equilibrium with at least two islands, so it means something. */
export function inEquilibrium(state: WorldState): boolean {
  return weighedIslands(state).length >= 2 && equilibrium(state).status === 'balanced';
}
