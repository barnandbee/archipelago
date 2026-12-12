// The tapestry at Home. Things that happen in the world are stitched in as
// they happen. It is a record, not a scoreboard: it only ever shows what has
// happened, never what is still to come or how many there are.

import { allRated, inEquilibrium } from './matters';
import { dayKey, freeOra, isVisiting, islandCount, regularBuildCount, buildCapacity } from './rules';
import type { Build, Stitch, WorldState } from './types';

export type Motif =
  | 'quill'
  | 'spiral'
  | 'island'
  | 'islands'
  | 'house'
  | 'stone'
  | 'wave'
  | 'pennant'
  | 'knot'
  | 'bottle'
  | 'boat'
  | 'shirt'
  | 'sun'
  | 'flag'
  | 'tree'
  | 'drop'
  | 'visitor'
  | 'scales'
  | 'balance'
  | 'crab';

export interface StitchDef {
  id: string;
  title: string;
  line: string;
  motif: Motif;
  color: string;
  /** For stitches that can be read from the world: when it happened, or null if it has not. */
  derive?: (state: WorldState) => { at: number; detail?: string } | null;
}

const THREAD = {
  gold: '#d99a2b',
  rose: '#d0677a',
  teal: '#2f9e94',
  green: '#5f9e48',
  violet: '#7d68c9',
  blue: '#3f86c9',
  rust: '#c2603f',
  slate: '#5f7480',
};

function nth<T>(list: T[], n: number): T | undefined {
  return list[n - 1];
}

function byTime<T>(list: T[], at: (x: T) => number): T[] {
  return [...list].sort((a, b) => at(a) - at(b));
}

/** Islands the player raised themselves, including ones since let go. */
function ownIslands(state: WorldState): { name: string; createdAt: number }[] {
  const live = state.islands.filter((i) => !i.home && !i.coach).map((i) => ({ name: i.name, createdAt: i.createdAt }));
  const gone = state.releasedIslands.filter((i) => !i.fromExercise).map((i) => ({ name: i.name, createdAt: i.createdAt }));
  return byTime([...live, ...gone], (i) => i.createdAt);
}

/** Every build the player has placed, including ones since released. */
function allBuilds(state: WorldState): Build[] {
  const live = state.islands.flatMap((i) => i.builds);
  const gone = state.released.map((r) => r.build);
  return byTime([...live, ...gone], (b) => b.createdAt);
}

function reflectionCount(n: number, title: string, line: string): StitchDef {
  return {
    id: `reflections-${n}`,
    title,
    line,
    motif: 'quill',
    color: THREAD.violet,
    derive: (s) => {
      const r = nth(byTime(s.reflections, (x) => x.createdAt), n);
      return r ? { at: r.createdAt } : null;
    },
  };
}

function islandCountStitch(n: number, title: string, line: string): StitchDef {
  return {
    id: `islands-${n}`,
    title,
    line,
    motif: 'islands',
    color: THREAD.green,
    derive: (s) => {
      const i = nth(ownIslands(s), n);
      return i ? { at: i.createdAt, detail: i.name } : null;
    },
  };
}

