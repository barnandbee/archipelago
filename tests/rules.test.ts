import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE } from '../src/core/appearance';
import { oraSplit } from '../src/core/split';
import {
  addReflection,
  applyReturnTide,
  buildCapacity,
  canBuild,
  canRaiseIsland,
  createWorld,
  dormantCount,
  freeOra,
  grantOra,
  growthFor,
  isBuildAwake,
  islandNameById,
  islandVitality,
  ISLAND_UPKEEP,
  placeBuild,
  qualityValues,
  raiseIsland,
  releaseBuild,
  releaseIsland,
  REWARDS,
  setIslandOra,
  STARTING_ORA,
  upkeepOra,
} from '../src/core/rules';
import { parseWorld, exportWorld } from '../src/core/save';
import { createTag, deleteTag, tagUses, toggleBuildTag } from '../src/core/tags';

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

  it('cannot give an island more than the free Ora, after upkeep', () => {
    const s = world();
    const a = raiseIsland(s, { name: 'Work', qualities: ['craft'], ora: 7, fromId: 'home' }, T0);
    const b = raiseIsland(s, { name: 'Family', qualities: ['connection'], ora: 7, fromId: 'home' }, T0);
    expect(a.ora).toBe(7);
    // 10 - 2 × 0.5 upkeep - 7 = 2 left for Family.
    expect(upkeepOra(s)).toBe(1);
    expect(b.ora).toBe(2);
    expect(freeOra(s)).toBe(0);
    expect(setIslandOra(s, b.id, 9)).toBe(2);
    setIslandOra(s, a.id, 4);
    expect(setIslandOra(s, b.id, 9)).toBe(5);
    expect(freeOra(s)).toBe(0);
  });

  it('charges upkeep for every island and refuses a new one without it', () => {
    const s = world();
    raiseIsland(s, { name: 'A', qualities: ['craft'], ora: 9.5, fromId: 'home' }, T0);
    expect(freeOra(s)).toBe(0);
    expect(canRaiseIsland(s)).toBe(false);
    expect(() => raiseIsland(s, { name: 'B', qualities: ['craft'], ora: 0, fromId: 'home' }, T0)).toThrow(/keep it going/);
  });

  it('moves Ora in half steps and leaves odd remainders resting at Home', () => {
    const s = world();
    const a = raiseIsland(s, { name: 'A', qualities: ['craft'], ora: 0, fromId: 'home' }, T0);
    expect(setIslandOra(s, a.id, 1.3)).toBe(1.5);
    expect(setIslandOra(s, a.id, 1.2)).toBe(1);
    addReflection(s, { islandId: 'home', prompt: 'p', text: 't' }, T0);
    // 10.2 total, 0.5 upkeep: the most A can hold is 9.5, and 0.2 rests at Home.
    expect(setIslandOra(s, a.id, 20)).toBe(9.5);
    expect(freeOra(s)).toBeCloseTo(0.2, 6);
  });

  it('keeps totals exact through many moves', () => {
    const s = world();
    const a = raiseIsland(s, { name: 'A', qualities: ['craft'], ora: 0, fromId: 'home' }, T0);
    const b = raiseIsland(s, { name: 'B', qualities: ['craft'], ora: 0, fromId: 'home' }, T0);
    for (let i = 0; i < 200; i++) setIslandOra(s, i % 3 ? a.id : b.id, ((i * 7) % 19) * 0.5);
    expect(a.ora + b.ora + freeOra(s) + upkeepOra(s)).toBeCloseTo(STARTING_ORA, 6);
    expect((a.ora * 2) % 1).toBe(0);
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
  it('holds one build to start plus one per whole Ora, and puts later builds to sleep when Ora leaves', () => {
    const s = world();
    const fresh = raiseIsland(s, { name: 'New', qualities: ['custom'], ora: 0, fromId: 'home' }, T0);
    expect(buildCapacity(fresh)).toBe(1);
    expect(canBuild(fresh)).toBe(true);
    const isl = raiseIsland(s, { name: 'Work', qualities: ['craft'], ora: 1.5, fromId: 'home' }, T0);
    expect(buildCapacity(isl)).toBe(2);
    const b1 = placeBuild(s, isl.id, { form: 'workshop', label: 'Desk', story: '', x: 1, z: 1, rot: 0 }, T0).build;
    const b2 = placeBuild(s, isl.id, { form: 'tower', label: 'Promotion', story: '', x: -1, z: 1, rot: 0 }, T0 + 1).build;
    expect(canBuild(isl)).toBe(false);
    expect(() => placeBuild(s, isl.id, { form: 'bench', label: 'x', story: '', x: 0, z: 2, rot: 0 }, T0)).toThrow();
    expect(dormantCount(isl, 0.5)).toBe(1);
    setIslandOra(s, isl.id, 0.5);
    expect(isBuildAwake(isl, b1)).toBe(true);
    expect(isBuildAwake(isl, b2)).toBe(false);
    setIslandOra(s, isl.id, 1);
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
  it('slows growth as the total rises', () => {
    expect(growthFor(10, 0.2)).toBe(0.2);
    expect(growthFor(11.9, 0.5)).toBe(0.3);
    expect(growthFor(13, 1)).toBe(0.5);
    expect(growthFor(14.8, 1)).toBe(0.32);
    expect(growthFor(20, 0.5)).toBe(0.1);
    const s = world();
    s.oraTotal = 16;
    expect(grantOra(s, 1, 'exercise', 'x', T0)).toBe(0.2);
    expect(grantOra(s, 1, 'start', 'x', T0)).toBe(1);
  });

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

describe('letting an island go', () => {
  it('sends its builds to the driftwood, returns its Ora and rejoins its children', () => {
    const s = world();
    const a = raiseIsland(s, { name: 'Old job', qualities: ['craft'], ora: 2, fromId: 'home' }, T0);
    const b = raiseIsland(s, { name: 'Side project', qualities: ['purpose'], ora: 1, fromId: a.id }, T0);
    placeBuild(s, a.id, { form: 'workshop', label: 'Desk', story: '', x: 1, z: 1, rot: 0 }, T0);
    addReflection(s, { islandId: a.id, prompt: 'p', text: 'about the old job' }, T0);
    const before = freeOra(s);
    releaseIsland(s, a.id, 'Thanks for the years', T0 + 5);
    expect(s.islands.find((i) => i.id === a.id)).toBeUndefined();
    expect(s.released.map((r) => r.build.label)).toEqual(['Desk']);
    expect(freeOra(s)).toBeCloseTo(before + 2 + ISLAND_UPKEEP, 6);
    expect(b.parentId).toBe('home');
    expect(islandNameById(s, a.id)).toBe('Old job');
  });
});

describe('labels', () => {
  it('are reused by name, follow builds across islands and can be removed everywhere', () => {
    const s = world();
    const a = raiseIsland(s, { name: 'Work', qualities: ['craft'], ora: 2, fromId: 'home' }, T0);
    const fam = raiseIsland(s, { name: 'Family', qualities: ['connection'], ora: 1, fromId: 'home' }, T0);
    const italy = createTag(s, 'Italy');
    expect(createTag(s, ' italy ').id).toBe(italy.id);
    const youth = createTag(s, 'youth');
    expect(youth.color).not.toBe(italy.color);
    const b1 = placeBuild(s, a.id, { form: 'tower', label: 'Milan office', story: '', x: 1, z: 1, rot: 0, tags: [italy.id] }, T0).build;
    const b2 = placeBuild(s, fam.id, { form: 'bench', label: 'Nonna', story: '', x: -3, z: 3, rot: 0 }, T0).build;
    expect(toggleBuildTag(s, fam.id, b2.id, italy.id)).toBe(true);
    expect(tagUses(s, italy.id).map((u) => u.build.id).sort()).toEqual([b1.id, b2.id].sort());
    deleteTag(s, italy.id);
    expect(b1.tags).toEqual([]);
    expect(b2.tags).toEqual([]);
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

  it('keeps labels and appearance through a save', () => {
    const s = createWorld('Ash', 'Play', T0, { ...DEFAULT_APPEARANCE, hair: 'curly', outfit: 'overalls' });
    const tag = createTag(s, 'Italy');
    const fam = raiseIsland(s, { name: 'Family', qualities: ['connection'], ora: 1, fromId: 'home' }, T0);
    placeBuild(s, fam.id, { form: 'bench', label: 'Nonna', story: '', x: -3, z: 3, rot: 0, tags: [tag.id] }, T0);
    const back = parseWorld(exportWorld(s));
    expect(back.appearance.hair).toBe('curly');
    expect(back.tags[0].name).toBe('Italy');
    expect(back.islands[1].builds[0].tags).toEqual([tag.id]);
  });

  it('repairs older saves to the current rules', () => {
    const old = {
      version: 1,
      characterName: 'Old',
      customQualityName: 'Play',
      oraTotal: 10,
      islands: [
        { id: 'home', name: 'Home', qualities: [], ora: 0, x: 0, z: 0, radius: 9, seed: 3.7, slot: -1, parentId: null, builds: [], createdAt: T0, home: true },
        { id: 'a', name: 'A', qualities: ['craft'], ora: 6.3, x: 26, z: 7, radius: 7, seed: 1.2, slot: 0, parentId: 'home', builds: [{ id: 'b', form: 'bench', label: 'x', story: '', x: 1, z: 1, rot: 0, createdAt: T0, tags: ['missing'] }], createdAt: T0 },
        { id: 'c', name: 'C', qualities: ['vitality'], ora: 3.7, x: -26, z: 7, radius: 7, seed: 2.2, slot: 1, parentId: 'home', builds: [], createdAt: T0 },
      ],
      released: [],
      reflections: [],
      oraLog: [],
      exercises: [],
      activeExercise: null,
      inbox: [],
      lastVisit: T0,
      createdAt: T0,
    };
    const s = parseWorld(JSON.stringify(old));
    // Half steps, then trimmed so 1 Ora of upkeep fits: 6 + 3.5 + 1 = 10.5 → 5.5 + 3.5 + 1 = 10.
    expect(s.islands[1].ora).toBe(5.5);
    expect(s.islands[2].ora).toBe(3.5);
    expect(freeOra(s)).toBe(0);
    expect(s.islands[1].builds[0].tags).toEqual([]);
    expect(s.appearance).toEqual(DEFAULT_APPEARANCE);
    expect(s.tags).toEqual([]);
  });

  it('rejects files that are not worlds', () => {
    expect(() => parseWorld('{"hello":1}')).toThrow();
    expect(() => parseWorld('not json')).toThrow();
  });
});

describe('Home', () => {
  it('takes no builds or milestones and stays green however the Ora is split', () => {
    const s = world();
    const home = s.islands[0];
    expect(canBuild(home)).toBe(false);
    expect(() => placeBuild(s, 'home', { form: 'bench', label: 'Quiet mornings', story: '', x: -3, z: 3, rot: 0 }, T0)).toThrow(/islands/);
    expect(() =>
      placeBuild(s, 'home', { form: 'stone', label: 'First day', story: '', x: -3, z: 3, rot: 0, milestone: true }, T0),
    ).toThrow(/islands/);
    expect(islandVitality(s, home)).toBe(1);
    raiseIsland(s, { name: 'Work', qualities: ['craft'], ora: freeOra(s) - ISLAND_UPKEEP, fromId: 'home' }, T0);
    expect(freeOra(s)).toBe(0);
    expect(islandVitality(s, home)).toBe(1);
  });

  it('keeps builds from older worlds awake', () => {
    const s = world();
    const home = s.islands[0];
    home.builds.push({ id: 'b_old', form: 'bench', label: 'Old bench', story: '', x: -3, z: 3, rot: 0, createdAt: T0, tags: [] });
    expect(isBuildAwake(home, home.builds[0])).toBe(true);
  });
});

describe('Ora split', () => {
  it('adds up to the total, in the order the bar and the flag show it', () => {
    const s = world();
    raiseIsland(s, { name: 'Studio', qualities: ['craft', 'purpose'], ora: 4, fromId: 'home' }, T0);
    raiseIsland(s, { name: 'Family', qualities: ['connection'], ora: 2, fromId: 'home' }, T0);
    const parts = oraSplit(s);
    expect(parts.map((p) => p.kind)).toEqual(['quality', 'quality', 'quality', 'upkeep', 'free']);
    expect(parts.reduce((sum, p) => sum + p.value, 0)).toBeCloseTo(s.oraTotal, 6);
    expect(parts.find((p) => p.kind === 'upkeep')?.value).toBe(1);
  });
});
