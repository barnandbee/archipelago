import * as THREE from 'three';
import './ui/fonts.css';
import './ui/styles.css';
import { createDemoWorld } from './core/demo';
import { formDef } from './core/forms';
import { advanceExercise, decodePack, leavingIslands, receivePack, sinkLeavingIslands, type AdvanceResult } from './core/packs';
import { planRoute } from './core/route';
import { applyReturnTide, createWorld, getIsland, homeIsland, placeBuild } from './core/rules';
import { clearWorld, loadWorld, saveWorld, storageAvailable } from './core/save';
import { awardStitch, updateStitches, type StitchDef } from './core/tapestry';
import { buildSpotOk, findBuildSpot } from './core/spots';
import { islandHeight, jettyOf, jettyTip, mooringOf } from './core/terrain';
import type { ExercisePack, WorldState } from './core/types';
import type { GameContext, PlacementRequest } from './ui/context';
import { $, announce, closeModal, esc, isModalLocked, isModalOpen, onModalChange, openModal, toast } from './ui/dom';
import { accessPrefs, applyPrefs, onPrefsChange, openAccessibility } from './ui/access';
import { openGoTo, type GoToPlace } from './ui/goto';
import { Hud } from './ui/hud';
import {
  doCurrentStep,
  openBuildCard,
  openExercises,
  openHelp,
  openIslandMenu,
  openJournal,
  openLoad,
  openMenu,
  openOraPanel,
  openRowboat,
  setAside,
} from './ui/panels';
import { openMatters } from './ui/matters';
import { beaconColor, openMap } from './ui/map';
import { isFacilitator, openFacilitator } from './ui/facilitator';
import { openOnboarding } from './ui/screens';
import { openTapestry } from './ui/tapestry';
import { openWardrobe } from './ui/wardrobe';
import { openCrab } from './ui/crab';
import { checkCrab, summonCrab } from './core/crab';
import { makeBuildMesh } from './world/builds';
import { FollowCamera } from './world/followCamera';
import { Input } from './world/input';
import { Player } from './world/player';
import { BoatRide, headingToYaw, makeRowboat } from './world/rowboat';
import { animateClouds, createStage, SUN_DIR } from './world/scene';
import { createWater } from './world/water';
import { WorldView, type Interactable } from './world/worldView';

// ------------------------------------------------------------------ setup

applyPrefs();
const stage = createStage($('#scene'));
const water = createWater();
stage.scene.add(water.mesh);
let worldView = new WorldView();
stage.scene.add(worldView.group);
const player = new Player();
stage.scene.add(player.mesh);
const follow = new FollowCamera(stage.camera);
const input = new Input(stage.renderer.domElement, $('#touch'));
const canvas = stage.renderer.domElement;
canvas.setAttribute('role', 'img');
canvas.setAttribute('aria-label', 'The archipelago');
function syncPrefs(): void {
  const p = accessPrefs();
  input.tabMoves = p.tabMoves;
  input.easy = p.easyControls;
}
syncPrefs();
onPrefsChange(() => {
  syncPrefs();
  // The placing prompt changes with the Go to list setting.
  hud.setPrompt('');
});
const storageOk = storageAvailable();

let mode: 'title' | 'play' = 'title';
let state: WorldState = createDemoWorld();
let pendingPack: ExercisePack | null = readPackFromUrl();
let placement: { req: PlacementRequest; ghost: THREE.Group; valid: boolean; x: number; z: number; rot: number } | null = null;
let ride: BoatRide | null = null;
let standingOnHome = true;
/** A coach asked to see the hermit crab: bring it once the world has loaded. */
let pendingCrab = false;
let saveTimer = 0;
const rideBoat = makeRowboat();
rideBoat.group.visible = false;
stage.scene.add(rideBoat.group);
const UP = new THREE.Vector3(0, 1, 0);

const ghostOk = new THREE.MeshStandardMaterial({ color: '#8ff0b0', emissive: '#3fbf6f', emissiveIntensity: 0.35, transparent: true, opacity: 0.72, flatShading: true });
const ghostBad = new THREE.MeshStandardMaterial({ color: '#ff9c8a', emissive: '#d9493a', emissiveIntensity: 0.35, transparent: true, opacity: 0.72, flatShading: true });
const footprintMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false });

