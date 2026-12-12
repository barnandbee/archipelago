// The rules of Ora: how it is split, what it holds up, and how it grows.
// Functions here change the world state in place and return what happened,
// so the UI can tell the player.

import { DEFAULT_APPEARANCE } from './appearance';
import { HOME_RADIUS, nearestFreeSlot } from './layout';
import { makeId } from './random';
import type {
  Appearance,
  Build,
  FormId,
  Island,
  OraEventKind,
  QualityId,
  Reflection,
  WorldState,
} from './types';

export const STARTING_ORA = 10;
export const HOME_BUILD_CAPACITY = 3;
/** A temporary island from an exercise needs no Ora and holds this many builds while the exercise runs. */
export const VISITING_ISLAND_BUILDS = 3;
/** Every island holds one build before it has any Ora, so a new island can have something on it straight away. */
export const FREE_BUILDS = 1;
export const MAX_ISLAND_QUALITIES = 3;
/** Ora is split in half steps, so the split stays a real decision rather than fine-tuning. */
export const ORA_STEP = 0.5;
/** What every island beyond Home costs just to keep going: the cost of switching between things. */
export const ISLAND_UPKEEP = 0.5;
/**
 * Ora grows more slowly the more there is. Rewards are paid at `rate` while
 * the total is below `upTo`.
 */
export const GROWTH_BANDS = [
  { upTo: 12, rate: 1 },
  { upTo: 15, rate: 0.5 },
  { upTo: Infinity, rate: 0.2 },
];

