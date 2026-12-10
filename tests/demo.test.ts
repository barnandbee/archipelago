import { describe, expect, it } from 'vitest';
import { createDemoWorld } from '../src/core/demo';
import { allocatedOra, upkeepOra } from '../src/core/rules';
import { exportWorld, parseWorld } from '../src/core/save';
import { tagUses } from '../src/core/tags';

describe('demo world', () => {
  it('fits inside its Ora with upkeep and survives a save round trip', () => {
    const state = createDemoWorld(Date.UTC(2026, 0, 1));
    expect(upkeepOra(state) + allocatedOra(state)).toBeLessThanOrEqual(state.oraTotal + 1e-9);
    for (const island of state.islands) expect((island.ora * 2) % 1).toBe(0);
    expect(state.tags.length).toBeGreaterThan(0);
    expect(tagUses(state, state.tags[0].id).length).toBeGreaterThan(1);

    const again = parseWorld(exportWorld(state));
    expect(again.islands.map((i) => i.ora)).toEqual(state.islands.map((i) => i.ora));
    expect(again.tags).toEqual(state.tags);
  });
});
