import { describe, expect, it } from 'vitest';
import { availableAccessories } from '../src/core/appearance';
import { acceptCrabGift, checkCrab, CRAB_EXTRAS, crabSpot, dailyRoll, HAPPENSTANCE_QUESTIONS, summonCrab } from '../src/core/crab';
import { buildCapacity, canBuild, createWorld, dayKey, isBuildAwake, placeBuild, raiseIsland, releaseIsland } from '../src/core/rules';
import { exportWorld, parseWorld } from '../src/core/save';
import { onPlateau } from '../src/core/terrain';
import { updateStitches } from '../src/core/tapestry';
import type { CrabGift, WorldState } from '../src/core/types';

const T0 = new Date(2026, 11, 12, 9, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

/** A fixed sequence, so tests choose the gift. */
function seq(...values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length];
}

function world(): { s: WorldState; work: ReturnType<typeof raiseIsland> } {
  const s = createWorld('Sam', 'Play', T0);
  const work = raiseIsland(s, { name: 'Work', qualities: ['craft'], ora: 2, fromId: 'home' }, T0);
  return { s, work };
}

/** The first day from T0 on which the crab's roll says it comes, or doesn't. */
function dayWhere(s: WorldState, comes: boolean): number {
  for (let d = 0; d < 60; d++) {
    const t = T0 + d * DAY;
    if (dailyRoll(s, dayKey(t)) < 0.5 === comes) return t;
  }
  throw new Error('no such day');
}

function bring(s: WorldState, gift: CrabGift): void {
  summonCrab(s, T0, seq(0.1, 0.5, 0.5, 0.2));
  s.crab!.gift = gift;
  if (gift === 'question') s.crab!.detail = HAPPENSTANCE_QUESTIONS[2].text;
  if (gift === 'wardrobe') s.crab!.detail = 'tricorne';
}