export const REWARDS = {
  reflection: 0.2,
  reflectionsPerDay: 3,
  milestone: 0.5,
  milestonesPerDay: 2,
  returnPerDay: 0.1,
  returnMax: 0.5,
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

// ---------------------------------------------------------------- creation

export function createWorld(
  characterName: string,
  customQualityName: string,
  now: number,
  appearance: Appearance = DEFAULT_APPEARANCE,
): WorldState {
  const home: Island = {
    id: 'home',
    name: 'Home',
    qualities: [],
    ora: 0,
    x: 0,
    z: 0,
    radius: HOME_RADIUS,
    seed: 3.7,
    slot: -1,
    parentId: null,
    builds: [],
    createdAt: now,
    home: true,
  };
  return {
    version: 1,
    characterName: characterName.trim().slice(0, 40) || 'Wanderer',
    customQualityName: customQualityName.trim().slice(0, 24) || 'Play',
    appearance: { ...appearance },
    oraTotal: STARTING_ORA,
    islands: [home],
    released: [],
    releasedIslands: [],
    tags: [],
    reflections: [],
    oraLog: [{ at: now, amount: STARTING_ORA, kind: 'start', reason: 'The Ora you started with' }],
    exercises: [],
    activeExercise: null,
    inbox: [],
    lastVisit: now,
    createdAt: now,
    stitches: [],
    crab: null,
    crabDay: '',
    crabMeetings: [],
    giftBuilds: 0,
    found: [],
  };
}

/** A temporary island from an exercise: it costs no Ora and leaves when the exercise ends. */
export function isVisiting(island: Island): boolean {
  return island.coach?.temporary === true;
}

export function getIsland(state: WorldState, id: string): Island {
  const island = state.islands.find((i) => i.id === id);
  if (!island) throw new Error(`No island ${id}`);
  return island;
}

export function homeIsland(state: WorldState): Island {
  return state.islands.find((i) => i.home) ?? state.islands[0];
}

// ---------------------------------------------------------------- splitting Ora

/** Round down to a whole number of Ora steps. */
export function floorStep(n: number): number {
  return Math.floor(n / ORA_STEP + 1e-6) * ORA_STEP;
}

export function snapStep(n: number): number {
  return Math.round(n / ORA_STEP) * ORA_STEP;
}

export function allocatedOra(state: WorldState): number {
  return round2(state.islands.reduce((sum, i) => (i.home ? sum : sum + i.ora), 0));
}

/** Islands that cost upkeep: every island except Home and temporary exercise islands. */
export function islandCount(state: WorldState): number {
  return state.islands.filter((i) => !i.home && !isVisiting(i)).length;
}

/** Ora spent keeping the islands going, before any is given to them. */
export function upkeepOra(state: WorldState): number {
  return round2(islandCount(state) * ISLAND_UPKEEP);
}

/** Ora not given to any island and not spent on upkeep. It rests at Home. */
export function freeOra(state: WorldState): number {
  return Math.max(0, round2(state.oraTotal - upkeepOra(state) - allocatedOra(state)));
}

/** The most an island could hold right now: what it has plus whole steps of the free Ora. */
export function maxIslandOra(state: WorldState, island: Island): number {
  if (island.home || isVisiting(island)) return 0;
  return floorStep(island.ora + freeOra(state));
}

/**
 * Set an island's Ora, in half steps. It can only rise by as much free Ora as
 * there is: to give more, take it from somewhere else first. Returns the value set.
 */
export function setIslandOra(state: WorldState, islandId: string, value: number): number {
  const island = getIsland(state, islandId);
  if (island.home || isVisiting(island)) return 0;
  const v = Math.min(maxIslandOra(state, island), Math.max(0, snapStep(value)));
  island.ora = round2(v);
  return island.ora;
}

/** A new island needs enough free Ora to cover its upkeep. */
export function canRaiseIsland(state: WorldState): boolean {
  return freeOra(state) + 1e-6 >= ISLAND_UPKEEP;
}

/** How many ordinary builds an island can hold awake: one to start, and one more per whole Ora. */
export function buildCapacity(island: Island, oraValue = island.ora): number {
  // Home takes no new builds. Older worlds may still have a few there; they stay awake.
  if (island.home) return HOME_BUILD_CAPACITY;
  if (isVisiting(island)) return VISITING_ISLAND_BUILDS;
  return FREE_BUILDS + Math.floor(oraValue + 1e-6);
}

/** Builds that take space on an island: not milestones, and not gifts from the hermit crab. */
function regularBuilds(island: Island): Build[] {
  return island.builds.filter((b) => !b.milestone && !b.gift);
}

export function regularBuildCount(island: Island): number {
  return regularBuilds(island).length;
}

/** Builds are held awake in the order they were made. Milestones and gifts never sleep. */
export function isBuildAwake(island: Island, build: Build): boolean {
  if (build.milestone || build.gift) return true;
  const index = regularBuilds(island).findIndex((b) => b.id === build.id);
  return index >= 0 && index < buildCapacity(island);
}

/** How many builds would be dormant if the island held this much Ora. */
export function dormantCount(island: Island, oraValue = island.ora): number {
  return Math.max(0, regularBuildCount(island) - buildCapacity(island, oraValue));
}

/** Builds and milestones go on islands. Home keeps the well. */
export function canBuild(island: Island): boolean {
  if (island.home || island.coach?.leaving) return false;
  return regularBuildCount(island) < buildCapacity(island);
}

/** 0..1, used for how alive an island looks. */
export function islandVitality(_state: WorldState, island: Island): number {
  // Home stays green however the Ora is split: it is where you live.
  if (island.home || isVisiting(island)) return 1;
  return 1 - Math.exp(-island.ora / 1.6);
}

/** The qualities are what the islands' Ora adds up to. Each island splits its Ora evenly across what it feeds. */
export function qualityValues(state: WorldState): Record<QualityId, number> {
  const values: Record<QualityId, number> = {
    craft: 0,
    connection: 0,
    curiosity: 0,
    vitality: 0,
    purpose: 0,
    custom: 0,
  };
  for (const island of state.islands) {
    if (island.home || island.qualities.length === 0) continue;
    const share = island.ora / island.qualities.length;
    for (const q of island.qualities) values[q] += share;
  }
  for (const key of Object.keys(values) as QualityId[]) values[key] = round2(values[key]);
  return values;
}

// ---------------------------------------------------------------- growing Ora

/** How much a reward of `base` actually adds when the total is already `total`. */
export function growthFor(total: number, base: number): number {
  let left = base;
  let t = total;
  let added = 0;
  for (const band of GROWTH_BANDS) {
    if (left <= 1e-9) break;
    if (t >= band.upTo) continue;
    // Base reward needed to fill the rest of this band.
    const room = (band.upTo - t) / band.rate;
    const used = Math.min(left, room);
    added += used * band.rate;
    t += used * band.rate;
    left -= used;
  }
  return round2(added);
}

/** The rate rewards are paid at for the current total, e.g. 0.5 for half. */
export function growthRate(total: number): number {
  return GROWTH_BANDS.find((b) => total < b.upTo)?.rate ?? GROWTH_BANDS[GROWTH_BANDS.length - 1].rate;
}

/**
 * Add Ora. Everything except the starting Ora is slowed by the growth bands,
 * so the total can't simply keep climbing. Returns what was actually added.
 */
export function grantOra(state: WorldState, amount: number, kind: OraEventKind, reason: string, now: number): number {
  const a = kind === 'start' ? round2(amount) : growthFor(state.oraTotal, amount);
  if (a <= 0) return 0;
  state.oraTotal = round2(state.oraTotal + a);
  state.oraLog.push({ at: now, amount: a, kind, reason });
  return a;
}

function grantsToday(state: WorldState, kind: OraEventKind, now: number): number {
  const today = dayKey(now);
  return state.oraLog.filter((e) => e.kind === kind && dayKey(e.at) === today).length;
}

export function reflectionRewardAvailable(state: WorldState, now: number): number {
  return grantsToday(state, 'reflection', now) < REWARDS.reflectionsPerDay ? REWARDS.reflection : 0;
}

export function milestoneRewardAvailable(state: WorldState, now: number): number {
  return grantsToday(state, 'milestone', now) < REWARDS.milestonesPerDay ? REWARDS.milestone : 0;
}

export function addReflection(
  state: WorldState,
  input: { islandId: string; prompt: string; text: string; packId?: string },
  now: number,
): { reflection: Reflection; reward: number } {
  const island = getIsland(state, input.islandId);
  const available = reflectionRewardAvailable(state, now);
  const reflection: Reflection = {
    id: makeId('r'),
    islandId: island.id,
    prompt: input.prompt,
    text: input.text.trim(),
    createdAt: now,
    rewarded: available > 0,
    packId: input.packId,
  };
  state.reflections.push(reflection);
  const reward = grantOra(state, available, 'reflection', `Reflected on ${island.name}`, now);
  return { reflection, reward };
}

/** A small tide of Ora for coming back. No penalty for staying away. */
export function applyReturnTide(state: WorldState, now: number): number {
  const days = Math.floor((now - state.lastVisit) / DAY_MS);
  state.lastVisit = Math.max(state.lastVisit, now);
  if (days < 1) return 0;
  const amount = Math.min(REWARDS.returnMax, days * REWARDS.returnPerDay);
  return grantOra(state, amount, 'return', `The tide while you were away (${days} day${days === 1 ? '' : 's'})`, now);
}

// ---------------------------------------------------------------- islands and builds

export function validIslandName(name: string): string {
  const n = name.trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!n) throw new Error('Give the island a name.');
  return n;
}

