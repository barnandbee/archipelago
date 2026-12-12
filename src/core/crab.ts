// The happenstance hermit crab: planned happenstance, in the world. Now and
// then (no more than once a day) a hermit crab turns up on one of the
// player's islands with something it found: a question, a build, a little
// Ora or something to wear. It waits there until the player finds it.
//
// Planned happenstance (Mitchell, Levin and Krumboltz) says chance events
// shape every career, and that curiosity, persistence, flexibility, optimism
// and taking a risk help people make something of them. The crab's questions
// draw on those five.

import { formDef } from './forms';
import { dayKey, grantOra, isVisiting, REWARDS, round2 } from './rules';
import { jettyOf, onPlateau, plateauRadius } from './terrain';
import type { Accessory, CrabGift, HermitCrab, Island, Reflection, WorldState } from './types';
import { makeId } from './random';

/** How likely the crab is to come on any one day. */
export const CRAB_CHANCE = 0.5;
/** Ora the crab brings, before the growth bands slow it. */
export const CRAB_ORA = 0.3;
/** Extras only the crab brings. */
export const CRAB_EXTRAS: Accessory[] = ['tricorne', 'sunglasses', 'medallion'];

export type HappenstanceSkill = 'chance' | 'curiosity' | 'persistence' | 'flexibility' | 'optimism' | 'risk';

export const SKILL_NAMES: Record<HappenstanceSkill, string> = {
  chance: 'chance',
  curiosity: 'curiosity',
  persistence: 'persistence',
  flexibility: 'flexibility',
  optimism: 'optimism',
  risk: 'taking a risk',
};

export const HAPPENSTANCE_QUESTIONS: { skill: HappenstanceSkill; text: string }[] = [
  { skill: 'chance', text: 'Think of a chance meeting that changed something for you. What did you do that let it matter?' },
  { skill: 'chance', text: 'What unexpected thing happened this week? Is there anything in it worth following?' },
  { skill: 'curiosity', text: 'What have you been curious about lately but not followed up?' },
  { skill: 'curiosity', text: 'Who could you ask about a kind of work or life you know little about?' },
  { skill: 'persistence', text: 'When did you keep going after a setback, and what came of it?' },
  { skill: 'flexibility', text: 'Which of your plans changed recently, and what did the change make possible?' },
  { skill: 'flexibility', text: 'What did you say yes to that you nearly said no to, and what came of it?' },
  { skill: 'optimism', text: 'What new opening might be within reach for you this year?' },
  { skill: 'risk', text: 'What small step could you take this week, even though you can’t be sure how it will turn out?' },
  { skill: 'risk', text: 'Which door would you open if it were fine for it to lead nowhere?' },
];

export function questionSkill(text: string): HappenstanceSkill {
  return HAPPENSTANCE_QUESTIONS.find((q) => q.text === text)?.skill ?? 'chance';
}

/** Islands the crab can visit: the player's own, not Home and not ones from exercises that will leave. */
export function crabIslands(state: WorldState): Island[] {
  return state.islands.filter((i) => !i.home && !isVisiting(i));
}

/** Extras the crab could still bring. */
export function extrasLeft(state: WorldState): Accessory[] {
  return CRAB_EXTRAS.filter((a) => !state.found.includes(a));
}

