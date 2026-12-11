import { describe, expect, it } from 'vitest';
import { islandLook } from '../src/core/look';
import {
  advanceExercise,
  decodePack,
  encodePack,
  PROCRASTINATION_PACK,
  raiseExerciseIsland,
  leavingIslands,
  receivePack,
  sinkLeavingIslands,
  startExercise,
  stopExercise,
  validatePack,
  visitingIslands,
} from '../src/core/packs';
import {
  addReflection,
  buildCapacity,
  canBuild,
  createWorld,
  freeOra,
  islandCount,
  placeBuild,
  raiseIsland,
  setIslandOra,
  upkeepOra,
} from '../src/core/rules';
import { exportWorld, parseWorld } from '../src/core/save';
import { awardStitch, tapestry, updateStitches } from '../src/core/tapestry';

const T0 = new Date(2026, 11, 11, 9, 0, 0).getTime();
const HOUR = 60 * 60 * 1000;

function world() {
  return createWorld('Ash', 'Play', T0);
}

function startProcrastination() {
  const s = world();
  receivePack(s, PROCRASTINATION_PACK);
  startExercise(s, PROCRASTINATION_PACK.id, T0);
  return s;
}

describe('islands from exercises', () => {
  it('keep their island settings through a code', () => {
    const back = decodePack(encodePack(PROCRASTINATION_PACK));
    expect(back.steps[0].island).toEqual({ name: 'Procrastination Island', qualities: [], temporary: true });
  });

  it('cannot stay for good without feeding a quality', () => {
    const pack = validatePack({
      title: 'T',
      steps: [{ type: 'island', prompt: 'p', island: { name: 'Stays', qualities: [], temporary: false } }],
    });
    expect(pack.steps[0].island?.temporary).toBe(true);
    const noName = () => validatePack({ title: 'T', steps: [{ type: 'island', prompt: 'p', island: { name: ' ' } }] });
    expect(noName).toThrow(/at least one step/);
  });

  it('keeps a suggested label on build and milestone steps only', () => {
    const pack = validatePack({
      title: 'Labels',
      steps: [
        { type: 'build', prompt: 'b', label: '  putting   off  ' },
        { type: 'milestone', prompt: 'm', label: 'a label that is far too long to keep whole' },
        { type: 'reflect', prompt: 'r', label: 'ignored' },
      ],
    });
    expect(pack.steps.map((st) => st.label)).toEqual(['putting off', 'a label that is far too', undefined]);
    expect(decodePack(encodePack(pack)).steps[0].label).toBe('putting off');
    expect(PROCRASTINATION_PACK.steps.find((st) => st.type === 'build')?.label).toBe('putting off');
  });

  it('a temporary island costs no Ora, holds three builds, and sinks once the player is back on Home', () => {
    const s = startProcrastination();
    const { island, result } = raiseExerciseIsland(s, 3, T0);
    expect(result.advanced).toBe(true);
    expect(island.coach?.temporary).toBe(true);
    expect(island.ora).toBe(0);
    expect(islandCount(s)).toBe(0);
    expect(upkeepOra(s)).toBe(0);
    expect(freeOra(s)).toBe(10);
    expect(setIslandOra(s, island.id, 2)).toBe(0);
    expect(buildCapacity(island)).toBe(3);
    expect(canBuild(island)).toBe(true);

    addReflection(s, { islandId: island.id, prompt: 'p', text: 'the tax return', packId: PROCRASTINATION_PACK.id }, T0);
    advanceExercise(s, 'reflect', 'the tax return', T0);
    placeBuild(s, island.id, { form: 'arch', label: 'Tax return', story: '', x: 2, z: 1, rot: 0 }, T0);
    advanceExercise(s, 'build', 'Tax return', T0);
    advanceExercise(s, 'reflect', 'a', T0);
    const end = advanceExercise(s, 'reflect', 'b', T0 + HOUR);

    expect(end.completed).toBe(true);
    expect(end.islandsLeaving).toEqual(['Procrastination Island']);
    // It waits for the player to get back to Home, and takes no new builds meanwhile.
    const waiting = s.islands.find((i) => i.id === island.id)!;
    expect(waiting.coach?.leaving).toBe(true);
    expect(canBuild(waiting)).toBe(false);
    expect(freeOra(s)).toBe(11.2);
    expect(sinkLeavingIslands(s, T0 + HOUR)).toEqual(['Procrastination Island']);
    expect(leavingIslands(s)).toHaveLength(0);
    expect(s.islands.some((i) => i.id === island.id)).toBe(false);
    expect(s.released.map((r) => [r.build.label, r.withIsland])).toEqual([['Tax return', true]]);
    expect(s.releasedIslands[0]).toMatchObject({ name: 'Procrastination Island', fromExercise: true, temporary: true });
    expect(s.reflections).toHaveLength(1);
  });

  it('a permanent island costs upkeep and stays after the exercise', () => {
    const s = world();
    const pack = validatePack({
      id: 'p_stay',
      title: 'Somewhere to grow',
      author: 'Sam',
      steps: [
        { type: 'island', prompt: 'p', island: { name: 'The garden', qualities: ['vitality'], temporary: false } },
        { type: 'reflect', prompt: 'q' },
      ],
    });
    receivePack(s, pack);
    startExercise(s, pack.id, T0);
    const { island } = raiseExerciseIsland(s, 2, T0);
    expect(island.ora).toBe(2);
    expect(upkeepOra(s)).toBe(0.5);
    advanceExercise(s, 'reflect', 'x', T0);
    expect(s.islands.find((i) => i.id === island.id)?.coach).toMatchObject({ author: 'Sam', temporary: false });
  });

  it('a permanent island needs Ora free for its upkeep', () => {
    const s = world();
    raiseIsland(s, { name: 'Work', qualities: ['craft'], ora: 9.5, fromId: 'home' }, T0);
    const pack = validatePack({
      title: 'Stay',
      steps: [{ type: 'island', prompt: 'p', island: { name: 'Stays', qualities: ['craft'], temporary: false } }],
    });
    receivePack(s, pack);
    startExercise(s, pack.id, T0);
    expect(() => raiseExerciseIsland(s, 0, T0)).toThrow(/Ora free/);
  });

  it('stopping an exercise lets its island go and puts the exercise back in the waiting list', () => {
    const s = startProcrastination();
    raiseExerciseIsland(s, 0, T0);
    expect(visitingIslands(s, PROCRASTINATION_PACK.id)).toHaveLength(1);
    expect(stopExercise(s, PROCRASTINATION_PACK.id)).toEqual(['Procrastination Island']);
    expect(leavingIslands(s).map((i) => i.name)).toEqual(['Procrastination Island']);
    sinkLeavingIslands(s, T0);
    expect(visitingIslands(s, PROCRASTINATION_PACK.id)).toHaveLength(0);
    expect(s.activeExercise).toBeNull();
    expect(s.inbox.map((p) => p.id)).toEqual([PROCRASTINATION_PACK.id]);
    expect(s.exercises).toHaveLength(0);
  });

  it('survive a save while the exercise runs, and are tidied away if it has gone', () => {
    const s = startProcrastination();
    const { island } = raiseExerciseIsland(s, 0, T0);
    const back = parseWorld(exportWorld(s));
    expect(back.islands.find((i) => i.id === island.id)?.coach?.temporary).toBe(true);

    back.exercises = [];
    back.activeExercise = null;
    const tidied = parseWorld(exportWorld(back));
    expect(tidied.islands.some((i) => i.id === island.id)).toBe(false);

    // One waiting to leave goes when the world loads, since play starts on Home.
    const s2 = startProcrastination();
    raiseExerciseIsland(s2, 0, T0);
    stopExercise(s2, PROCRASTINATION_PACK.id);
    expect(parseWorld(exportWorld(s2)).islands.some((i) => i.coach)).toBe(false);
  });

  it('look different from the player’s own islands', () => {
    const own = islandLook({ seed: 2.5 });
    const visitor = islandLook({ seed: 2.5, coach: { packId: 'p', packTitle: 'T', author: '', temporary: true } });
    expect(visitor.grass).not.toBe(own.grass);
    expect(visitor.trees.some((t) => t.kind === 'lantern' || t.kind === 'mushroom')).toBe(true);
    expect(own.trees.some((t) => t.kind === 'lantern' || t.kind === 'mushroom')).toBe(false);
  });
});

