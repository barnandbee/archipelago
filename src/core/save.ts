// Worlds are saved in this browser only. Export/import moves them between
// devices. Storage can be missing (private windows, sandboxed frames), so
// every call is guarded and the game keeps running without it.

import { parseAppearance } from './appearance';
import { isFormId } from './forms';
import { HOME_RADIUS } from './layout';
import { validatePack } from './packs';
import { floorStep, ISLAND_UPKEEP, isVisiting, ORA_STEP, releaseIsland, round2 } from './rules';
import { TAG_COLORS } from './tags';
import { onPlateau } from './terrain';
import { CRAB_EXTRAS, crabIslands } from './crab';
import type { Accessory, Build, CoachIsland, CrabGift, CrabMeeting, ExerciseProgress, HermitCrab, Island, QualityId, ReleasedIsland, Stitch, Tag, WorldState } from './types';

const KEY = 'archipelago.world.v1';
const QUALITY_IDS: QualityId[] = ['craft', 'connection', 'curiosity', 'vitality', 'purpose', 'custom'];

export function storageAvailable(): boolean {
  try {
    const k = '__archipelago_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export function loadWorld(): WorldState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return parseWorld(raw);
  } catch {
    return null;
  }
}

export function saveWorld(state: WorldState): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearWorld(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}

export function exportWorld(state: WorldState): string {
  return JSON.stringify({ archipelago: 1, world: state }, null, 1);
}

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function parseBuild(raw: unknown): Build | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!isFormId(r.form)) return null;
  return {
    id: str(r.id) || `b_${Math.random().toString(36).slice(2)}`,
    form: r.form,
    label: str(r.label, 'Untitled'),
    story: str(r.story),
    x: num(r.x, 0),
    z: num(r.z, 0),
    rot: num(r.rot, 0),
    createdAt: num(r.createdAt, Date.now()),
    milestone: r.milestone === true || r.form === 'stone' ? true : undefined,
    gift: r.gift === true && r.form !== 'stone' ? true : undefined,
    tags: arr(r.tags)
      .filter((t): t is string => typeof t === 'string')
      .slice(0, 4),
  };
}

const CRAB_GIFTS: CrabGift[] = ['question', 'build', 'ora', 'wardrobe'];

function parseCrab(raw: unknown): HermitCrab | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const gift = CRAB_GIFTS.find((g) => g === r.gift);
  if (!gift || typeof r.islandId !== 'string') return null;
  return {
    islandId: r.islandId,
    x: num(r.x, 3),
    z: num(r.z, 0),
    gift,
    detail: typeof r.detail === 'string' ? r.detail.slice(0, 300) : undefined,
    arrivedAt: num(r.arrivedAt, Date.now()),
  };
}

function parseMeeting(raw: unknown): CrabMeeting | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const gift = CRAB_GIFTS.find((g) => g === r.gift);
  if (!gift) return null;
  return { at: num(r.at, Date.now()), gift, islandName: str(r.islandName), detail: typeof r.detail === 'string' ? r.detail.slice(0, 300) : undefined };
}

function parseTag(raw: unknown): Tag | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = str(r.name).trim().slice(0, 24);
  if (!name || typeof r.id !== 'string') return null;
  return { id: r.id, name, color: TAG_COLORS.includes(str(r.color)) ? str(r.color) : TAG_COLORS[0] };
}

function parseReleasedIsland(raw: unknown): ReleasedIsland | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string') return null;
  return {
    id: r.id,
    name: str(r.name, 'Island').slice(0, 40),
    qualities: arr(r.qualities).filter((q): q is QualityId => QUALITY_IDS.includes(q as QualityId)).slice(0, 3),
    createdAt: num(r.createdAt, Date.now()),
    releasedAt: num(r.releasedAt, Date.now()),
    note: str(r.note),
    fromExercise: r.fromExercise === true || undefined,
    temporary: r.temporary === true || undefined,
  };
}

function parseCoach(raw: unknown): CoachIsland | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.packId !== 'string') return undefined;
  const coach: CoachIsland = { packId: r.packId, packTitle: str(r.packTitle).slice(0, 80), author: str(r.author).slice(0, 60), temporary: r.temporary === true };
  if (coach.temporary && r.leaving === true) coach.leaving = true;
  return coach;
}