export const STITCHES: StitchDef[] = [
  {
    id: 'first-reflection',
    title: 'First reflection',
    line: 'You wrote a thought down for the first time.',
    motif: 'quill',
    color: THREAD.violet,
    derive: (s) => {
      const r = byTime(s.reflections, (x) => x.createdAt)[0];
      return r ? { at: r.createdAt } : null;
    },
  },
  reflectionCount(10, 'Ten reflections', 'Ten times you stopped to think something through.'),
  reflectionCount(50, 'Fifty reflections', 'Fifty thoughts written down.'),
  reflectionCount(100, 'A hundred reflections', 'A hundred thoughts written down.'),
  {
    id: 'reflect-seven-days',
    title: 'Seven days of reflecting',
    line: 'Thoughts written on seven different days.',
    motif: 'spiral',
    color: THREAD.blue,
    derive: (s) => {
      const days = new Set<string>();
      for (const r of byTime(s.reflections, (x) => x.createdAt)) {
        days.add(dayKey(r.createdAt));
        if (days.size === 7) return { at: r.createdAt };
      }
      return null;
    },
  },
  {
    id: 'first-island',
    title: 'First island',
    line: 'You raised an island for a part of your life.',
    motif: 'island',
    color: THREAD.green,
    derive: (s) => {
      const i = ownIslands(s)[0];
      return i ? { at: i.createdAt, detail: i.name } : null;
    },
  },
  islandCountStitch(3, 'Three islands', 'Three parts of your life with an island of their own.'),
  islandCountStitch(5, 'Five islands', 'Five islands in the archipelago.'),
  {
    id: 'first-build',
    title: 'First build',
    line: 'You placed something that stands for what matters.',
    motif: 'house',
    color: THREAD.rust,
    derive: (s) => {
      const b = allBuilds(s).find((x) => !x.milestone);
      return b ? { at: b.createdAt, detail: b.label } : null;
    },
  },
  {
    id: 'builds-10',
    title: 'Ten builds',
    line: 'Ten things placed across your islands.',
    motif: 'house',
    color: THREAD.rust,
    derive: (s) => {
      const b = nth(
        allBuilds(s).filter((x) => !x.milestone),
        10,
      );
      return b ? { at: b.createdAt } : null;
    },
  },
  {
    id: 'first-milestone',
    title: 'First milestone',
    line: 'A post marking something that happened.',
    motif: 'stone',
    color: THREAD.slate,
    derive: (s) => {
      const b = allBuilds(s).find((x) => x.milestone);
      return b ? { at: b.createdAt, detail: b.label } : null;
    },
  },
  {
    id: 'milestones-5',
    title: 'Five milestones',
    line: 'Five posts marking things that happened.',
    motif: 'stone',
    color: THREAD.slate,
    derive: (s) => {
      const b = nth(
        allBuilds(s).filter((x) => x.milestone),
        5,
      );
      return b ? { at: b.createdAt } : null;
    },
  },
  {
    id: 'island-full',
    title: 'A full island',
    line: 'An island holding as many builds as its Ora allows.',
    motif: 'tree',
    color: THREAD.green,
    derive: (s) => {
      const i = s.islands.find((x) => !x.home && !isVisiting(x) && buildCapacity(x) >= 2 && regularBuildCount(x) >= buildCapacity(x));
      return i ? { at: Date.now(), detail: i.name } : null;
    },
  },
  {
    id: 'all-ora-given',
    title: 'All your Ora given out',
    line: 'Every bit of your Ora went to an island, with nothing left resting at Home.',
    motif: 'flag',
    color: THREAD.gold,
    derive: (s) => (islandCount(s) > 0 && freeOra(s) <= 0.001 ? { at: Date.now() } : null),
  },
  {
    id: 'ora-12',
    title: 'Ora grew to 12',
    line: 'Your time and energy have grown since you began.',
    motif: 'drop',
    color: THREAD.gold,
    derive: (s) => {
      if (s.oraTotal < 12) return null;
      let total = 0;
      for (const e of byTime(s.oraLog, (x) => x.at)) {
        total += e.amount;
        if (total >= 12 - 1e-6) return { at: e.at };
      }
      return { at: Date.now() };
    },
  },
  {
    id: 'returned',
    title: 'Came back',
    line: 'You came back after some time away.',
    motif: 'sun',
    color: THREAD.gold,
    derive: (s) => {
      const e = byTime(s.oraLog, (x) => x.at).find((x) => x.kind === 'return');
      return e ? { at: e.at } : null;
    },
  },
  {
    id: 'first-release',
    title: 'Let something go',
    line: 'You released a build with gratitude.',
    motif: 'wave',
    color: THREAD.teal,
    derive: (s) => {
      const r = byTime(
        s.released.filter((x) => !x.withIsland),
        (x) => x.releasedAt,
      )[0];
      return r ? { at: r.releasedAt, detail: r.build.label } : null;
    },
  },
  {
    id: 'island-let-go',
    title: 'Let an island go',
    line: 'An island had run its course, and you let it go.',
    motif: 'wave',
    color: THREAD.teal,
    derive: (s) => {
      const i = byTime(
        s.releasedIslands.filter((x) => !x.temporary),
        (x) => x.releasedAt,
      )[0];
      return i ? { at: i.releasedAt, detail: i.name } : null;
    },
  },
  {
    id: 'first-label',
    title: 'First label',
    line: 'Your own word for a thread that runs through things.',
    motif: 'pennant',
    color: THREAD.rose,
    derive: (s) => (s.tags.length ? { at: Date.now(), detail: s.tags[0].name } : null),
  },
  {
    id: 'thread-three-islands',
    title: 'A thread across islands',
    line: 'One label now runs through three islands.',
    motif: 'knot',
    color: THREAD.rose,
    derive: (s) => {
      for (const tag of s.tags) {
        const islands = new Set(s.islands.filter((i) => i.builds.some((b) => b.tags.includes(tag.id))).map((i) => i.id));
        if (islands.size >= 3) return { at: Date.now(), detail: tag.name };
      }
      return null;
    },
  },
  {
    id: 'first-exercise',
    title: 'First exercise finished',
    line: 'You worked through a guided exercise.',
    motif: 'bottle',
    color: THREAD.blue,
    derive: (s) => {
      const e = byTime(
        s.exercises.filter((x) => x.completedAt),
        (x) => x.completedAt!,
      )[0];
      return e ? { at: e.completedAt!, detail: e.pack.title } : null;
    },
  },
  {
    id: 'exercises-3',
    title: 'Three exercises finished',
    line: 'Three guided exercises worked through.',
    motif: 'bottle',
    color: THREAD.blue,
    derive: (s) => {
      const e = nth(
        byTime(
          s.exercises.filter((x) => x.completedAt),
          (x) => x.completedAt!,
        ),
        3,
      );
      return e ? { at: e.completedAt! } : null;
    },
  },
  {
    id: 'visiting-island',
    title: 'An island from someone else',
    line: 'An exercise brought an island to your world.',
    motif: 'visitor',
    color: THREAD.teal,
    derive: (s) => {
      const live = s.islands.filter((i) => i.coach).map((i) => ({ name: i.name, createdAt: i.createdAt }));
      const gone = s.releasedIslands.filter((i) => i.fromExercise).map((i) => ({ name: i.name, createdAt: i.createdAt }));
      const first = byTime([...live, ...gone], (i) => i.createdAt)[0];
      return first ? { at: first.createdAt, detail: first.name } : null;
    },
  },
  {
    id: 'weighed-matters',
    title: 'Weighed what matters',
    line: 'You said how much each island matters, beside where your Ora goes.',
    motif: 'scales',
    color: THREAD.gold,
    derive: (s) => (allRated(s) ? { at: Date.now() } : null),
  },
  {
    id: 'in-equilibrium',
    title: 'In equilibrium',
    line: 'Every island got about the share of your Ora that it matters to you.',
    motif: 'balance',
    color: THREAD.teal,
    derive: (s) => (inEquilibrium(s) ? { at: Date.now() } : null),
  },
  { id: 'first-row', title: 'First trip in the rowboat', line: 'You rowed out across the water.', motif: 'boat', color: THREAD.blue },
  { id: 'new-look', title: 'A change of clothes', line: 'You changed how you look at the wardrobe.', motif: 'shirt', color: THREAD.rose },
  {
    id: 'hermit-crab',
    title: 'Met the hermit crab',
    line: 'A hermit crab turned up with something you weren’t expecting.',
    motif: 'crab',
    color: THREAD.rust,
    derive: (s) => {
      const first = s.crabMeetings[0];
      return first ? { at: first.at, detail: first.islandName } : null;
    },
  },
];