describe('the tapestry', () => {
  it('stitches things in once, in the order they happened, with when they happened', () => {
    const s = world();
    expect(updateStitches(s, T0)).toEqual([]);
    raiseIsland(s, { name: 'Studio', qualities: ['craft'], ora: 2, fromId: 'home' }, T0 + HOUR);
    addReflection(s, { islandId: 'home', prompt: 'p', text: 't' }, T0 + 2 * HOUR);
    const added = updateStitches(s, T0 + 3 * HOUR).map((d) => d.id);
    expect(added).toEqual(['first-reflection', 'first-island']);
    expect(updateStitches(s, T0 + 3 * HOUR)).toEqual([]);
    const t = tapestry(s);
    expect(t.map((x) => x.stitch.id)).toEqual(['first-island', 'first-reflection']);
    expect(t[0].stitch).toMatchObject({ at: T0 + HOUR, detail: 'Studio' });
  });

  it('notices when all the Ora has been given out', () => {
    const s = world();
    raiseIsland(s, { name: 'Studio', qualities: ['craft'], ora: 9.5, fromId: 'home' }, T0);
    expect(updateStitches(s, T0).map((d) => d.id)).toContain('all-ora-given');
  });

  it('does not count a temporary island as one the player raised', () => {
    const s = startProcrastination();
    raiseExerciseIsland(s, 0, T0);
    const ids = updateStitches(s, T0).map((d) => d.id);
    expect(ids).toContain('visiting-island');
    expect(ids).not.toContain('first-island');
  });

  it('takes stitches that can only be noticed as they happen, once each', () => {
    const s = world();
    expect(awardStitch(s, 'first-row', T0)?.title).toBe('First trip in the rowboat');
    expect(awardStitch(s, 'first-row', T0 + HOUR)).toBeNull();
    expect(parseWorld(exportWorld(s)).stitches).toEqual([{ id: 'first-row', at: T0 }]);
  });
});
