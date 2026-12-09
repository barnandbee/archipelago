import type { AdvanceResult } from '../core/packs';
import type { FormId, WorldState } from '../core/types';

export interface PlacementRequest {
  islandId: string;
  form: FormId;
  label: string;
  story: string;
  milestone: boolean;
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
  replaceWorld(state: WorldState): void;
  deleteWorld(): void;
  exitToTitle(): void;
  storageOk: boolean;
}