const hud = new Hud({
  ora: () => mode === 'play' && !isModalOpen() && openOraPanel(ctx),
  matters: () => mode === 'play' && !isModalOpen() && openMatters(ctx),
  map: () => mode === 'play' && !isModalOpen() && openMap(ctx),
  journal: () => mode === 'play' && !isModalOpen() && openJournal(ctx),
  menu: () => mode === 'play' && !isModalOpen() && openMenu(ctx),
  goto: () => mode === 'play' && !isModalOpen() && openGoToList(),
  autoplace: () => autoPlace(),
  doStep: () => doCurrentStep(ctx),
  setAside: () => setAside(ctx),
});

function readPackFromUrl(): ExercisePack | null {
  const m = (location.hash + location.search).match(/pack=([A-Za-z0-9._\-]+)/);
  if (!m) return null;
  try {
    return decodePack(m[1]);
  } catch {
    return null;
  }
}

function saveNow(): void {
  if (mode !== 'play') return;
  state.lastVisit = Math.max(state.lastVisit, Date.now());
  saveWorld(state);
}

function saveSoon(): void {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveNow, 300);
}

window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && saveNow());

// ------------------------------------------------------------------ the context panels use

const ctx: GameContext = {
  get state() {
    return state;
  },
  now: () => Date.now(),
  commit() {
    announceStitches(updateStitches(state, Date.now()));
    worldView.sync(state);
    hud.update(state);
    saveSoon();
    // If the island underfoot has gone (let go, or an exercise ended), go home.
    if (mode === 'play' && !ride && player.islandId && !state.islands.some((i) => i.id === player.islandId)) ctx.returnHome();
  },
  currentIslandId: () => player.islandId ?? 'home',
  startPlacement,
  playerPosition: () => ({ x: player.position.x, z: player.position.z, facing: player.facing }),
  returnHome() {
    endRide(false);
    player.facing = Math.PI;
    player.teleport(0, 4.6, worldView);
    player.islandId = 'home';
    follow.yaw = 0;
  },
  startRide,
  setAppearance(appearance) {
    const changed = JSON.stringify(appearance) !== JSON.stringify(state.appearance);
    state.appearance = { ...appearance };
    player.setAppearance(state.appearance);
    if (changed) announceStitch(awardStitch(state, 'new-look', Date.now()));
    worldView.sync(state);
    saveSoon();
  },
  exerciseResult(r: AdvanceResult) {
    if (r.completed) toast(`Exercise finished: “${r.title}”${r.reward ? ` · +${r.reward} Ora` : ''}`, 'ora');
    else if (r.advanced) toast('Step done. The next one is in the corner.');
    if (r.islandsLeaving?.length) ctx.announceLeaving(r.islandsLeaving);
  },
  announceLeaving(names) {
    // On Home already: the island sinks in front of them, and that says so.
    if (!names.length || (standingOnHome && !ride)) return;
    setTimeout(() => toast(`${names.join(' and ')} will sink back into the sea once you are back on Home.`), 900);
  },
  replaceWorld(next: WorldState) {
    saveWorld(next);
    startPlay(next, false);
    toast('World loaded');
  },
  deleteWorld() {
    clearWorld();
    showTitle();
    toast('World deleted from this browser');
  },
  exitToTitle() {
    saveNow();
    showTitle();
  },
  storageOk,
};

function announceStitch(def: StitchDef | null): void {
  if (def) toast(`Stitched into your tapestry: ${def.title}`, 'info');
}

function announceStitches(defs: StitchDef[]): void {
  defs.slice(0, 2).forEach((d, i) => setTimeout(() => announceStitch(d), 400 + i * 1600));
}

// ------------------------------------------------------------------ world loading

function setWorld(next: WorldState): void {
  endRide(false);
  stage.scene.remove(worldView.group);
  worldView = new WorldView();
  stage.scene.add(worldView.group);
  worldView.sync(next, true);
}

function updateFacilitatorButton(): void {
  const b = document.querySelector<HTMLElement>('#title [data-t="facilitator"]');
  if (b) b.textContent = isFacilitator() ? 'Facilitator area' : 'Facilitator sign in';
}