/** The same number for the same world and day, so reloading the page doesn't roll again. */
export function dailyRoll(state: Pick<WorldState, 'createdAt'>, day: string): number {
  const s = `${state.createdAt}:${day}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function pickGift(state: WorldState, rand: () => number): { gift: CrabGift; detail?: string } {
  const extras = extrasLeft(state);
  const used = new Set(state.reflections.map((r) => r.prompt));
  const weights: [CrabGift, number][] = [
    ['question', 3],
    ['build', 2.5],
    ['ora', 2.5],
    ['wardrobe', extras.length ? 2 : 0],
  ];
  const total = weights.reduce((s, [, w]) => s + w, 0);
  let roll = rand() * total;
  let gift: CrabGift = 'question';
  for (const [g, w] of weights) {
    if (roll < w) {
      gift = g;
      break;
    }
    roll -= w;
  }
  if (gift === 'wardrobe') return { gift, detail: extras[Math.floor(rand() * extras.length)] };
  if (gift === 'question') {
    const fresh = HAPPENSTANCE_QUESTIONS.filter((q) => !used.has(q.text));
    const list = fresh.length ? fresh : HAPPENSTANCE_QUESTIONS;
    return { gift, detail: list[Math.floor(rand() * list.length)].text };
  }
  return { gift };
}

/**
 * Somewhere on the island's flat top for the crab to wait: away from the
 * beacon, the builds and the jetty. `clear` can rule out more, in world
 * coordinates (the scene knows where the trees are).
 */
export function crabSpot(island: Island, rand: () => number, clear: (x: number, z: number) => boolean = () => true): { x: number; z: number } {
  const j = jettyOf(island);
  const fits = (lx: number, lz: number) => {
    if (!onPlateau(island, lx, lz, 1.4)) return false;
    if (Math.hypot(lx, lz) < 3) return false;
    if (island.builds.some((b) => Math.hypot(b.x - lx, b.z - lz) < formDef(b.form).radius + 1.4)) return false;
    const along = lx * Math.cos(j.angle) + lz * Math.sin(j.angle);
    const across = -lx * Math.sin(j.angle) + lz * Math.cos(j.angle);
    if (along > j.start - 1.5 && Math.abs(across) < j.width / 2 + 1.2) return false;
    return clear(island.x + lx, island.z + lz);
  };
  for (let i = 0; i < 60; i++) {
    const a = rand() * Math.PI * 2;
    const r = plateauRadius(island, a) * (0.45 + rand() * 0.35);
    const lx = Math.cos(a) * r;
    const lz = Math.sin(a) * r;
    if (fits(lx, lz)) return { x: round2(lx), z: round2(lz) };
  }
  // A crowded island: just off the beacon, which is always clear.
  return { x: 3, z: 0 };
}

function arrive(state: WorldState, now: number, rand: () => number, clear?: (x: number, z: number) => boolean): HermitCrab | null {
  const islands = crabIslands(state);
  if (!islands.length) return null;
  const island = islands[Math.floor(rand() * islands.length)];
  const spot = crabSpot(island, rand, clear);
  const { gift, detail } = pickGift(state, rand);
  state.crab = { islandId: island.id, x: spot.x, z: spot.z, gift, detail, arrivedAt: now };
  return state.crab;
}

/**
 * Give the crab its chance to come today. It comes at most once a day, on
 * about half of days, and only once there is an island of the player's own
 * for it to visit. Returns the crab if it has just arrived.
 */
export function checkCrab(
  state: WorldState,
  now: number,
  rand: () => number = Math.random,
  clear?: (x: number, z: number) => boolean,
): HermitCrab | null {
  if (state.crab) return null;
  const today = dayKey(now);
  if (state.crabDay === today) return null;
  // Wait for an island to visit before using up the day.
  if (!crabIslands(state).length) return null;
  state.crabDay = today;
  if (dailyRoll(state, today) >= CRAB_CHANCE) return null;
  return arrive(state, now, rand, clear);
}

/** Bring the crab now, whatever the day: for coaches showing how it works. It still counts as today's visit. */
export function summonCrab(
  state: WorldState,
  now: number,
  rand: () => number = Math.random,
  clear?: (x: number, z: number) => boolean,
): HermitCrab | null {
  if (state.crab) return state.crab;
  const crab = arrive(state, now, rand, clear);
  if (crab) state.crabDay = dayKey(now);
  return crab;
}

export interface CrabResult {
  gift: CrabGift;
  /** Ora actually added, after the growth bands. */
  ora: number;
  /** For a wardrobe gift, the extra found. */
  extra?: Accessory;
  /** For a question, the reflection kept. */
  reflection?: Reflection;
}

/**
 * Take what the crab brought. A question needs an answer, which is kept in
 * the journal like any reflection; it earns the reflection amount without
 * using up one of the day's three. Then the crab goes on its way.
 */
export function acceptCrabGift(state: WorldState, now: number, answer = ''): CrabResult {
  const crab = state.crab;
  if (!crab) throw new Error('The hermit crab has gone.');
  const island = state.islands.find((i) => i.id === crab.islandId);
  const result: CrabResult = { gift: crab.gift, ora: 0 };
  if (crab.gift === 'question') {
    const text = answer.trim();
    if (!text) throw new Error('Write something first, even a line.');
    const reflection: Reflection = {
      id: makeId('r'),
      islandId: crab.islandId,
      prompt: crab.detail ?? HAPPENSTANCE_QUESTIONS[0].text,
      text: text.slice(0, 4000),
      createdAt: now,
      rewarded: true,
    };
    state.reflections.push(reflection);
    result.reflection = reflection;
    result.ora = grantOra(state, REWARDS.reflection, 'happenstance', 'A question from the hermit crab', now);
  } else if (crab.gift === 'build') {
    state.giftBuilds += 1;
  } else if (crab.gift === 'ora') {
    result.ora = grantOra(state, CRAB_ORA, 'happenstance', 'Ora from the hermit crab', now);
  } else {
    const extra = (CRAB_EXTRAS.includes(crab.detail as Accessory) ? crab.detail : extrasLeft(state)[0]) as Accessory | undefined;
    if (extra && !state.found.includes(extra)) state.found.push(extra);
    result.extra = extra;
  }
  state.crabMeetings.push({ at: now, gift: crab.gift, islandName: island?.name ?? 'an island', detail: result.extra ?? crab.detail });
  state.crab = null;
  return result;
}
