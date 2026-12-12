import type { AdvanceResult } from '../core/packs';
import type { Appearance, FormId, WorldState } from '../core/types';

export interface PlacementRequest {
  islandId: string;
  form: FormId;
  label: string;
  story: string;
  milestone: boolean;
  tags: string[];
  /** A gift from the hermit crab: it takes no room on the island. */
  gift?: boolean;
}

/** What the panels need from the running game. */
export interface GameContext {
  state: WorldState;
  now(): number;
  /** Save, redraw the world and refresh the HUD after a change. */
  commit(): void;
  /** The island the player is standing on, or the last one they stood on. */
  currentIslandId(): string;
  /** Close panels and let the player choose where a build goes. */
  startPlacement(req: PlacementRequest): void;
  /** Report an exercise step result so the HUD and toasts can react. */
  exerciseResult(result: AdvanceResult): void;
  /** Say that these temporary islands will sink once the player is back on Home. */
  announceLeaving(names: string[]): void;
  /** Where the player is on the map and which way they face. */
  playerPosition(): { x: number; z: number; facing: number };
  /** Row from the jetty the player is at to another island's jetty. */
  startRide(fromIslandId: string, toIslandId: string): void;
  /** Put the player back beside the well at Home. */
  returnHome(): void;
  /** Change how the character looks and save it. */
  setAppearance(appearance: Appearance): void;
  replaceWorld(state: WorldState): void;
  deleteWorld(): void;
  exitToTitle(): void;
  storageOk: boolean;
}
