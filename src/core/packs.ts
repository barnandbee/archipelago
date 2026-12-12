// Exercise packs: short guided exercises a coach writes and sends as a code
// (or a link). The player opens one inside their own world. Nothing is sent
// anywhere: the whole exercise lives in the code.

import { isFormId } from './forms';
import { nearestFreeSlot } from './layout';
import { makeId } from './random';
import { MAX_TAG_LENGTH } from './tags';
import {
  canRaiseIsland,
  grantOra,
  homeIsland,
  ISLAND_UPKEEP,
  isVisiting,
  MAX_ISLAND_QUALITIES,
  releaseIsland,
  round2,
  setIslandOra,
} from './rules';
import type { ExercisePack, ExerciseProgress, ExerciseStep, Island, QualityId, StepType, WorldState } from './types';

const QUALITY_IDS: QualityId[] = ['craft', 'connection', 'curiosity', 'vitality', 'purpose', 'custom'];

const PREFIX = 'ARCH1.';
export const STEP_TYPES: { type: StepType; label: string; hint: string }[] = [
  { type: 'reflect', label: 'Reflect', hint: 'The player writes a response to your prompt.' },
  { type: 'build', label: 'Build', hint: 'The player places something on an island.' },
  { type: 'milestone', label: 'Mark a milestone', hint: 'The player puts up a milestone post for something that happened.' },
  { type: 'raise', label: 'Raise an island', hint: 'The player raises and names a new island.' },
  { type: 'allocate', label: 'Move Ora', hint: 'The player looks at how their Ora is split and adjusts it.' },
  {
    type: 'matters',
    label: 'Check equilibrium',
    hint: 'The player says how much each island matters to them and sees it beside where their Ora goes, aiming for equilibrium.',
  },
  {
    type: 'island',
    label: 'Add an island',
    hint: 'An island you name rises in their world. It can leave when the exercise ends, or stay for good.',
  },
];
export const MAX_STEPS = 10;
export const MAX_REWARD = 2;

