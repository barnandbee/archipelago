import type { FormId } from './types';

export interface FormDef {
  id: FormId;
  name: string;
  meaning: string;
  /** Collision radius in world units. */
  radius: number;
}

/** The symbolic library. Each form carries a suggested meaning; the player's label carries theirs. */
export const FORMS: FormDef[] = [
  { id: 'lighthouse', name: 'Lighthouse', meaning: 'Direction. Something that guides you, or that you want to guide others.', radius: 0.9 },
  { id: 'sapling', name: 'Sapling', meaning: 'Growth. Something you are nurturing slowly.', radius: 0.5 },
  { id: 'hearth', name: 'Hearth', meaning: 'Warmth and belonging. People, home, comfort.', radius: 0.8 },
  { id: 'workshop', name: 'Workshop', meaning: 'Craft. Where a skill gets practised.', radius: 1.3 },
  { id: 'tower', name: 'Tower', meaning: 'Ambition. Something you are building upward.', radius: 0.9 },
  { id: 'bench', name: 'Bench', meaning: 'Rest. A place to stop and notice.', radius: 0.8 },
  { id: 'garden', name: 'Garden', meaning: 'Care. Small things tended often.', radius: 1.1 },
  { id: 'telescope', name: 'Telescope', meaning: 'Curiosity. Looking further ahead or further out.', radius: 0.6 },
  { id: 'windmill', name: 'Windmill', meaning: 'Steady effort. Work that keeps turning.', radius: 1.0 },
  { id: 'arch', name: 'Arch', meaning: 'Threshold. A beginning, an ending, a change of state.', radius: 0.4 },
  { id: 'boat', name: 'Boat', meaning: 'Adventure. Somewhere you might set out for.', radius: 1.0 },
  { id: 'bell', name: 'Bell', meaning: 'Voice. Something you want to say, or be heard for.', radius: 0.7 },
];

export const MILESTONE_FORM: FormDef = {
  id: 'stone',
  name: 'Milestone post',
  meaning: 'Milestone. Something that happened and is worth marking.',
  radius: 0.6,
};

export function formDef(id: FormId): FormDef {
  if (id === 'stone') return MILESTONE_FORM;
  const def = FORMS.find((f) => f.id === id);
  if (!def) throw new Error(`Unknown form ${id}`);
  return def;
}

export function isFormId(value: unknown): value is FormId {
  return typeof value === 'string' && (value === 'stone' || FORMS.some((f) => f.id === value));
}
