// Exercise packs: short guided exercises a coach writes and sends as a code
// (or a link). The player opens one inside their own world. Nothing is sent
// anywhere: the whole exercise lives in the code.

import { grantOra, round2 } from './rules';
import { isFormId } from './forms';
import type { ExercisePack, ExerciseProgress, ExerciseStep, StepType, WorldState } from './types';

const PREFIX = 'ARCH1.';
export const STEP_TYPES: { type: StepType; label: string; hint: string }[] = [
  { type: 'reflect', label: 'Reflect', hint: 'The player writes a response to your prompt.' },
  { type: 'build', label: 'Build', hint: 'The player places something on an island.' },
  { type: 'milestone', label: 'Mark a milestone', hint: 'The player raises a standing stone for something that happened.' },
  { type: 'raise', label: 'Raise an island', hint: 'The player raises and names a new island.' },
  { type: 'allocate', label: 'Move Ora', hint: 'The player looks at how their Ora is split and adjusts it.' },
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

export interface AdvanceResult {
  advanced: boolean;
  completed: boolean;
  reward: number;
  title: string;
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
  return { advanced: true, completed: true, reward, title: p.pack.title };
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