function parseStitch(raw: unknown): Stitch | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string') return null;
  return { id: r.id.slice(0, 40), at: num(r.at, Date.now()), detail: typeof r.detail === 'string' ? r.detail.slice(0, 60) : undefined };
}

function parseIsland(raw: unknown): Island | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const home = r.home === true;
  return {
    id: str(r.id) || `i_${Math.random().toString(36).slice(2)}`,
    name: str(r.name, home ? 'Home' : 'Island').slice(0, 40),
    qualities: arr(r.qualities).filter((q): q is QualityId => QUALITY_IDS.includes(q as QualityId)).slice(0, 3),
    ora: home ? 0 : Math.max(0, num(r.ora, 0)),
    x: num(r.x, 0),
    z: num(r.z, 0),
    radius: num(r.radius, HOME_RADIUS),
    seed: num(r.seed, 1),
    slot: num(r.slot, -1),
    parentId: typeof r.parentId === 'string' ? r.parentId : null,
    builds: arr(r.builds).map(parseBuild).filter((b): b is Build => b !== null),
    createdAt: num(r.createdAt, Date.now()),
    home: home || undefined,
    coach: home ? undefined : parseCoach(r.coach),
    matters: !home && typeof r.matters === 'number' && r.matters >= 1 && r.matters <= 5 ? Math.round(r.matters) : undefined,
  };
}

/** Read a saved or exported world, filling gaps so older or hand-edited saves still load. */
export function parseWorld(text: string): WorldState {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not a saved world.');
  }
  const wrapper = data as Record<string, unknown>;
  const w = (wrapper && typeof wrapper === 'object' && 'world' in wrapper ? wrapper.world : data) as Record<string, unknown>;
  if (!w || typeof w !== 'object' || w.version !== 1) throw new Error('That file is not a saved world.');

  const islands = arr(w.islands).map(parseIsland).filter((i): i is Island => i !== null);
  if (!islands.some((i) => i.home)) throw new Error('That world has no Home island.');

  const exercises: ExerciseProgress[] = [];
  for (const e of arr(w.exercises)) {
    try {
      const eo = e as Record<string, unknown>;
      const pack = validatePack(eo.pack);
      exercises.push({
        pack,
        step: Math.max(0, Math.min(pack.steps.length, num(eo.step, 0))),
        startedAt: num(eo.startedAt, Date.now()),
        completedAt: typeof eo.completedAt === 'number' ? eo.completedAt : undefined,
        answers: arr(eo.answers).map((a) => str(a)),
      });
    } catch {
      /* skip a damaged exercise rather than lose the world */
    }
  }
  const inbox = arr(w.inbox).flatMap((p) => {
    try {
      return [validatePack(p)];
    } catch {
      return [];
    }
  });

  const tags = arr(w.tags)
    .map(parseTag)
    .filter((t): t is Tag => t !== null)
    .filter((t, i, all) => all.findIndex((x) => x.id === t.id) === i);

  const state: WorldState = {
    version: 1,
    characterName: str(w.characterName, 'Wanderer'),
    customQualityName: str(w.customQualityName, 'Play'),
    appearance: parseAppearance(w.appearance),
    oraTotal: num(w.oraTotal, 10),
    islands,
    releasedIslands: arr(w.releasedIslands)
      .map(parseReleasedIsland)
      .filter((i): i is ReleasedIsland => i !== null),
    tags,
    released: arr(w.released).flatMap((raw) => {
      const r = raw as Record<string, unknown>;
      const build = parseBuild(r?.build);
      return build
        ? [{ build, islandName: str(r.islandName), releasedAt: num(r.releasedAt, Date.now()), note: str(r.note), withIsland: r.withIsland === true || undefined }]
        : [];
    }),
    reflections: arr(w.reflections).flatMap((raw) => {
      const r = raw as Record<string, unknown>;
      if (!r || typeof r.text !== 'string') return [];
      return [
        {
          id: str(r.id) || `r_${Math.random().toString(36).slice(2)}`,
          islandId: str(r.islandId, 'home'),
          prompt: str(r.prompt),
          text: r.text,
          createdAt: num(r.createdAt, Date.now()),
          rewarded: r.rewarded === true,
          packId: typeof r.packId === 'string' ? r.packId : undefined,
        },
      ];
    }),
    oraLog: arr(w.oraLog).flatMap((raw) => {
      const r = raw as Record<string, unknown>;
      const kinds = ['start', 'reflection', 'milestone', 'exercise', 'return', 'happenstance'] as const;
      const kind = kinds.find((k) => k === r?.kind);
      if (!kind) return [];
      return [{ at: num(r.at, Date.now()), amount: num(r.amount, 0), kind, reason: str(r.reason) }];
    }),
    exercises,
    activeExercise: typeof w.activeExercise === 'string' && exercises.some((e) => e.pack.id === w.activeExercise) ? w.activeExercise : null,
    inbox,
    lastVisit: num(w.lastVisit, Date.now()),
    createdAt: num(w.createdAt, Date.now()),
    stitches: arr(w.stitches)
      .map(parseStitch)
      .filter((x): x is Stitch => x !== null)
      .filter((x, i, all) => all.findIndex((y) => y.id === x.id) === i),
    crab: parseCrab(w.crab),
    crabDay: str(w.crabDay),
    crabMeetings: arr(w.crabMeetings)
      .map(parseMeeting)
      .filter((m): m is CrabMeeting => m !== null),
    giftBuilds: Math.max(0, Math.min(20, Math.floor(num(w.giftBuilds, 0)))),
    found: arr(w.found).filter((a, i, all): a is Accessory => CRAB_EXTRAS.includes(a as Accessory) && all.indexOf(a) === i),
  };

  repairWorld(state);
  return state;
}