export function validQualities(qualities: QualityId[]): QualityId[] {
  const unique = [...new Set(qualities)];
  if (unique.length === 0) throw new Error('Choose at least one quality this island feeds.');
  if (unique.length > MAX_ISLAND_QUALITIES) throw new Error(`An island can feed up to ${MAX_ISLAND_QUALITIES} qualities.`);
  return unique;
}

export function raiseIsland(
  state: WorldState,
  input: { name: string; qualities: QualityId[]; ora: number; fromId: string },
  now: number,
): Island {
  const name = validIslandName(input.name);
  const qualities = validQualities(input.qualities);
  if (!canRaiseIsland(state)) {
    throw new Error(`A new island needs ${ISLAND_UPKEEP} Ora free to keep it going. Move some Ora back to Home first.`);
  }
  const from = getIsland(state, input.fromId);
  const slot = nearestFreeSlot(state.islands, from);
  if (!slot) throw new Error('There is no more room in the archipelago.');
  const island: Island = {
    id: makeId('i'),
    name,
    qualities,
    ora: 0,
    x: slot.x,
    z: slot.z,
    radius: slot.radius,
    seed: slot.seed,
    slot: slot.index,
    parentId: from.id,
    builds: [],
    createdAt: now,
  };
  state.islands.push(island);
  setIslandOra(state, island.id, input.ora);
  return island;
}

