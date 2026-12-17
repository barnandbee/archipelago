import { describe, expect, it } from 'vitest';
import { formDef } from '../src/core/forms';
import { defaultPrefs, messageTime, parsePrefs } from '../src/core/prefs';
import { createWorld, placeBuild, raiseIsland, setIslandOra } from '../src/core/rules';
import { buildSpotOk, findBuildSpot } from '../src/core/spots';
import { onPlateau } from '../src/core/terrain';

const T0 = new Date(2026, 11, 17, 9, 0, 0).getTime();

describe('accessibility settings', () => {
  it('start off, except calm motion when the device asks for it', () => {
    const plain = defaultPrefs(false);
    expect(Object.values(plain).filter((v) => v === true)).toHaveLength(0);
    expect(plain.textSize).toBe('standard');
    expect(defaultPrefs(true).calm).toBe(true);
  });

  it('keep stored choices and ignore nonsense', () => {
    const p = parsePrefs(JSON.stringify({ textSize: 'largest', contrast: true, calm: false, tabMoves: 'yes', extra: 1 }), true);
    expect(p.textSize).toBe('largest');
    expect(p.contrast).toBe(true);
    // Stored "off" wins over the device setting.
    expect(p.calm).toBe(false);
    expect(p.tabMoves).toBe(false);
    expect(parsePrefs('{not json', false)).toEqual(defaultPrefs(false));
    expect(parsePrefs(JSON.stringify({ textSize: 'huge' }), false).textSize).toBe('standard');
    expect(parsePrefs(JSON.stringify({ textSize: 'toString' }), false).textSize).toBe('standard');
  });

  it('keep messages up longer when asked', () => {
    expect(messageTime({ longMessages: true })).toBeGreaterThan(messageTime({ longMessages: false }));
  });
});

describe('finding a spot for a build', () => {
  it('finds valid spots until the island is full', () => {
    const state = createWorld('Sam', 'Play', T0);
    const island = raiseIsland(state, { name: 'Work', qualities: ['craft'], ora: 1, fromId: state.islands[0].id }, T0);
    setIslandOra(state, island.id, 8);
    const radius = formDef('sapling').radius;
    let placed = 0;
    for (let i = 0; i < 40; i++) {
      const spot = findBuildSpot(island, radius);
      if (!spot) break;
      expect(buildSpotOk(island, spot.x, spot.z, radius)).toBe(true);
      expect(onPlateau(island, spot.x, spot.z, 0.9)).toBe(true);
      // Place it straight onto the island's list, as the game does once a spot is chosen.
      island.builds.push({ id: `b${i}`, form: 'sapling', label: `Sapling ${i}`, story: '', x: spot.x, z: spot.z, rot: spot.rot, createdAt: T0, tags: [] });
      placed++;
    }
    expect(placed).toBeGreaterThan(3);
    // Every spot it chose is clear of the others.
    for (const a of island.builds)
      for (const b of island.builds) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(radius * 2);
  });

  it('gives a spot that placeBuild accepts', () => {
    const state = createWorld('Sam', 'Play', T0);
    const island = raiseIsland(state, { name: 'Work', qualities: ['craft'], ora: 1, fromId: state.islands[0].id }, T0);
    const spot = findBuildSpot(island, formDef('sapling').radius)!;
    expect(() =>
      placeBuild(state, island.id, { form: 'sapling', label: 'First', story: '', x: spot.x, z: spot.z, rot: spot.rot, tags: [] }, T0),
    ).not.toThrow();
  });
});