function showTitle(): void {
  mode = 'title';
  cancelPlacement(false);
  closeModal();
  hud.show(false);
  player.mesh.visible = false;
  input.enabled = false;
  const saved = loadWorld();
  state = saved ?? createDemoWorld();
  setWorld(state);

  const title = $('#title');
  title.hidden = false;
  const cont = $('[data-t="continue"]', title);
  const fresh = $('[data-t="new"]', title);
  cont.hidden = !saved;
  if (saved) $('span', cont).textContent = saved.characterName;
  fresh.classList.toggle('primary', !saved);
  updateFacilitatorButton();
  $('.storage-note', title).textContent = storageOk
    ? 'Your world stays in this browser. Nothing is uploaded.'
    : 'This browser is blocking storage, so the game cannot save on its own. Use Menu → Save a copy before you leave.';
}

function startPlay(next: WorldState, isNew: boolean): void {
  state = next;
  mode = 'play';
  $('#title').hidden = true;
  closeModal();
  setWorld(state);
  player.setAppearance(state.appearance);
  player.seated = false;
  player.mesh.visible = true;
  player.facing = Math.PI;
  player.teleport(0, 4.6, worldView);
  player.islandId = 'home';
  follow.yaw = 0;
  follow.pitch = 0.42;
  hud.show(true);
  input.enabled = !isModalOpen();

  const now = Date.now();
  if (!isNew) {
    const tide = applyReturnTide(state, now);
    if (tide) toast(`The tide brought ${tide} Ora while you were away`, 'ora');
  }
  if (pendingPack) {
    const result = receivePack(state, pendingPack);
    if (result === 'added') toast('A message in a bottle has washed up on Home', 'info');
    pendingPack = null;
    if (location.hash.includes('pack=')) history.replaceState(null, '', location.pathname + location.search.replace(/[?&]pack=[^&]*/, ''));
  }
  if (isNew) setTimeout(() => toast(input.isTouch ? 'Walk to the well and tap Use to begin' : 'Walk to the well and press E to begin'), 600);
  // Stitch in anything an older world already did, quietly.
  updateStitches(state, now);
  worldView.sync(state);
  hud.update(state);
  saveNow();

  if (pendingCrab) {
    pendingCrab = false;
    if (summonCrab(state, now, Math.random, crabClear)) {
      ctx.commit();
      setTimeout(() => toast(`The hermit crab is on ${crabIslandName()}. Go and find it.`, 'info'), 900);
    } else setTimeout(() => toast('The hermit crab needs an island of your own to visit. Raise one, then send it again.', 'warn'), 900);
  } else if (state.crab) {
    setTimeout(() => toast(`The hermit crab is still waiting on ${crabIslandName()}.`, 'info'), 2500);
  }
  // Not straight away: let the player arrive first.
  setTimeout(crabTick, 15_000);
}

// ------------------------------------------------------------------ the hermit crab

/** Somewhere clear of trees, builds and the beacon, for the crab to wait. */
function crabClear(x: number, z: number): boolean {
  return worldView.colliders().every((c) => Math.hypot(c.x - x, c.z - z) > c.r + 0.9);
}

function crabIslandName(): string | null {
  const crab = state.crab;
  return crab ? (state.islands.find((i) => i.id === crab.islandId)?.name ?? null) : null;
}

/** Give the hermit crab its chance to come. It comes at most once a day. */
function crabTick(): void {
  if (mode !== 'play') return;
  const day = state.crabDay;
  if (checkCrab(state, Date.now(), Math.random, crabClear)) {
    ctx.commit();
    toast(`A hermit crab has wandered onto ${crabIslandName()}. It will wait there until you find it.`, 'info');
  } else if (state.crabDay !== day) saveSoon();
}
setInterval(crabTick, 30_000);

function beginNewWorld(): void {
  openOnboarding(
    (name, custom, appearance) => startPlay(createWorld(name, custom, Date.now(), appearance), true),
    () => {
      /* back to the title */
    },
  );
}

// ------------------------------------------------------------------ title screen buttons

