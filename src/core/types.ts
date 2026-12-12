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
  /** Milestones are ribboned posts. They never go dormant and take no build space. */
  milestone?: boolean;
  /** Ids of the player's labels on this build (shown as "labels" in the game). */
  tags: string[];
  /** A gift from the hermit crab: it takes no build space and never goes dormant. */
  gift?: boolean;
}

/** A label the player made up, such as "Italy" or "youth", that can go on builds anywhere. */
export interface Tag {
  id: string;
  name: string;
  color: string;
}

export type HairStyle = 'short' | 'bob' | 'bun' | 'curly' | 'shaved';
export type OutfitStyle = 'cloak' | 'jacket' | 'overalls' | 'jumper';
export type Accessory = 'none' | 'scarf' | 'hat' | 'glasses' | 'pack' | 'tricorne' | 'sunglasses' | 'medallion';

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
  /** Set when an exercise added this island rather than the player. */
  coach?: CoachIsland;
  /** How much it matters to the player, 1 to 5. Unset until they say. */
  matters?: number;
}

/** Where an island from an exercise came from, and whether it leaves when the exercise ends. */
export interface CoachIsland {
  packId: string;
  packTitle: string;
  author: string;
  temporary: boolean;
  /** The exercise has ended: the island sinks once the player is back on Home. */
  leaving?: boolean;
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
  /** Set when the build left with a temporary island, rather than being released by the player. */
  withIsland?: boolean;
}

/** An island the player let go. Its builds go to the driftwood; this keeps its name for the journal. */
export interface ReleasedIsland {
  id: string;
  name: string;
  qualities: QualityId[];
  createdAt: number;
  releasedAt: number;
  note: string;
  /** Set for islands an exercise added. */
  fromExercise?: boolean;
  /** Set for temporary exercise islands, which leave on their own when the exercise ends. */
  temporary?: boolean;
}

export type OraEventKind = 'start' | 'reflection' | 'milestone' | 'exercise' | 'return' | 'happenstance';

export interface OraEvent {
  at: number;
  amount: number;
  kind: OraEventKind;
  reason: string;
}

export type StepType = 'reflect' | 'build' | 'milestone' | 'raise' | 'allocate' | 'island' | 'matters';

export interface ExerciseStep {
  type: StepType;
  prompt: string;
  /** For build steps: an optional suggested form. */
  form?: FormId;
  /** For island steps: the island the exercise adds to the player's world. */
  island?: { name: string; qualities: QualityId[]; temporary: boolean };
  /** For build and milestone steps: a label the coach suggests. It is ticked for the player, who can untick it. */
  label?: string;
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
  /** The tapestry at Home: things that have happened, in the order they happened. */
  stitches: Stitch[];
  /** The happenstance hermit crab, if it is waiting on an island. */
  crab: HermitCrab | null;
  /** The day (see dayKey) the hermit crab last had its chance to come. */
  crabDay: string;
  /** Every time the player met the hermit crab, oldest first. */
  crabMeetings: CrabMeeting[];
  /** Builds the hermit crab gave that are still to be placed. */
  giftBuilds: number;
  /** Extras found, beyond the ones everyone starts with. */
  found: Accessory[];
}

/** What the hermit crab brings. */
export type CrabGift = 'question' | 'build' | 'ora' | 'wardrobe';

/**
 * Planned happenstance in the world: a hermit crab that turns up now and then
 * on one of the player's islands and waits there until they find it.
 */
export interface HermitCrab {
  islandId: string;
  /** Where it waits, relative to the island centre. */
  x: number;
  z: number;
  gift: CrabGift;
  /** For a question, the question. For a wardrobe gift, the extra's id. */
  detail?: string;
  arrivedAt: number;
}

export interface CrabMeeting {
  at: number;
  gift: CrabGift;
  islandName: string;
  detail?: string;
}

/** One stitch in the tapestry. */
export interface Stitch {
  id: string;
  at: number;
  /** A name to remember it by, such as the island or build it was about. */
  detail?: string;
}