function hashString(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code: string): string {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Check and tidy a pack from any source. Throws a message a person can act on. */
export function validatePack(raw: unknown): ExercisePack {
  if (!raw || typeof raw !== 'object') throw new Error('That code does not contain an exercise.');
  const r = raw as Record<string, unknown>;
  const title = text(r.title, 80);
  if (!title) throw new Error('The exercise needs a title.');
  const stepsRaw = Array.isArray(r.steps) ? r.steps : [];
  const steps: ExerciseStep[] = [];
  for (const s of stepsRaw.slice(0, MAX_STEPS)) {
    if (!s || typeof s !== 'object') continue;
    const so = s as Record<string, unknown>;
    const type = so.type as StepType;
    if (!STEP_TYPES.some((t) => t.type === type)) continue;
    const prompt = text(so.prompt, 500);
    if (!prompt) continue;
    const step: ExerciseStep = { type, prompt };
    if (type === 'build' && isFormId(so.form) && so.form !== 'stone') step.form = so.form;
    if (type === 'build' || type === 'milestone') {
      const label = text(so.label, 200).replace(/\s+/g, ' ').slice(0, MAX_TAG_LENGTH).trim();
      if (label) step.label = label;
    }
    if (type === 'island') {
      const io = (so.island && typeof so.island === 'object' ? so.island : {}) as Record<string, unknown>;
      const name = text(io.name, 40);
      if (!name) continue;
      const qualities = (Array.isArray(io.qualities) ? io.qualities : [])
        .filter((q): q is QualityId => QUALITY_IDS.includes(q as QualityId))
        .filter((q, i, all) => all.indexOf(q) === i)
        .slice(0, MAX_ISLAND_QUALITIES);
      // An island that stays has to feed something, like any other island.
      const temporary = io.temporary !== false || qualities.length === 0;
      step.island = { name, qualities, temporary };
    }
    steps.push(step);
  }
  if (steps.length === 0) throw new Error('The exercise needs at least one step with a prompt.');
  const rewardNum = typeof r.reward === 'number' && Number.isFinite(r.reward) ? r.reward : 1;
  const pack: Omit<ExercisePack, 'id'> = {
    title,
    author: text(r.author, 60),
    intro: text(r.intro, 1000),
    steps,
    reward: round2(Math.min(MAX_REWARD, Math.max(0, rewardNum))),
  };
  const id = text(r.id, 40) || `p_${hashString(JSON.stringify(pack))}`;
  return { id, ...pack };
}

export function encodePack(pack: Omit<ExercisePack, 'id'> & { id?: string }): string {
  const clean = validatePack(pack);
  return PREFIX + toBase64Url(JSON.stringify(clean));
}

/** Accepts a bare code, a code with spaces or line breaks, or a link containing ?pack= / #pack=. */
export function decodePack(input: string): ExercisePack {
  let s = input.trim();
  const fromLink = s.match(/[?#&]pack=([A-Za-z0-9._\-]+)/);
  if (fromLink) s = fromLink[1];
  s = s.replace(/\s+/g, '');
  if (!s.startsWith(PREFIX)) throw new Error('That does not look like an Archipelago exercise code. Codes start with ARCH1.');
  let json: unknown;
  try {
    json = JSON.parse(fromBase64Url(s.slice(PREFIX.length)));
  } catch {
    throw new Error('The code is incomplete or damaged. Try copying it again.');
  }
  return validatePack(json);
}

// ---------------------------------------------------------------- playing an exercise

export type ReceiveResult = 'added' | 'already-waiting' | 'already-played';

export function receivePack(state: WorldState, pack: ExercisePack): ReceiveResult {
  if (state.inbox.some((p) => p.id === pack.id)) return 'already-waiting';
  if (state.exercises.some((e) => e.pack.id === pack.id)) return 'already-played';
  state.inbox.push(pack);
  return 'added';
}

export function findProgress(state: WorldState, packId: string): ExerciseProgress | undefined {
  return state.exercises.find((e) => e.pack.id === packId);
}

/** Start a pack from the inbox, or replay one already played (it only rewards Ora once). */
export function startExercise(state: WorldState, packId: string, now: number): ExerciseProgress {
  const inboxIndex = state.inbox.findIndex((p) => p.id === packId);
  let progress = findProgress(state, packId);
  if (inboxIndex >= 0) {
    const [pack] = state.inbox.splice(inboxIndex, 1);
    if (!progress) {
      progress = { pack, step: 0, startedAt: now, answers: [] };
      state.exercises.push(progress);
    }
  }
  if (!progress) throw new Error('That exercise is not in this world.');
  if (progress.step >= progress.pack.steps.length) {
    progress.step = 0;
    progress.answers = [];
    progress.startedAt = now;
  }
  state.activeExercise = packId;
  return progress;
}

export function activeProgress(state: WorldState): ExerciseProgress | null {
  if (!state.activeExercise) return null;
  return findProgress(state, state.activeExercise) ?? null;
}

export function currentStep(state: WorldState): ExerciseStep | null {
  const p = activeProgress(state);
  if (!p) return null;
  return p.pack.steps[p.step] ?? null;
}

export function setAsideExercise(state: WorldState): void {
  state.activeExercise = null;
}

// ---------------------------------------------------------------- islands from exercises

/** Temporary islands an exercise has added and that are still in the world. */
export function visitingIslands(state: WorldState, packId: string): Island[] {
  return state.islands.filter((i) => i.coach?.packId === packId && isVisiting(i));
}

/** Whether the current step's island can rise now. A permanent one needs Ora free for its upkeep. */
export function exerciseIslandBlocker(state: WorldState): string | null {
  const step = currentStep(state);
  if (!step?.island) return null;
  if (step.island.temporary) return null;
  if (!canRaiseIsland(state)) return `This island stays after the exercise, so like any island it needs ${ISLAND_UPKEEP} Ora free to keep it going. Move some Ora back to Home first.`;
  return null;
}

/**
 * Raise the island the current exercise step adds, and complete the step.
 * Temporary islands take no Ora. Permanent ones cost upkeep like any island and
 * can be given Ora as they rise.
 */
export function raiseExerciseIsland(state: WorldState, ora: number, now: number): { island: Island; result: AdvanceResult } {
  const p = activeProgress(state);
  const step = currentStep(state);
  if (!p || !step || step.type !== 'island' || !step.island) throw new Error('There is no island waiting to rise.');
  const blocker = exerciseIslandBlocker(state);
  if (blocker) throw new Error(blocker);
  const spec = step.island;
  let island = spec.temporary ? visitingIslands(state, p.pack.id).find((i) => i.name === spec.name) : undefined;
  // Begun again before the last one sank: it stays.
  if (island?.coach) delete island.coach.leaving;
  if (!island) {
    const home = homeIsland(state);
    const slot = nearestFreeSlot(state.islands, home);
    if (!slot) throw new Error('There is no more room in the archipelago.');
    island = {
      id: makeId('i'),
      name: spec.name,
      qualities: [...spec.qualities],
      ora: 0,
      x: slot.x,
      z: slot.z,
      radius: slot.radius,
      seed: slot.seed,
      slot: slot.index,
      parentId: home.id,
      builds: [],
      createdAt: now,
      coach: { packId: p.pack.id, packTitle: p.pack.title, author: p.pack.author, temporary: spec.temporary },
    };
    state.islands.push(island);
    if (!spec.temporary) setIslandOra(state, island.id, ora);
  }
  const result = advanceExercise(state, 'island', island.name, now);
  return { island: state.islands.find((i) => i.id === island!.id) ?? island, result };
}

/**
 * When an exercise ends, its temporary islands get ready to leave. They stay
 * until the player is back on Home, so nothing vanishes from under them.
 * Returns their names.
 */
function markIslandsLeaving(state: WorldState, packId: string): string[] {
  const leaving: string[] = [];
  for (const island of visitingIslands(state, packId)) {
    island.coach!.leaving = true;
    leaving.push(island.name);
  }
  return leaving;
}

/** Islands whose exercise has ended, waiting to sink. */
export function leavingIslands(state: WorldState): Island[] {
  return state.islands.filter((i) => i.coach?.leaving);
}

/** Sink every island whose exercise has ended. Their builds go to the driftwood. Returns their names. */
export function sinkLeavingIslands(state: WorldState, now: number): string[] {
  const gone: string[] = [];
  for (const island of leavingIslands(state)) {
    releaseIsland(state, island.id, `A temporary island from “${island.coach!.packTitle}”.`, now);
    gone.push(island.name);
  }
  return gone;
}

/**
 * Stop an exercise part way through. Its temporary islands get ready to leave,
 * what was written stays in the journal, and it goes back to the waiting list
 * (or, if it was finished before, back to finished). Returns the leaving islands' names.
 */
export function stopExercise(state: WorldState, packId: string): string[] {
  const p = findProgress(state, packId);
  if (!p) return [];
  if (state.activeExercise === packId) state.activeExercise = null;
  const leaving = markIslandsLeaving(state, packId);
  if (p.completedAt) {
    p.step = p.pack.steps.length;
  } else {
    state.exercises = state.exercises.filter((e) => e !== p);
    if (!state.inbox.some((x) => x.id === packId)) state.inbox.push(p.pack);
  }
  return leaving;
}

export interface AdvanceResult {
  advanced: boolean;
  completed: boolean;
  reward: number;
  title: string;
  /** Names of temporary islands that will leave because the exercise ended. */
  islandsLeaving?: string[];
}

/** Called whenever the player does something an exercise step might be waiting for. */
export function advanceExercise(state: WorldState, type: StepType, answer: string, now: number): AdvanceResult {
  const p = activeProgress(state);
  const none: AdvanceResult = { advanced: false, completed: false, reward: 0, title: '' };
  if (!p) return none;
  const step = p.pack.steps[p.step];
  if (!step || step.type !== type) return none;
  p.answers[p.step] = answer.slice(0, 2000);
  p.step += 1;
  if (p.step < p.pack.steps.length) return { advanced: true, completed: false, reward: 0, title: p.pack.title };
  let reward = 0;
  if (!p.completedAt) {
    reward = grantOra(state, p.pack.reward, 'exercise', `Exercise: ${p.pack.title}`, now);
  }
  p.completedAt = p.completedAt ?? now;
  state.activeExercise = null;
  const islandsLeaving = markIslandsLeaving(state, p.pack.id);
  return { advanced: true, completed: true, reward, title: p.pack.title, islandsLeaving };
}

/** A built-in exercise so the guided mode can be tried without a coach. */
export const SAMPLE_PACK: ExercisePack = validatePack({
  id: 'sample_lighthouse',
  title: 'Where the light points',
  author: 'Archipelago',
  intro:
    'A short exercise about direction. You will name what you want more of, mark it, and then check whether your Ora agrees.',
  reward: 1,
  steps: [
    { type: 'reflect', prompt: 'When your work feels most like your own, what are you doing?' },
    {
      type: 'build',
      form: 'lighthouse',
      prompt: 'Place a lighthouse on the island closest to what you just described. Name it after the direction you want to head.',
    },
    { type: 'allocate', prompt: 'Look at how your Ora is split. Does it match the direction you just named? Move some if it does not.' },
    { type: 'reflect', prompt: 'What did you move, or choose not to move? What would it cost?' },
  ],
});

/** A sample that adds a temporary island for the length of the exercise. */
export const PROCRASTINATION_PACK: ExercisePack = validatePack({
  id: 'sample_procrastination',
  title: 'Procrastination Island',
  author: 'Archipelago',
  intro:
    'A short visit to an island for the things you keep putting off. It is only there for this exercise: once you finish and are back on Home, it sinks back into the sea. What you wrote stays in your journal.',
  reward: 1,
  steps: [
    {
      type: 'island',
      island: { name: 'Procrastination Island', qualities: [], temporary: true },
      prompt: 'An island is waiting to rise for the things you keep putting off. Let it rise, then row over.',
    },
    {
      type: 'reflect',
      prompt: 'Stand on Procrastination Island and use its beacon. What are you putting off at the moment? Name one thing, as plainly as you can.',
    },
    {
      type: 'build',
      form: 'arch',
      label: 'putting off',
      prompt: 'Place something on Procrastination Island that stands for it, and name it after the thing itself.',
    },
    { type: 'reflect', prompt: 'What does putting it off protect you from? And what is it costing you?' },
    { type: 'reflect', prompt: 'What is the smallest first step you could take this week?' },
  ],
});

export const SAMPLE_PACKS: ExercisePack[] = [SAMPLE_PACK, PROCRASTINATION_PACK];