$('#title').addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-t]')?.dataset.t;
  const saved = loadWorld();
  if (t === 'continue' && saved) startPlay(saved, false);
  else if (t === 'new') {
    if (!saved) return beginNewWorld();
    const body = openModal({
      title: 'Start a new world?',
      html: `<p>There is already a world here for <b>${esc(saved.characterName)}</b>. A new one replaces it in this browser. Save a copy from the menu first if you want to keep it.</p>
        <div class="row end"><button class="btn" data-no>Keep ${esc(saved.characterName)}</button><button class="btn danger" data-yes>Start over</button></div>`,
    });
    $('[data-no]', body).addEventListener('click', () => closeModal());
    $('[data-yes]', body).addEventListener('click', () => {
      closeModal();
      beginNewWorld();
    });
  } else if (t === 'code') {
    const body = openModal({
      title: 'Open an exercise code',
      html: `<p class="lede">Paste the code your coach or teacher sent. It starts with ARCH1. If they sent a link, opening the link does the same.</p>
        <label class="field"><span class="sr">Code</span><textarea class="code" rows="4" data-code autofocus></textarea></label>
        <div class="row end"><button class="btn primary" data-open>Open</button></div>`,
    });
    $('[data-open]', body).addEventListener('click', () => {
      try {
        pendingPack = decodePack(($('[data-code]', body) as HTMLTextAreaElement).value);
        closeModal();
        if (saved) startPlay(saved, false);
        else {
          toast('First, a world to play it in');
          beginNewWorld();
        }
      } catch (err) {
        toast((err as Error).message, 'warn');
      }
    });
  } else if (t === 'facilitator') {
    openFacilitator(
      location.href.split('#')[0].split('?')[0],
      (pack) => {
        pendingPack = pack;
        if (saved) startPlay(saved, false);
        else beginNewWorld();
      },
      updateFacilitatorButton,
      () => {
        if (!saved) return toast('Begin a world and raise an island first, then send the hermit crab.', 'warn');
        pendingCrab = true;
        startPlay(saved, false);
      },
    );
  } else if (t === 'load') {
    openLoad((loaded) => {
      saveWorld(loaded);
      startPlay(loaded, false);
    });
  } else if (t === 'help') {
    openHelp();
  } else if (t === 'access') {
    openAccessibility();
  }
});

// ------------------------------------------------------------------ placing builds

function startPlacement(req: PlacementRequest): void {
  cancelPlacement(false);
  closeModal();
  const ghost = makeBuildMesh(req.form).group;
  ghost.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.material = ghostOk;
      o.castShadow = false;
    }
    if (o instanceof THREE.Light) o.visible = false;
  });
  const r = formDef(req.form).radius;
  const footprint = new THREE.Mesh(new THREE.RingGeometry(r + 0.05, r + 0.22, 28).rotateX(-Math.PI / 2), footprintMat);
  footprint.position.y = 0.06;
  footprint.userData.footprint = true;
  ghost.add(footprint);
  stage.scene.add(ghost);
  placement = { req, ghost, valid: false, x: 0, z: 0, rot: 0 };
  const easy = accessPrefs().easyControls;
  toast(
    input.isTouch
      ? `Walk to where it should go, then tap Use${easy ? ', or tap Find a spot for me' : ''}.`
      : `Walk to where it should go, then press E${easy ? ', or press F to find a spot for you' : ''}. Esc cancels.`,
  );
}

function cancelPlacement(announce = true): void {
  if (!placement) return;
  stage.scene.remove(placement.ghost);
  placement = null;
  if (announce) toast('Cancelled');
}

function updatePlacement(): void {
  if (!placement) return;
  const island = getIsland(state, placement.req.islandId);
  const fx = Math.sin(player.facing);
  const fz = Math.cos(player.facing);
  const radius = formDef(placement.req.form).radius;
  const dist = 1.6 + radius;
  const wx = player.position.x + fx * dist;
  const wz = player.position.z + fz * dist;
  const lx = wx - island.x;
  const lz = wz - island.z;
  const valid = buildSpotOk(island, lx, lz, radius);
  placement.valid = valid;
  placement.x = lx;
  placement.z = lz;
  placement.rot = player.facing + Math.PI;
  placement.ghost.position.set(wx, (islandHeight(island, wx, wz) ?? player.position.y) - 0.02, wz);
  placement.ghost.rotation.y = placement.rot;
  const m = valid ? ghostOk : ghostBad;
  placement.ghost.traverse((o) => {
    if (o instanceof THREE.Mesh && !o.userData.footprint && o.material !== m) o.material = m;
  });
  footprintMat.color.set(valid ? '#ffffff' : '#ffb3a6');
}

