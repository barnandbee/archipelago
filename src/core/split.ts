import { FREE_COLOR, QUALITIES, qualityName } from './qualities';
import { freeOra, islandCount, qualityValues, upkeepOra } from './rules';
import type { QualityId, WorldState } from './types';

export interface OraPart {
  kind: 'quality' | 'upkeep' | 'free';
  /** For qualities: which one, so it can carry its own pattern as well as its colour. */
  id?: QualityId;
  name: string;
  color: string;
  value: number;
}

export const UPKEEP_COLOR = '#c6bdab';

/**
 * How the whole of the player's Ora is split, in the order the HUD bar and
 * Home's flag show it: each quality, then upkeep, then what rests free.
 */
export function oraSplit(state: WorldState): OraPart[] {
  const values = qualityValues(state);
  const parts: OraPart[] = QUALITIES.filter((q) => values[q.id] > 0.001).map((q) => ({
    kind: 'quality',
    id: q.id,
    name: qualityName(q.id, state),
    color: q.color,
    value: values[q.id],
  }));
  const upkeep = upkeepOra(state);
  const n = islandCount(state);
  if (upkeep > 0.001) parts.push({ kind: 'upkeep', name: `Keeping ${n} island${n === 1 ? '' : 's'} going`, color: UPKEEP_COLOR, value: upkeep });
  const free = freeOra(state);
  if (free > 0.001) parts.push({ kind: 'free', name: 'Free, resting at Home', color: FREE_COLOR, value: free });
  return parts;
}