/**
 * Bring a loaded world in line with the current rules. Older saves split Ora
 * in tenths and had no upkeep, and island shapes have since gained variety.
 */
export function repairWorld(state: WorldState): void {
  const tagIds = new Set(state.tags.map((t) => t.id));
  const cleanTags = (b: Build) => (b.tags = b.tags.filter((t, i, all) => tagIds.has(t) && all.indexOf(t) === i));
  for (const island of state.islands) island.builds.forEach(cleanTags);
  for (const r of state.released) cleanTags(r.build);

  // A temporary island leaves once its exercise has ended and the player is
  // back on Home. A loaded world starts on Home, so any still waiting go now.
  for (const island of state.islands.filter(isVisiting)) {
    const p = state.exercises.find((e) => e.pack.id === island.coach!.packId);
    const running = p && p.step < p.pack.steps.length;
    if (!running) releaseIsland(state, island.id, `A temporary island from “${island.coach!.packTitle}”.`, Date.now());
  }

  // The hermit crab waits only on an island that is still there.
  if (state.crab && !crabIslands(state).some((i) => i.id === state.crab!.islandId)) state.crab = null;

  // Island Ora comes in half steps; any remainder goes back to Home.
  // Temporary islands from exercises hold none.
  for (const island of state.islands) island.ora = island.home || isVisiting(island) ? 0 : round2(floorStep(island.ora));

  // If upkeep plus what the islands hold is more than exists, take Ora back
  // from the fullest islands, half a step at a time.
  const islands = state.islands.filter((i) => !i.home && !isVisiting(i));
  const need = () => islands.length * ISLAND_UPKEEP + islands.reduce((s, i) => s + i.ora, 0) - state.oraTotal;
  while (need() > 1e-6) {
    const fullest = islands.reduce<Island | null>((best, i) => (i.ora > (best?.ora ?? 0) ? i : best), null);
    if (!fullest) break;
    fullest.ora = round2(fullest.ora - ORA_STEP);
  }

  // Keep builds on solid, flat ground if an island's outline has changed.
  for (const island of state.islands) {
    for (const b of island.builds) {
      let guard = 0;
      while (!onPlateau(island, b.x, b.z, 0.9) && guard++ < 40) {
        b.x = round2(b.x * 0.95);
        b.z = round2(b.z * 0.95);
      }
    }
  }
}
