// Helpers for building demo worlds through the game's own rules, as if a
// player had placed each build by walking to it.

import { equilibrium } from '../src/core/matters';
import { addReflection, applyReturnTide, buildCapacity, freeOra, isBuildAwake, placeBuild, upkeepOra } from '../src/core/rules';
import { exportWorld, parseWorld, repairWorld } from '../src/core/save';
import { formDef } from '../src/core/forms';
import { jettyOf, onPlateau } from '../src/core/terrain';
import { promptsFor } from '../src/core/prompts';
import { updateStitches } from '../src/core/tapestry';
import type { FormId, Island, WorldState } from '../src/core/types';

export const MIN = 60_000;

/** A UK local time in November or December (GMT). */
export const at = (iso: string) => new Date(iso + 'Z').getTime();

export function sampleWorld(state: WorldState) {
  /** The same checks the game makes when a build is placed, at a spot facing the beacon. */
  function spotFor(island: Island, form: FormId, angle: number): { x: number; z: number; rot: number } {
    const radius = formDef(form).radius;
    const j = jettyOf(island);
    for (let tries = 0; tries < 400; tries++) {
      const a = angle + (tries % 2 ? 1 : -1) * Math.floor(tries / 2) * 0.09;
      for (const r of [4.2, 3.8, 4.8, 3.4, 5.4, 6.0]) {
        const lx = Math.cos(a) * r;
        const lz = Math.sin(a) * r;
        const clearOfBeacon = Math.hypot(lx, lz) > 2.4 + radius * 0.6;
        const clearOfBuilds = island.builds.every((b) => Math.hypot(b.x - lx, b.z - lz) > formDef(b.form).radius + radius + 0.6);
        const along = lx * Math.cos(j.angle) + lz * Math.sin(j.angle);
        const across = -lx * Math.sin(j.angle) + lz * Math.cos(j.angle);
        const clearOfJetty = along < j.start - radius - 0.8 || Math.abs(across) > j.width / 2 + radius + 0.5;
        if (onPlateau(island, lx, lz, 0.82) && clearOfBeacon && clearOfBuilds && clearOfJetty) {
          return { x: lx, z: lz, rot: Math.atan2(lx, lz) + Math.PI };
        }
      }
    }
    throw new Error(`No room on ${island.name} for a ${form}`);
  }

  return {
    state,

    build(island: Island, form: FormId, label: string, story: string, angle: number, now: number, tags: string[] = []) {
      const spot = spotFor(island, form, angle);
      return placeBuild(state, island.id, { form, label, story, ...spot, tags }, now).build;
    },

    milestone(island: Island, label: string, story: string, angle: number, now: number, tags: string[] = []) {
      const spot = spotFor(island, 'stone', angle);
      return placeBuild(state, island.id, { form: 'stone', label, story, ...spot, milestone: true, tags }, now).build;
    },

    /** Answer one of the beacon's own questions, picked by how it starts. */
    reflect(island: Island, start: string, text: string, now: number) {
      const prompt = promptsFor(island).find((p) => p.startsWith(start));
      if (!prompt) throw new Error(`No question starting "${start}" on ${island.name}`);
      addReflection(state, { islandId: island.id, prompt, text }, now);
    },

    /** Opening the game again: the tide for the days away. */
    open(now: number) {
      applyReturnTide(state, now);
    },

    /** Closing the game: stitches in what happened, as the game does after every change. */
    close(now: number) {
      state.lastVisit = now;
      updateStitches(state, now);
    },

    /** Loads the world back as the game would and prints what a coach will see. */
    summary() {
      const back = parseWorld(exportWorld(state));
      repairWorld(back);
      console.log(`${back.characterName}: ${back.oraTotal} Ora, upkeep ${upkeepOra(back)}, free ${freeOra(back)}`);
      for (const i of back.islands.filter((x) => !x.home)) {
        const regular = i.builds.filter((b) => !b.milestone);
        const asleep = regular.filter((b) => !isBuildAwake(i, b)).length;
        const milestones = i.builds.length - regular.length;
        console.log(`  ${i.name}: ${i.ora} Ora, holds ${buildCapacity(i)}, ${regular.length} builds (${asleep} asleep), ${milestones} milestones, matters ${i.matters}`);
      }
      const eq = equilibrium(back);
      console.log(`  reflections ${back.reflections.length}; stitches ${back.stitches.map((s) => s.id).join(', ')}`);
      console.log(`  equilibrium ${eq.status}; less: ${eq.less.join(', ') || '-'}; more: ${eq.more.join(', ') || '-'}`);
    },

    /** The compact form, to load from a file or paste. */
    text() {
      return JSON.stringify({ archipelago: 1, world: state }) + '\n';
    },
  };
}