export function stitchDef(id: string): StitchDef | undefined {
  return STITCHES.find((s) => s.id === id);
}

function add(state: WorldState, def: StitchDef, at: number, detail?: string): Stitch {
  const stitch: Stitch = { id: def.id, at, detail: detail?.slice(0, 60) || undefined };
  state.stitches.push(stitch);
  return stitch;
}

/**
 * Stitch in anything that has happened since the last look. Returns the new
 * stitches, oldest first. Stitches with no recorded time use `now`.
 */
export function updateStitches(state: WorldState, now: number): StitchDef[] {
  const have = new Set(state.stitches.map((s) => s.id));
  const added: StitchDef[] = [];
  for (const def of STITCHES) {
    if (have.has(def.id) || !def.derive) continue;
    const found = def.derive(state);
    if (!found) continue;
    add(state, def, Math.min(found.at, now), found.detail);
    added.push(def);
  }
  if (added.length) state.stitches.sort((a, b) => a.at - b.at);
  return added;
}

/** Stitch in something that can only be noticed as it happens, such as a first boat trip. */
export function awardStitch(state: WorldState, id: string, now: number, detail?: string): StitchDef | null {
  const def = stitchDef(id);
  if (!def || state.stitches.some((s) => s.id === id)) return null;
  add(state, def, now, detail);
  return def;
}

/** The stitches in the order they happened. */
export function tapestry(state: WorldState): { stitch: Stitch; def: StitchDef }[] {
  return [...state.stitches]
    .sort((a, b) => a.at - b.at)
    .flatMap((stitch) => {
      const def = stitchDef(stitch.id);
      return def ? [{ stitch, def }] : [];
    });
}