function tryPlace(): void {
  if (!placement) return;
  const { req } = placement;
  const island = getIsland(state, req.islandId);
  if (!placement.valid) {
    toast(`Find a clear, flat spot on ${island.home ? 'Home' : island.name}, away from the beacon and the jetty.`, 'warn');
    return;
  }
  try {
    const now = Date.now();
    const { reward } = placeBuild(
      state,
      req.islandId,
      { form: req.form, label: req.label, story: req.story, x: placement.x, z: placement.z, rot: placement.rot, milestone: req.milestone, gift: req.gift, tags: req.tags },
      now,
    );
    cancelPlacement(false);
    toast(reward ? `+${reward} Ora · “${req.label}” stands on ${island.name}` : `“${req.label}” now stands on ${island.name}`, reward ? 'ora' : 'info');
    ctx.exerciseResult(advanceExercise(state, req.milestone ? 'milestone' : 'build', req.label, now));
    ctx.commit();
  } catch (err) {
    toast((err as Error).message, 'warn');
    cancelPlacement(false);
  }
}

// ------------------------------------------------------------------ the rowboat

function startRide(fromId: string, toId: string): void {
  if (ride || fromId === toId || mode !== 'play') return;
  const points = planRoute(state.islands, fromId, toId);
  if (points.length < 2) return;
  cancelPlacement(false);
  closeModal();
  const from = getIsland(state, fromId);
  ride = new BoatRide(points, fromId, toId, mooringOf(from).heading);
  worldView.setBoatVisible(fromId, false);
  worldView.setBoatVisible(toId, false);
  rideBoat.group.visible = true;
}

function updateRide(dt: number): void {
  if (!ride) return;
  const s = ride.step(dt);
  const yaw = headingToYaw(s.heading);
  rideBoat.group.position.set(s.x, -0.12 + Math.sin(decor * 1.6) * 0.04, s.z);
  rideBoat.group.rotation.set(0, yaw, Math.sin(decor * 1.1) * 0.04);
  rideBoat.animate(time, s.rowing);
  // The rower sits behind the oars, facing the stern.
  const seat = new THREE.Vector3(0, 0.13, -0.35).applyAxisAngle(UP, yaw).add(rideBoat.group.position);
  player.sit(seat.x, seat.y, seat.z, yaw + Math.PI);
  player.row(dt, s.rowing);
  if (ride.done) endRide(true);
}

/** Finish a trip: step out onto the destination jetty, or (arrive = false) just tidy up. */
function endRide(arrive: boolean): void {
  if (!ride) return;
  const { fromId, toId } = ride;
  ride = null;
  rideBoat.group.visible = false;
  worldView.setBoatVisible(fromId, true);
  worldView.setBoatVisible(toId, true);
  player.seated = false;
  if (!arrive) return;
  const to = state.islands.find((i) => i.id === toId) ?? homeIsland(state);
  const tip = jettyTip(to);
  const j = jettyOf(to);
  const facing = Math.atan2(-Math.cos(j.angle), -Math.sin(j.angle));
  player.stand(tip.x, tip.z, facing, worldView);
  player.islandId = to.id;
  follow.yaw = facing + Math.PI;
  const rowed = awardStitch(state, 'first-row', Date.now());
  if (rowed) {
    announceStitch(rowed);
    ctx.commit();
  }
}

// ------------------------------------------------------------------ interaction

function nearestInteractable(): Interactable | null {
  let best: Interactable | null = null;
  let bestScore = Infinity;
  for (const it of worldView.interactables()) {
    const d = Math.hypot(player.position.x - it.x, player.position.z - it.z);
    if (d > it.range) continue;
    const score = d / it.range;
    if (score < bestScore) {
      best = it;
      bestScore = score;
    }
  }
  return best;
}

input.on('interact', () => {
  if (mode !== 'play' || isModalOpen() || ride) return;
  if (placement) return tryPlace();
  const it = nearestInteractable();
  if (it) useThing(it);
});

/** Open whatever this is: the same as walking up to it and pressing E. */
function useThing(it: Interactable): void {
  if (it.kind === 'beacon') openIslandMenu(ctx, it.islandId);
  else if (it.kind === 'build') openBuildCard(ctx, it.islandId, it.buildId);
  else if (it.kind === 'jetty') {
    if (getIsland(state, it.islandId).home) openRowboat(ctx, it.islandId);
    else startRide(it.islandId, homeIsland(state).id);
  } else if (it.kind === 'wardrobe') openWardrobe(state.appearance, (a) => ctx.setAppearance(a), state.found);
  else if (it.kind === 'crab') openCrab(ctx);
  else if (it.kind === 'flag') openOraPanel(ctx);
  else if (it.kind === 'tapestry') openTapestry(state);
  else openExercises(ctx);
}

