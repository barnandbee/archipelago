import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { equilibrium } from '../src/core/matters';
import { buildCapacity, freeOra, isBuildAwake } from '../src/core/rules';
import { parseWorld, repairWorld } from '../src/core/save';
import { onPlateau } from '../src/core/terrain';

// The demo world coaches load to show a student's archipelago. If the save
// format changes, this should keep loading as it did.
describe('Archie, the first-year demo world', () => {
  const text = readFileSync('samples/archie-first-year.json', 'utf8');
  const raw = JSON.parse(text).world;
  const world = parseWorld(text);
  repairWorld(world);
  const own = world.islands.filter((i) => !i.home);

  it('loads with nothing repaired away', () => {
    expect(world.characterName).toBe('Archie');
    expect(world.customQualityName).toBe('Independence');
    expect(JSON.parse(JSON.stringify(world))).toEqual(raw);
  });

  it('has five islands, two milestones and room to grow', () => {
    expect(own.map((i) => i.name)).toEqual(['Geography at Wrenfield', 'Gullhaven', 'Flat 4B', 'Café shifts', 'Climbing club']);
    expect(own.flatMap((i) => i.builds).filter((b) => b.milestone)).toHaveLength(2);
    expect(freeOra(world)).toBeGreaterThan(0);
    for (const island of own) {
      for (const b of island.builds) expect(onPlateau(island, b.x, b.z, 0.9)).toBe(true);
      expect(island.builds.filter((b) => !b.milestone).length).toBeLessThanOrEqual(buildCapacity(island) + 1);
    }
  });

  it('shows a dormant build, an off-balance equilibrium and a thread across islands', () => {
    const gull = own.find((i) => i.name === 'Gullhaven')!;
    expect(gull.builds.filter((b) => !isBuildAwake(gull, b))).toHaveLength(1);
    const eq = equilibrium(world);
    expect(eq.status).toBe('off');
    expect(eq.less).toEqual(['Gullhaven']);
    expect(world.stitches.map((s) => s.id)).toContain('thread-three-islands');
    expect(world.reflections).toHaveLength(8);
  });
});

describe('Pelly, the first-year who said yes to everything', () => {
  const text = readFileSync('samples/pelly-first-year.json', 'utf8');
  const raw = JSON.parse(text).world;
  const world = parseWorld(text);
  repairWorld(world);
  const own = world.islands.filter((i) => !i.home);

  it('loads with nothing repaired away', () => {
    expect(world.characterName).toBe('Pelly');
    expect(world.customQualityName).toBe('Freedom');
    expect(JSON.parse(JSON.stringify(world))).toEqual(raw);
  });

  it('has broadly named islands, two milestones and its Ora spread thin', () => {
    expect(own.map((i) => i.name)).toEqual(['Chemistry', 'Leadership', 'Hobbies', 'Community', 'Career/Work']);
    expect(own.flatMap((i) => i.builds).filter((b) => b.milestone)).toHaveLength(2);
    expect(freeOra(world)).toBeLessThan(0.5);
    for (const island of own) for (const b of island.builds) expect(onPlateau(island, b.x, b.z, 0.9)).toBe(true);
  });

  it('shows Chemistry short of Ora and Leadership taking more than it matters', () => {
    const chem = own.find((i) => i.name === 'Chemistry')!;
    expect(chem.builds.filter((b) => !isBuildAwake(chem, b)).map((b) => b.label)).toEqual(['Tuesday study group']);
    const eq = equilibrium(world);
    expect(eq.status).toBe('off');
    expect(eq.less).toEqual(['Chemistry']);
    expect(eq.more).toEqual(['Leadership']);
    expect(world.reflections).toHaveLength(8);
  });
});
