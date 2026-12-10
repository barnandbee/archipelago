// Labels (called tags in code, because a build's own name is already its
// `label`). The player makes them up and puts them on builds anywhere, so
// themes such as "Italy" or "youth" can be traced across islands.

import { makeId } from './random';
import type { Build, Island, Tag, WorldState } from './types';

export const TAG_COLORS = ['#e2574c', '#f0a73a', '#e3c63c', '#6cbf5a', '#3fb0a0', '#4a90d9', '#8c6fd9', '#d963a8', '#9a6b47', '#5d6b7a'];
export const MAX_TAGS = 40;
export const MAX_TAGS_PER_BUILD = 4;
export const MAX_TAG_LENGTH = 24;

export function validTagName(name: string): string {
  const n = name.trim().replace(/\s+/g, ' ').slice(0, MAX_TAG_LENGTH);
  if (!n) throw new Error('Give the label a name.');
  return n;
}

export function findTag(state: WorldState, id: string): Tag | undefined {
  return state.tags.find((t) => t.id === id);
}

export function findTagByName(state: WorldState, name: string): Tag | undefined {
  const key = name.trim().toLowerCase();
  return state.tags.find((t) => t.name.toLowerCase() === key);
}

/** The colour used least so far, so new labels stay easy to tell apart. */
function nextColor(state: WorldState): string {
  const counts = TAG_COLORS.map((c) => state.tags.filter((t) => t.color === c).length);
  const min = Math.min(...counts);
  return TAG_COLORS[counts.indexOf(min)];
}

/** Make a label, or return the existing one with the same name. */
export function createTag(state: WorldState, name: string): Tag {
  const clean = validTagName(name);
  const existing = findTagByName(state, clean);
  if (existing) return existing;
  if (state.tags.length >= MAX_TAGS) throw new Error(`You can have up to ${MAX_TAGS} labels.`);
  const tag: Tag = { id: makeId('t'), name: clean, color: nextColor(state) };
  state.tags.push(tag);
  return tag;
}

export function renameTag(state: WorldState, id: string, name: string): void {
  const tag = findTag(state, id);
  if (!tag) return;
  const clean = validTagName(name);
  const clash = findTagByName(state, clean);
  if (clash && clash.id !== id) throw new Error(`There is already a label called “${clash.name}”.`);
  tag.name = clean;
}

export function setTagColor(state: WorldState, id: string, color: string): void {
  const tag = findTag(state, id);
  if (tag && TAG_COLORS.includes(color)) tag.color = color;
}

/** Remove a label everywhere, including from released builds. */
export function deleteTag(state: WorldState, id: string): void {
  state.tags = state.tags.filter((t) => t.id !== id);
  const strip = (b: Build) => (b.tags = b.tags.filter((t) => t !== id));
  for (const island of state.islands) island.builds.forEach(strip);
  for (const r of state.released) strip(r.build);
}

/** Put a label on a build, or take it off. Returns whether it is now on. */
export function toggleBuildTag(state: WorldState, islandId: string, buildId: string, tagId: string): boolean {
  const build = state.islands.find((i) => i.id === islandId)?.builds.find((b) => b.id === buildId);
  if (!build || !findTag(state, tagId)) return false;
  if (build.tags.includes(tagId)) {
    build.tags = build.tags.filter((t) => t !== tagId);
    return false;
  }
  if (build.tags.length >= MAX_TAGS_PER_BUILD) throw new Error(`A build can carry up to ${MAX_TAGS_PER_BUILD} labels.`);
  build.tags.push(tagId);
  return true;
}

export function tagsOf(state: WorldState, build: Build): Tag[] {
  return build.tags.map((id) => findTag(state, id)).filter((t): t is Tag => !!t);
}

/** Every standing build that carries a label, with its island. */
export function tagUses(state: WorldState, tagId: string): { island: Island; build: Build }[] {
  const out: { island: Island; build: Build }[] = [];
  for (const island of state.islands) {
    for (const build of island.builds) if (build.tags.includes(tagId)) out.push({ island, build });
  }
  return out;
}

export function releasedTagUses(state: WorldState, tagId: string): number {
  return state.released.filter((r) => r.build.tags.includes(tagId)).length;
}