// ------------------------------------------------------------------ the Go to list (a setting)

/** The island a thing stands on. Things at Home carry no island of their own. */
function thingIsland(it: Interactable): string | null {
  if ('islandId' in it) return it.islandId;
  if (it.kind === 'crab') return state.crab?.islandId ?? null;
  return homeIsland(state).id;
}

function thingKey(it: Interactable): string {
  return it.kind === 'build' ? `build:${it.buildId}` : 'islandId' in it ? `${it.kind}:${it.islandId}` : it.kind;
}

const THING_NAMES: Partial<Record<Interactable['kind'], string>> = {
  bottle: 'The message in a bottle',
  wardrobe: 'The wardrobe',
  flag: 'The flag',
  tapestry: 'The tapestry table',
  crab: 'The hermit crab',
};

function openGoToList(): void {
  const things = worldView.interactables().filter((it) => it.kind !== 'jetty');
  const hereId = player.islandId ?? homeIsland(state).id;
  const places: GoToPlace[] = state.islands.map((island) => ({
    islandId: island.id,
    name: island.home ? 'Home' : island.name,
    color: beaconColor(island),
    here: island.id === hereId,
    things: things
      .filter((it) => thingIsland(it) === island.id)
      .map((it) => {
        if (it.kind === 'beacon') return { key: thingKey(it), name: island.home ? 'The well' : 'The beacon', note: island.home ? 'Your Ora, and new islands' : 'Ora, builds and reflections' };
        if (it.kind === 'build') {
          const b = island.builds.find((x) => x.id === it.buildId);
          return { key: thingKey(it), name: `“${b?.label ?? ''}”`, note: b ? (b.milestone ? 'Milestone' : formDef(b.form).name) : undefined };
        }
        return { key: thingKey(it), name: THING_NAMES[it.kind] ?? it.label };
      }),
  }));
  openGoTo(
    places,
    (islandId) => {
      closeModal();
      const beacon = worldView.interactables().find((it) => it.kind === 'beacon' && it.islandId === islandId);
      if (beacon && standBy(beacon)) toast(`On ${islandId === homeIsland(state).id ? 'Home' : getIsland(state, islandId).name}, by the ${islandId === homeIsland(state).id ? 'well' : 'beacon'}`);
    },
    (key) => {
      closeModal();
      const it = worldView.interactables().find((x) => thingKey(x) === key);
      if (!it) return;
      if (placement) cancelPlacement(false);
      if (standBy(it)) useThing(it);
    },
  );
}

/** Stand the player beside a thing, facing it, on firm ground and clear of anything solid. */
function standBy(it: Interactable): boolean {
  const islandId = thingIsland(it);
  if (!islandId || mode !== 'play') return false;
  const island = getIsland(state, islandId);
  const toCentre = Math.hypot(island.x - it.x, island.z - it.z);
  const startA = toCentre < 0.5 ? jettyOf(island).angle : Math.atan2(island.z - it.z, island.x - it.x);
  for (const reach of [0.7, 0.9]) {
    const dist = Math.max(1.2, it.range * reach);
    for (let k = 0; k < 16; k++) {
      const step = Math.ceil(k / 2) * (k % 2 ? 1 : -1);
      const a = startA + (step * Math.PI) / 8;
      const x = it.x + Math.cos(a) * dist;
      const z = it.z + Math.sin(a) * dist;
      const g = worldView.groundAt(x, z);
      if (!g || (g.kind !== 'island' && g.kind !== 'jetty')) continue;
      if (!worldView.colliders().every((c) => Math.hypot(c.x - x, c.z - z) > c.r + 0.35)) continue;
      endRide(false);
      player.seated = false;
      player.facing = Math.atan2(it.x - x, it.z - z);
      player.teleport(x, z, worldView);
      player.islandId = island.id;
      follow.yaw = player.facing + Math.PI;
      return true;
    }
  }
  toast('Couldn’t find a clear place to stand there.', 'warn');
  return false;
}

