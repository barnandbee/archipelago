import { describe, expect, it } from 'vitest';
import {
  addReflection,
  applyReturnTide,
  buildCapacity,
  canBuild,
  createWorld,
  dormantCount,
  freeOra,
  isBuildAwake,
  placeBuild,
  qualityValues,
  raiseIsland,
  releaseBuild,
  REWARDS,
  setIslandOra,
  STARTING_ORA,
} from '../src/core/rules';
import { parseWorld, exportWorld } from '../src/core/save';

const T0 = new Date(2026, 11, 9, 10, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

function world() {
  return createWorld('Ash', 'Play', T0);
}

describe('splitting Ora', () => {
  it('starts with all Ora free at Home', () => {
    const s = world();
    expect(s.oraTotal).toBe(STARTING_ORA);
    expect(freeOra(s)).toBe(STARTING_ORA);
  });

  it('cannot give an island more than the free Ora', () => {
    const s = world();
    const a = raiseIsland(s, { name: 'Work', qualities: ['craft'], ora: 7, fromId: 'home' }, T0);
    const b = raiseIsland(s, { name: 'Family', qualities: ['connection'], ora: 7, fromId: 'home' }, T0);
    expect(a.ora).toBe(7);
    expect(b.ora).toBe(3);
    expect(freeOra(s)).toBe(0);
    expect(setIslandOra(s, b.id, 9)).toBe(3);
    setIslandOra(s, a.id, 4);
    expect(setIslandOra(s, b.id, 9)).toBe(6);
    expect(freeOra(s)).toBe(0);
  });

  it('keeps totals exact through many small moves', () => {
    const s = world();
    const a = raiseIsland(s, { name: 'A', qualities: ['craft'], ora: 0, fromId: 'home' }, T0);
    for (let i = 0; i < 100; i++) setIslandOra(s, a.id, a.ora + 0.07);
    expect(a.ora + freeOra(s)).toBeCloseTo(STARTING_ORA, 6);
  });

  it('splits an island’s Ora evenly across the qualities it feeds', () => {
    const s = world();
    raiseIsland(s, { name: 'Studio', qualities: ['craft', 'purpose'], ora: 4, fromId: 'home' }, T0);
    raiseIsland(s, { name: 'Running', qualities: ['vitality'], ora: 2, fromId: 'home' }, T0);
    const q = qualityValues(s);
    expect(q.craft).toBe(2);
    expect(q.purpose).toBe(2);
    expect(q.vitality).toBe(2);
    expect(q.connection).toBe(0);
  });
});

describe('builds and dormancy', () => {
  it('holds one build per whole Ora and puts later builds to sleep when Ora leaves', () => {
    const s = world();
    const isl = raiseIsland(s, { name: 'Work', qualities: ['craft'], ora: 2.5, fromId: 'home' }, T0);
    expect(buildCapacity(isl)).toBe(2);
    const b1 = placeBuild(s, isl.id, { form: 'workshop', label: 'Desk', story: '', x: 1, z: 1, rot: 0 }, T0).build;
    const b2 = placeBuild(s, isl.id, { form: 'tower', label: 'Promotion', story: '', x: -1, z: 1, rot: 0 }, T0 + 1).build;
    expect(canBuild(isl)).toBe(false);
    expect(() => placeBuild(s, isl.id, { form: 'bench', label: 'x', story: '', x: 0, z: 2, rot: 0 }, T0)).toThrow();
    expect(dormantCount(isl, 1)).toBe(1);
    setIslandOra(s, isl.id, 1);
    expect(isBuildAwake(isl, b1)).toBe(true);
    expect(isBuildAwake(isl, b2)).toBe(false);
    setIslandOra(s, isl.id, 2);
    expect(isBuildAwake(isl, b2)).toBe(true);
  });

  it('lets milestones stand regardless of Ora', () => {
    const s = world();
    const isl = raiseIsland(s, { name: 'Work', qualities: ['craft'], ora: 0, fromId: 'home' }, T0);
    const { build, reward } = placeBuild(
      s,
      isl.id,
      { form: 'stone', label: 'First job', story: '', x: 0, z: 3, rot: 0, milestone: true },
      T0,
    );
    expect(isBuildAwake(isl, build)).toBe(true);
    expect(reward).toBe(REWARDS.milestone);
  });

  it('moves released builds to the archive', () => {
    const s = world();
    const isl = raiseIsland(s, { name: 'Band', qualities: ['custom'], ora: 1, fromId: 'home' }, T0);
    const { build } = placeBuild(s, isl.id, { form: 'bell', label: 'Gigging', story: '', x: 0, z: 3, rot: 0 }, T0);
    releaseBuild(s, isl.id, build.id, 'Thank you for the Friday nights', T0);
    expect(isl.builds).toHaveLength(0);
    expect(s.released[0].note).toContain('Friday');
    expect(s.released[0].islandName).toBe('Band');
  });
});

describe('growing Ora', () => {
  it('rewards the first few reflections each day, then keeps them without reward', () => {
    const s = world();
    let earned = 0;
    for (let i = 0; i < 5; i++) {
      earned += addReflection(s, { islandId: 'home', prompt: 'p', text: 't' }, T0 + i).reward;
    }
    expect(earned).toBeCloseTo(REWARDS.reflection * REWARDS.reflectionsPerDay, 6);
    expect(s.reflections).toHaveLength(5);
    expect(addReflection(s, { islandId: 'home', prompt: 'p', text: 't' }, T0 + DAY).reward).toBe(REWARDS.reflection);
  });

  it('brings a small capped tide for time away', () => {
    const s = world();
    expect(applyReturnTide(s, T0 + DAY * 0.5)).toBe(0);
    expect(applyReturnTide(s, T0 + DAY * 2.5)).toBeCloseTo(0.2, 6);
    expect(applyReturnTide(s, T0 + DAY * 40)).toBe(REWARDS.returnMax);
  });
});

describe('saving', () => {
  it('round-trips through export and import', () => {
    const s = world();
    const isl = raiseIsland(s, { name: 'Work', qualities: ['craft', 'purpose'], ora: 3, fromId: 'home' }, T0);
    placeBuild(s, isl.id, { form: 'lighthouse', label: 'Lead the team', story: 'Some day', x: 2, z: 1, rot: 1 }, T0);
    addReflection(s, { islandId: isl.id, prompt: 'p', text: 'hello' }, T0);
    const back = parseWorld(exportWorld(s));
    expect(back).toEqual(JSON.parse(JSON.stringify(s)));
  });

  it('rejects files that are not worlds', () => {
    expect(() => parseWorld('{"hello":1}')).toThrow();
    expect(() => parseWorld('not json')).toThrow();
  });
});
