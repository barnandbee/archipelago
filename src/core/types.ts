// The saved shape of a world. Everything here is plain data so it can be
// stored, exported and migrated without touching the renderer.

export type QualityId = 'craft' | 'connection' | 'curiosity' | 'vitality' | 'purpose' | 'custom';

export type FormId =
  | 'lighthouse'
  | 'sapling'
  | 'hearth'
  | 'workshop'
  | 'tower'
  | 'bench'
  | 'garden'
  | 'telescope'
  | 'windmill'
  | 'arch'
  | 'boat'
  | 'bell'
  | 'stone';

export interface Build {
  id: string;
  form: FormId;
  label: string;
  story: string;
  /** Position relative to the island centre. */
  x: number;
  z: number;
  rot: number;
  createdAt: number;
  /** Milestones are standing stones. They never go dormant and take no build space. */
  milestone?: boolean;
  /** Ids of the player's labels on this build (shown as "labels" in the game). */
  tags: string[];
}

/** A label the player made up, such as "Italy" or "youth", that can go on builds anywhere. */
export interface Tag {
  id: string;
  name: string;
  color: string;
}

export type HairStyle = 'short' | 'bob' | 'bun' | 'curly' | 'shaved';
export type OutfitStyle = 'cloak' | 'jacket' | 'overalls' | 'jumper';
export type Accessory = 'none' | 'scarf' | 'hat' | 'glasses' | 'pack';

export interface Appearance {
  skin: string;
  hair: HairStyle;
  hairColor: string;
  outfit: OutfitStyle;
  outfitColor: string;
  accessory: Accessory;
}

export interface Island {
  id: string;
  name: string;
  /** One to three qualities this island feeds. Home feeds none. */
  qualities: QualityId[];
  /** Ora held by this island. Always 0 for Home: Home holds the free Ora. */
  ora: number;
  x: number;
  z: number;
  radius: number;
  seed: number;
  /** Layout slot index, or -1 for Home. */
  slot: number;
  /** The island it was raised from. Stepping stones run between the two. */
  parentId: string | null;
  builds: Build[];
  createdAt: number;
  home?: boolean;
}

export interface Reflection {
  id: string;
  islandId: string;
  prompt: string;
  text: string;
  createdAt: number;
  /** Whether this reflection earned Ora (reflections past the daily cap still count, they just don't add Ora). */
  rewarded: boolean;
  packId?: string;
}

export interface Released {
  build: Build;
  islandName: string;
  releasedAt: number;
  note: string;
}

/** An island the player let go. Its builds go to the driftwood; this keeps its name for the journal. */
export interface ReleasedIsland {
  id: string;
  name: string;
  qualities: QualityId[];
  createdAt: number;
  releasedAt: number;
  note: string;
}

export type OraEventKind = 'start' | 'reflection' | 'milestone' | 'exercise' | 'return';

export interface OraEvent {
  at: number;
  amount: number;
  kind: OraEventKind;
  reason: string;
}

export type StepType = 'reflect' | 'build' | 'milestone' | 'raise' | 'allocate';

export interface ExerciseStep {
  type: StepType;
  prompt: string;
  /** For build steps: an optional suggested form. */
  form?: FormId;
}

export interface ExercisePack {
  id: string;
  title: string;
  author: string;
  intro: string;
  steps: ExerciseStep[];
  /** Ora granted the first time the exercise is completed. */
  reward: number;
}

export interface ExerciseProgress {
  pack: ExercisePack;
  step: number;
  startedAt: number;
  completedAt?: number;
  answers: string[];
}

export interface WorldState {
  version: 1;
  characterName: string;
  customQualityName: string;
  appearance: Appearance;
  oraTotal: number;
  islands: Island[];
  released: Released[];
  releasedIslands: ReleasedIsland[];
  tags: Tag[];
  reflections: Reflection[];
  oraLog: OraEvent[];
  exercises: ExerciseProgress[];
  /** Pack id of the exercise currently being played, if any. */
  activeExercise: string | null;
  /** Packs received (e.g. from a coach) but not yet started. */
  inbox: ExercisePack[];
  lastVisit: number;
  createdAt: number;
}
