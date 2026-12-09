import type { QualityId, WorldState } from './types';

export interface QualityDef {
  id: QualityId;
  name: string;
  hint: string;
  color: string;
}

export const QUALITIES: QualityDef[] = [
  { id: 'craft', name: 'Craft', hint: 'Skill, mastery, work done well', color: '#e2a03f' },
  { id: 'connection', name: 'Connection', hint: 'People, belonging, love', color: '#e27a86' },
  { id: 'curiosity', name: 'Curiosity', hint: 'Learning, exploring, wondering', color: '#36b3a6' },
  { id: 'vitality', name: 'Vitality', hint: 'Body, rest, energy', color: '#7dbf5e' },
  { id: 'purpose', name: 'Purpose', hint: 'Meaning, contribution, direction', color: '#8c7bd9' },
  { id: 'custom', name: 'Your own', hint: 'A quality you name yourself', color: '#4f9ee0' },
];

export const FREE_COLOR = '#e9dfc7';

export function qualityDef(id: QualityId): QualityDef {
  const def = QUALITIES.find((q) => q.id === id);
  if (!def) throw new Error(`Unknown quality ${id}`);
  return def;
}

/** Display name, using the player's own name for the custom quality. */
export function qualityName(id: QualityId, state: Pick<WorldState, 'customQualityName'>): string {
  if (id === 'custom') return state.customQualityName || 'Your own';
  return qualityDef(id).name;
}
