import { describe, expect, it } from 'vitest';
import { allRated, mattersRows, mattersSummary, setMatters } from '../src/core/matters';
import { advanceExercise, receivePack, startExercise, validatePack } from '../src/core/packs';
import { createWorld, raiseIsland } from '../src/core/rules';
import { exportWorld, parseWorld } from '../src/core/save';
import { updateStitches } from '../src/core/tapestry';

const T0 = new Date(2026, 11, 11, 9, 0, 0).getTime();

function world() {
  const s = createWorld('Sam', 'Play', T0);
  const work = raiseIsland(s, { name: 'Work', qualities: ['craft'], ora: 6, fromId: 'home' }, T0);
  const family = raiseIsland(s, { name: 'Family', qualities: ['connection'], ora: 1, fromId: 'home' }, T0);
  const run = raiseIsland(s, { name: 'Running', qualities: ['vitality'], ora: 1, fromId: 'home' }, T0);
  return { s, work, family, run };
}

describe('what matters beside the Ora', () => {
  it('compares each island’s share of what matters with its share of the Ora', () => {
    const { s, work, family, run } = world();
    expect(allRated(s)).toBe(false);
    setMatters(s, work.id, 2);
    setMatters(s, family.id, 5);
    setMatters(s, run.id, 3);
    expect(allRated(s)).toBe(true);
    const rows = Object.fromEntries(mattersRows(s).map((r) => [r.island.name, r]));
    expect(rows.Work.oraShare).toBeCloseTo(0.75);
    expect(rows.Work.mattersShare).toBeCloseTo(0.2);
    expect(rows.Work.gap).toBe('more');
    expect(rows.Family.gap).toBe('less');
    expect(rows.Running.mattersShare).toBeCloseTo(0.3);
    expect(rows.Running.gap).toBe('less');
    expect(mattersSummary(s)).toBe('Work 2, Family 5, Running 3');
  });

  it('leaves unrated islands out of the comparison, and 0 clears a rating', () => {
    const { s, work, family } = world();
    setMatters(s, work.id, 4);
    setMatters(s, family.id, 9);
    expect(s.islands.find((i) => i.id === family.id)?.matters).toBeUndefined();
    const rows = mattersRows(s);
    expect(rows.find((r) => r.island.id === work.id)?.mattersShare).toBe(1);
    expect(rows.find((r) => r.island.id === family.id)?.gap).toBeNull();
    setMatters(s, work.id, 0);
    expect(s.islands.find((i) => i.id === work.id)?.matters).toBeUndefined();
    setMatters(s, 'home', 3);
    expect(s.islands.find((i) => i.home)?.matters).toBeUndefined();
  });

  it('saves ratings, stitches them in, and can be an exercise step', () => {
    const { s, work, family, run } = world();
    const pack = validatePack({ title: 'Weigh it', steps: [{ type: 'matters', prompt: 'How much does each matter?' }] });
    expect(pack.steps[0].type).toBe('matters');
    receivePack(s, pack);
    startExercise(s, pack.id, T0);
    for (const i of [work, family, run]) setMatters(s, i.id, 3);
    expect(updateStitches(s, T0).map((d) => d.id)).toContain('weighed-matters');
    expect(advanceExercise(s, 'matters', mattersSummary(s), T0).completed).toBe(true);
    const back = parseWorld(exportWorld(s));
    expect(back.islands.find((i) => i.id === work.id)?.matters).toBe(3);
  });
});

describe('equilibrium', () => {
  it('reports where the player stands against the aim', async () => {
    const { equilibrium, inEquilibrium } = await import('../src/core/matters');
    const { setIslandOra } = await import('../src/core/rules');
    const { s, work, family, run } = world();
    expect(equilibrium(s).status).toBe('unrated');
    setMatters(s, work.id, 3);
    expect(equilibrium(s).status).toBe('partial');
    setMatters(s, family.id, 3);
    setMatters(s, run.id, 2);
    // Work holds 6 of 8 Ora but only 3 of 8 dots.
    const off = equilibrium(s);
    expect(off.status).toBe('off');
    expect(off.more).toEqual(['Work']);
    expect(inEquilibrium(s)).toBe(false);
    // 3 : 3 : 2 dots, 3 : 3 : 2 Ora.
    setIslandOra(s, work.id, 3);
    setIslandOra(s, family.id, 3);
    setIslandOra(s, run.id, 2);
    expect(equilibrium(s).status).toBe('balanced');
    expect(inEquilibrium(s)).toBe(true);
    const stitched = updateStitches(s, T0).map((d) => d.id);
    expect(stitched).toContain('in-equilibrium');
  });

  it('needs two islands before it counts as equilibrium', async () => {
    const { equilibrium, inEquilibrium } = await import('../src/core/matters');
    const s = createWorld('Sam', 'Play', T0);
    expect(equilibrium(s).status).toBe('none');
    const only = raiseIsland(s, { name: 'Work', qualities: ['craft'], ora: 2, fromId: 'home' }, T0);
    setMatters(s, only.id, 4);
    expect(equilibrium(s).status).toBe('balanced');
    expect(inEquilibrium(s)).toBe(false);
  });
});