describe('the happenstance hermit crab', () => {
  it('comes at most once a day, and only to an island of the player’s own', () => {
    const s = createWorld('Sam', 'Play', T0);
    const t = dayWhere(s, true);
    expect(checkCrab(s, t)).toBeNull();
    // With no island to visit, the day isn't used up.
    expect(s.crabDay).toBe('');
    raiseIsland(s, { name: 'Work', qualities: ['craft'], ora: 2, fromId: 'home' }, T0);
    const crab = checkCrab(s, t);
    expect(crab).not.toBeNull();
    expect(s.crabDay).toBe(dayKey(t));
    // Already here: no second crab.
    expect(checkCrab(s, t + 1000)).toBeNull();
    s.crab = null;
    expect(checkCrab(s, t + 2000)).toBeNull();
  });

  it('rolls once per day, the same way every time for that day', () => {
    const { s } = world();
    const quiet = dayWhere(s, false);
    expect(checkCrab(s, quiet)).toBeNull();
    expect(s.crabDay).toBe(dayKey(quiet));
    expect(dailyRoll(s, dayKey(quiet))).toBe(dailyRoll(s, dayKey(quiet)));
    // Over many days it comes on some and not others.
    const rolls = Array.from({ length: 200 }, (_, d) => dailyRoll(s, dayKey(T0 + d * DAY)) < 0.5);
    const days = rolls.filter(Boolean).length;
    expect(days).toBeGreaterThan(60);
    expect(days).toBeLessThan(140);
  });

  it('never visits Home or a temporary exercise island', () => {
    const s = createWorld('Sam', 'Play', T0);
    s.islands.push({ ...s.islands[0], id: 'visit', home: undefined, name: 'Visitor', slot: 0, x: 30, z: 0, radius: 7, coach: { packId: 'p', packTitle: 'P', author: '', temporary: true } });
    expect(summonCrab(s, T0)).toBeNull();
  });

  it('waits on flat ground away from the beacon and the builds', () => {
    const { s, work } = world();
    placeBuild(s, work.id, { form: 'bench', label: 'Bench', story: '', x: 3.2, z: 0, rot: 0 }, T0);
    let rand = 0.37;
    const r = () => (rand = (rand * 9301 + 49297) % 233280 / 233280);
    for (let i = 0; i < 20; i++) {
      const spot = crabSpot(work, r);
      expect(onPlateau(work, spot.x, spot.z, 1.2)).toBe(true);
      expect(Math.hypot(spot.x, spot.z)).toBeGreaterThanOrEqual(2.9);
    }
  });

  it('brings a little Ora, slowed like any other Ora', () => {
    const { s } = world();
    bring(s, 'ora');
    const r = acceptCrabGift(s, T0);
    expect(r.ora).toBe(0.3);
    expect(s.oraTotal).toBe(10.3);
    expect(s.crab).toBeNull();
    expect(s.oraLog.at(-1)?.kind).toBe('happenstance');
  });

  it('brings a question that is kept as a reflection, outside the daily three', () => {
    const { s } = world();
    bring(s, 'question');
    expect(() => acceptCrabGift(s, T0, '  ')).toThrow();
    expect(s.crab).not.toBeNull();
    const r = acceptCrabGift(s, T0, 'Pottery, and who teaches it nearby.');
    expect(r.reflection?.prompt).toBe(HAPPENSTANCE_QUESTIONS[2].text);
    expect(s.reflections).toHaveLength(1);
    expect(r.ora).toBe(0.2);
    expect(s.oraLog.filter((e) => e.kind === 'reflection')).toHaveLength(0);
  });

  it('brings a build that takes no room and never sleeps', () => {
    const { s, work } = world();
    placeBuild(s, work.id, { form: 'bench', label: 'One', story: '', x: 3, z: 1, rot: 0 }, T0);
    placeBuild(s, work.id, { form: 'bench', label: 'Two', story: '', x: -3, z: 1, rot: 0 }, T0);
    placeBuild(s, work.id, { form: 'bench', label: 'Three', story: '', x: 0, z: 3.5, rot: 0 }, T0);
    expect(canBuild(work)).toBe(false);
    expect(() => placeBuild(s, work.id, { form: 'bell', label: 'Gift', story: '', x: 0, z: -3.5, rot: 0, gift: true }, T0)).toThrow();
    bring(s, 'build');
    acceptCrabGift(s, T0);
    expect(s.giftBuilds).toBe(1);
    const { build } = placeBuild(s, work.id, { form: 'bell', label: 'Gift', story: '', x: 0, z: -3.5, rot: 0, gift: true }, T0);
    expect(build.gift).toBe(true);
    expect(s.giftBuilds).toBe(0);
    expect(buildCapacity(work)).toBe(3);
    expect(isBuildAwake(work, build)).toBe(true);
    // Taking Ora away sends ordinary builds to sleep, not the gift.
    work.ora = 0;
    expect(isBuildAwake(work, build)).toBe(true);
  });

  it('brings extras for the wardrobe, each only once', () => {
    const { s } = world();
    expect(availableAccessories(s.found).map((a) => a.id)).not.toContain('tricorne');
    bring(s, 'wardrobe');
    const r = acceptCrabGift(s, T0);
    expect(r.extra).toBe('tricorne');
    expect(availableAccessories(s.found).map((a) => a.id)).toContain('tricorne');
    // Once all three are found, it doesn't bring clothes any more.
    s.found = [...CRAB_EXTRAS];
    for (let i = 0; i < 30; i++) {
      s.crab = null;
      summonCrab(s, T0, seq(i / 30, 0.5, 0.5, 0.5, 0.9));
      expect(s.crab!.gift).not.toBe('wardrobe');
    }
  });

  it('is remembered in the tapestry, survives a save, and leaves with its island', () => {
    const { s, work } = world();
    bring(s, 'ora');
    const loaded = parseWorld(exportWorld(s));
    expect(loaded.crab?.islandId).toBe(work.id);
    acceptCrabGift(loaded, T0);
    expect(updateStitches(loaded, T0).map((d) => d.id)).toContain('hermit-crab');
    const again = parseWorld(exportWorld(loaded));
    expect(again.crabMeetings).toHaveLength(1);
    expect(again.found).toEqual([]);

    summonCrab(again, T0);
    expect(again.crab).not.toBeNull();
    releaseIsland(again, work.id, '', T0);
    expect(again.crab).toBeNull();
  });
});