/** With the Go to list on: put the build being placed in the first clear spot, and stand beside it. */
function autoPlace(): void {
  if (!placement || mode !== 'play' || isModalOpen()) return;
  const island = getIsland(state, placement.req.islandId);
  const spot = findBuildSpot(island, formDef(placement.req.form).radius);
  if (!spot) {
    toast(`There is no clear spot left on ${island.name}.`, 'warn');
    return;
  }
  Object.assign(placement, { valid: true, x: spot.x, z: spot.z, rot: spot.rot });
  const before = new Set(island.builds.map((b) => b.id));
  tryPlace();
  const added = getIsland(state, island.id).builds.find((b) => !before.has(b.id));
  const it = added && worldView.interactables().find((x) => x.kind === 'build' && x.buildId === added.id);
  if (it) standBy(it);
}

input.on('map', () => mode === 'play' && !isModalOpen() && openMap(ctx));
input.on('menu', () => {
  if (isModalOpen()) {
    if (!isModalLocked()) closeModal();
    return;
  }
  if (mode !== 'play') return;
  if (placement) return cancelPlacement();
  openMenu(ctx);
});
input.on('ora', () => mode === 'play' && !isModalOpen() && openOraPanel(ctx));
input.on('journal', () => mode === 'play' && !isModalOpen() && openJournal(ctx));
input.on('goto', () => mode === 'play' && !isModalOpen() && accessPrefs().easyControls && openGoToList());
input.on('autoplace', () => accessPrefs().easyControls && autoPlace());

onModalChange((open) => {
  input.enabled = !open && mode === 'play';
  if (open) input.releaseAll();
});

// ------------------------------------------------------------------ splash

const splash = new THREE.Mesh(
  new THREE.RingGeometry(0.3, 0.6, 16).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }),
);
splash.position.y = 0.15;
stage.scene.add(splash);
let splashT = 1;

// ------------------------------------------------------------------ loop

const timer = new THREE.Timer();
let time = 0;
/** Time for decoration only (water, clouds, flags, crystals). It stands still with calm motion on. */
let decor = 0;
const touchLabel = input.isTouch ? '<b>Use</b> \u00b7' : '<kbd>E</kbd>';
const useWords = input.isTouch ? 'Tap Use' : 'Press E';

// What a screen reader hears as you move: where you are, and what you could use.
// Each waits until it has settled, so hopping across stones isn't read out stone by stone.
const heard = { place: '', near: '', placeNext: '', nearNext: '', placeAt: 0, nearAt: 0 };
function listen(place: string, near: string): void {
  // Real seconds, not game time, which runs slow when frames are slow.
  const time = performance.now() / 1000;
  if (place !== heard.placeNext) {
    heard.placeNext = place;
    heard.placeAt = time;
  }
  if (near !== heard.nearNext) {
    heard.nearNext = near;
    heard.nearAt = time;
  }
  const say: string[] = [];
  if (heard.placeNext !== heard.place && time - heard.placeAt > 0.8) {
    heard.place = heard.placeNext;
    say.push(`${heard.place}.`);
  }
  if (heard.nearNext !== heard.near && time - heard.nearAt > 0.4) {
    heard.near = heard.nearNext;
    if (heard.near) say.push(heard.near);
  }
  if (!say.length) return;
  if (!isModalOpen()) announce(say.join(' '));
  canvas.setAttribute('aria-label', `The archipelago. ${heard.place}.${heard.near ? ` ${heard.near}` : ''}`);
}