export function updateIsland(state: WorldState, islandId: string, input: { name: string; qualities: QualityId[] }): void {
  const island = getIsland(state, islandId);
  if (island.home || isVisiting(island)) return;
  island.name = validIslandName(input.name);
  island.qualities = validQualities(input.qualities);
}

export function placeBuild(
  state: WorldState,
  islandId: string,
  input: { form: FormId; label: string; story: string; x: number; z: number; rot: number; milestone?: boolean; gift?: boolean; tags?: string[] },
  now: number,
): { build: Build; reward: number } {
  const island = getIsland(state, islandId);
  if (island.home) throw new Error('Builds and milestones go on islands. Raise one, or row to one, to build.');
  if (island.coach?.leaving) throw new Error(`${island.name} is leaving now its exercise has ended.`);
  const label = input.label.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!label) throw new Error('Give it a name, so you know what it stands for.');
  const gift = !input.milestone && !!input.gift;
  if (gift && state.giftBuilds < 1) throw new Error('There is no gift from the hermit crab to place.');
  if (!input.milestone && !gift && !canBuild(island)) {
    throw new Error(`${island.name} needs more Ora to hold another build.`);
  }
  const build: Build = {
    id: makeId('b'),
    form: input.milestone ? 'stone' : input.form,
    label,
    story: input.story.trim().slice(0, 2000),
    x: round2(input.x),
    z: round2(input.z),
    rot: round2(input.rot),
    createdAt: now,
    milestone: input.milestone || undefined,
    gift: gift || undefined,
    tags: (input.tags ?? []).filter((t, i, all) => all.indexOf(t) === i && state.tags.some((x) => x.id === t)).slice(0, 4),
  };
  island.builds.push(build);
  if (gift) state.giftBuilds -= 1;
  let reward = 0;
  if (input.milestone) {
    reward = grantOra(state, milestoneRewardAvailable(state, now), 'milestone', `Milestone: ${label}`, now);
  }
  return { build, reward };
}

/** Let a build go. It leaves the island and is kept in the driftwood archive with a note. */
export function releaseBuild(state: WorldState, islandId: string, buildId: string, note: string, now: number): void {
  const island = getIsland(state, islandId);
  const index = island.builds.findIndex((b) => b.id === buildId);
  if (index < 0) return;
  const [build] = island.builds.splice(index, 1);
  state.released.push({ build, islandName: island.name, releasedAt: now, note: note.trim().slice(0, 1000) });
}

/**
 * Let a whole island go. Its builds go to the driftwood, its Ora and upkeep
 * return to Home, and islands raised from it are joined to its parent instead.
 */
export function releaseIsland(state: WorldState, islandId: string, note: string, now: number): void {
  const island = getIsland(state, islandId);
  if (island.home) return;
  const cleanNote = note.trim().slice(0, 1000);
  const visiting = isVisiting(island);
  for (const build of island.builds) {
    state.released.push({ build, islandName: island.name, releasedAt: now, note: cleanNote, withIsland: visiting || undefined });
  }
  for (const other of state.islands) {
    if (other.parentId === island.id) other.parentId = island.parentId ?? 'home';
  }
  state.islands = state.islands.filter((i) => i.id !== island.id);
  // A hermit crab waiting there goes with it.
  if (state.crab?.islandId === island.id) state.crab = null;
  state.releasedIslands.push({
    id: island.id,
    name: island.name,
    qualities: [...island.qualities],
    createdAt: island.createdAt,
    releasedAt: now,
    note: cleanNote,
    fromExercise: island.coach ? true : undefined,
    temporary: visiting || undefined,
  });
}

/** The island's name, including islands that have been let go. */
export function islandNameById(state: WorldState, id: string): string {
  const live = state.islands.find((i) => i.id === id);
  if (live) return live.home ? 'Home' : live.name;
  return state.releasedIslands.find((i) => i.id === id)?.name ?? 'An island you let go';
}