function frame(timestamp?: number): void {
  timer.update(timestamp);
  const dt = Math.min(0.05, timer.getDelta());
  time += dt;
  const calm = accessPrefs().calm;
  if (!calm) decor += dt;

  if (mode === 'play' && ride) {
    input.read();
    updateRide(dt);
    follow.update(dt, player.position, input.orbitDX, input.orbitDY, input.zoom, worldView);
    input.orbitDX = 0;
    input.orbitDY = 0;
    input.zoom = 0;
    const to = ride ? state.islands.find((i) => i.id === ride!.toId) : null;
    hud.setPrompt(to ? `Rowing to ${esc(to.home ? 'Home' : to.name)}…` : '');
    hud.setPlace('In the rowboat');
    listen(to ? `In the rowboat, rowing to ${to.home ? 'Home' : to.name}` : 'In the rowboat', '');
    document.body.classList.remove('can-use');
    stage.sun.position.copy(player.position).addScaledVector(SUN_DIR, 60);
    stage.sun.target.position.copy(player.position);
  } else if (mode === 'play') {
    const mv = input.read();
    const ev = player.update(dt, mv, follow.yaw, worldView);
    if (ev.splashed) {
      splash.position.x = player.position.x;
      splash.position.z = player.position.z;
      splashT = 0;
    }
    follow.update(dt, player.position, input.orbitDX, input.orbitDY, input.zoom, worldView);
    input.orbitDX = 0;
    input.orbitDY = 0;
    input.zoom = 0;
    worldView.fadeOccluders(stage.camera.position, player.position);

    updatePlacement();
    let near = '';
    if (placement) {
      const easy = accessPrefs().easyControls;
      const islandName = getIsland(state, placement.req.islandId).name;
      const find = easy ? ` <button class="prompt-btn" data-act="autoplace">Find a spot for me${input.isTouch ? '' : ' <kbd>F</kbd>'}</button>` : '';
      hud.setPrompt(
        (placement.valid
          ? `${touchLabel} Place “${esc(placement.req.label)}” here · <kbd>Esc</kbd> cancel`
          : `Find a clear spot on ${esc(islandName)} · <kbd>Esc</kbd> cancel`) + find,
      );
      near = placement.valid ? `A clear spot for “${placement.req.label}”. ${useWords} to place it here.` : `Not a clear spot for “${placement.req.label}”.`;
      if (easy) near += input.isTouch ? ' Or tap Find a spot for me.' : ' Or press F to find a spot for you.';
    } else {
      const it = isModalOpen() ? null : nearestInteractable();
      hud.setPrompt(it ? `${touchLabel} ${esc(it.label)}` : '');
      document.body.classList.toggle('can-use', !!it);
      near = it ? `${it.label}. ${useWords}.` : '';
    }
    if (placement) document.body.classList.add('can-use');
    const ground = worldView.groundAt(player.position.x, player.position.z);
    const here = ground?.kind === 'island' && ground.islandId ? state.islands.find((i) => i.id === ground.islandId) : null;
    // Temporary islands from finished exercises sink once the player is back on Home (or its jetty).
    standingOnHome = (ground?.kind === 'island' || ground?.kind === 'jetty') && ground.islandId === homeIsland(state).id;
    if (standingOnHome && !placement && leavingIslands(state).length) {
      const gone = sinkLeavingIslands(state, Date.now());
      ctx.commit();
      toast(`${gone.join(' and ')} sank back into the sea. What you wrote is in your journal.`);
    }
    const place =
      ground?.kind === 'jetty'
        ? 'On the jetty'
        : here
          ? `On ${here.home ? 'Home' : here.name}`
          : ground?.kind === 'stone'
            ? 'On the stepping stones'
            : 'At sea';
    hud.setPlace(place);
    // Say which island a jetty belongs to; the screen shows it, a screen reader can't.
    const jettyOfIsland = ground?.kind === 'jetty' && ground.islandId ? state.islands.find((i) => i.id === ground.islandId) : null;
    listen(jettyOfIsland ? `On the jetty at ${jettyOfIsland.home ? 'Home' : jettyOfIsland.name}` : place, near);

    stage.sun.position.copy(player.position).addScaledVector(SUN_DIR, 60);
    stage.sun.target.position.copy(player.position);
  } else {
    follow.idle(decor);
    stage.sun.position.copy(SUN_DIR).multiplyScalar(60);
    stage.sun.target.position.set(0, 0, 0);
  }

  if (splashT < 1) {
    splashT += dt * 1.5;
    splash.scale.setScalar(1 + splashT * 4);
    (splash.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - splashT);
  }

  worldView.update(dt, decor, stage.camera.position);
  water.update(decor, stage.camera.position);
  animateClouds(stage.scene, calm ? 0 : dt);
  stage.renderer.render(stage.scene, stage.camera);
  requestAnimationFrame(frame);
}

document.fonts?.ready.then(() => worldView.refreshLabels());
showTitle();
$('#loading').remove();
requestAnimationFrame(frame);

// Exposed for automated checks; harmless in normal play.
(window as unknown as { __archipelago: object }).__archipelago = {
  get state() {
    return state;
  },
  get mode() {
    return mode;
  },
  get riding() {
    return ride !== null;
  },
  get placementValid() {
    return placement ? placement.valid : null;
  },
  player,
  ctx,
  teleport: (x: number, z: number) => player.teleport(x, z, worldView),
  ground: (x: number, z: number) => worldView.groundAt(x, z),
  stoneNear: (x: number, z: number) => worldView.nearestStone(x, z, 60),
  face: (yaw: number) => {
    player.facing = yaw;
    follow.yaw = yaw + Math.PI;
  },
};
