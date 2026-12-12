import * as THREE from 'three';
import { formDef } from '../core/forms';
import { freeOra, getIsland, islandVitality, isVisiting } from '../core/rules';
import { oraSplit } from '../core/split';
import { tapestry } from '../core/tapestry';
import { islandHeight, jettyTip, plateauRadius, stonesBetween, type Stone } from '../core/terrain';
import type { Island, WorldState } from '../core/types';
import { makeCrab, type CrabModel } from './crab';
import { IslandView, type Collider } from './islandView';
import { mat, PALETTE } from './palette';

export interface Ground {
  height: number;
  kind: 'island' | 'stone' | 'jetty';
  islandId: string | null;
  /** For stones: the stone itself, so the player can be put back on it after a fall. */
  stone?: Stone;
}

export type Interactable =
  | { kind: 'beacon'; islandId: string; x: number; z: number; range: number; label: string }
  | { kind: 'build'; islandId: string; buildId: string; x: number; z: number; range: number; label: string }
  | { kind: 'bottle'; x: number; z: number; range: number; label: string }
  | { kind: 'jetty'; islandId: string; x: number; z: number; range: number; label: string }
  | { kind: 'wardrobe'; x: number; z: number; range: number; label: string }
  | { kind: 'flag'; x: number; z: number; range: number; label: string }
  | { kind: 'tapestry'; x: number; z: number; range: number; label: string }
  | { kind: 'crab'; x: number; z: number; range: number; label: string };

interface StoneSet {
  key: string;
  group: THREE.Group;
  stones: Stone[];
  childId: string;
}

const BOTTLE_ANGLE = Math.PI * 0.62;

/** Owns every island, stone and prop in the scene and answers "what is under me". */
export class WorldView {
  readonly group = new THREE.Group();
  private islands = new Map<string, IslandView>();
  /** Islands that have left the world and are sinking out of sight. */
  private sinking: IslandView[] = [];
  private stoneSets = new Map<string, StoneSet>();
  private bottle: THREE.Group;
  private bottleVisible = false;
  private colliderCache: Collider[] = [];
  private interactCache: Interactable[] = [];
  private stoneGeo = new THREE.CylinderGeometry(1, 1.15, 1, 7);
  /** The hermit crab, while it waits on an island or scuttles off after being found. */
  private crab: { model: CrabModel; key: string; island: Island; base: THREE.Vector3; side: THREE.Vector3; leaving: number } | null = null;

  constructor() {
    this.bottle = makeBottle();
    this.bottle.visible = false;
    this.group.add(this.bottle);
  }

  /** Make the scene match the world state. New islands rise from the sea unless this is the first load. */
  sync(state: WorldState, firstLoad = false): void {
    const free = freeOra(state);
    const split = oraSplit(state);
    const seen = new Set<string>();
    for (const island of state.islands) {
      seen.add(island.id);
      let view = this.islands.get(island.id);
      if (!view) {
        view = new IslandView(island, !firstLoad);
        this.islands.set(island.id, view);
        this.group.add(view.group);
      }
      const sub = island.home
        ? `${free.toFixed(1)} Ora resting here`
        : isVisiting(island)
          ? 'Here for this exercise'
          : `${island.ora.toFixed(1)} Ora`;
      view.sync(island, islandVitality(state, island), sub, free, state.tags);
      if (island.home) {
        view.setOraSplit(split, state.oraTotal);
        view.setStitchColors(tapestry(state).map((t) => t.def.color));
      }
    }
    for (const [id, view] of this.islands) {
      if (!seen.has(id)) {
        this.islands.delete(id);
        if (firstLoad) this.group.remove(view.group);
        else {
          view.sink();
          this.sinking.push(view);
        }
      }
    }
    this.syncStones(state);

    this.bottleVisible = state.inbox.length > 0;
    this.bottle.visible = this.bottleVisible;
    const home = state.islands.find((i) => i.home);
    if (home) {
      const r = plateauRadius(home, BOTTLE_ANGLE) * 1.12;
      const x = home.x + Math.cos(BOTTLE_ANGLE) * r;
      const z = home.z + Math.sin(BOTTLE_ANGLE) * r;
      this.bottle.position.set(x, (islandHeight(home, x, z) ?? 0.5) + 0.15, z);
    }

    this.syncCrab(state);
    this.rebuildCaches(state);
  }

  /** Show the hermit crab where it waits, or send it on its way once it has been found. */
  private syncCrab(state: WorldState): void {
    const c = state.crab;
    const island = c ? state.islands.find((i) => i.id === c.islandId) : undefined;
    const key = c && island ? `${c.islandId}:${c.x}:${c.z}:${c.arrivedAt}` : '';
    if (this.crab && this.crab.key !== key && this.crab.leaving < 0) this.crab.leaving = 0;
    if (!c || !island || (this.crab && this.crab.key === key)) return;
    if (this.crab) this.group.remove(this.crab.model.group);
    const model = makeCrab();
    const x = island.x + c.x;
    const z = island.z + c.z;
    const base = new THREE.Vector3(x, islandHeight(island, x, z) ?? 1.2, z);
    // Face the beacon, and scuttle from side to side.
    const facing = Math.atan2(island.x - x, island.z - z);
    model.group.rotation.y = facing;
    model.group.position.copy(base);
    this.group.add(model.group);
    this.crab = { model, key, island, base, side: new THREE.Vector3(Math.cos(facing), 0, -Math.sin(facing)), leaving: -1 };
  }

  update(dt: number, t: number, cam?: THREE.Vector3): void {
    for (const view of this.islands.values()) view.update(dt, t, cam);
    for (const view of this.sinking) view.update(dt, t, cam);
    if (this.sinking.some((v) => v.sunk)) {
      for (const view of this.sinking.filter((v) => v.sunk)) this.group.remove(view.group);
      this.sinking = this.sinking.filter((v) => !v.sunk);
    }
    for (const set of this.stoneSets.values()) {
      const parentRise = this.islands.get(set.childId)?.riseOffset ?? 0;
      set.group.position.y = parentRise;
    }
    if (this.bottleVisible) {
      this.bottle.rotation.z = Math.sin(t * 1.6) * 0.25;
      this.bottle.children[0].position.y = 0.05 + Math.sin(t * 2) * 0.04;
    }
    if (this.crab) this.updateCrab(dt, t);
  }

  private updateCrab(dt: number, t: number): void {
    const crab = this.crab!;
    const { model, island, base, side } = crab;
    if (crab.leaving >= 0) {
      // Found: it scuttles off sideways, shrinking into the grass.
      crab.leaving += dt;
      const k = Math.min(1, crab.leaving / 1.3);
      model.group.position.addScaledVector(side, dt * 2.2);
      model.group.scale.setScalar(1.6 * (1 - k));
      for (const leg of model.legs) leg.rotation.x = Math.sin(t * 30 + leg.position.z * 20) * 0.5;
      model.glint.visible = false;
      if (k >= 1) {
        this.group.remove(model.group);
        this.crab = null;
      }
      return;
    }
    // A slow scuttle from side to side, with pauses at either end.
    const phase = t * 0.55;
    const along = Math.sin(phase) * 0.6;
    const speed = Math.abs(Math.cos(phase));
    const x = base.x + side.x * along;
    const z = base.z + side.z * along;
    // Ride the island up if it is still rising out of the water.
    const rise = this.islands.get(island.id)?.riseOffset ?? 0;
    model.group.position.set(x, (islandHeight(island, x, z) ?? base.y) + rise, z);
    for (const leg of model.legs) leg.rotation.x = Math.sin(t * 18 + leg.position.z * 25) * 0.45 * speed;
    model.claws.forEach((claw, i) => (claw.rotation.x = -0.15 + Math.sin(t * 2.4 + i * 1.7) * 0.22));
    model.body.position.y = Math.abs(Math.sin(t * 9)) * 0.02 * speed;
    model.glint.position.y = 1.35 + Math.sin(t * 2) * 0.07;
    model.glint.rotation.y += dt * 1.6;
  }

  fadeOccluders(cam: THREE.Vector3, target: THREE.Vector3): void {
    for (const view of this.islands.values()) {
      const d = Math.hypot(view.data.x - target.x, view.data.z - target.z);
      if (d < view.data.radius * 1.4 + 25) view.fadeOccluders(cam, target);
    }
  }

  refreshLabels(): void {
    for (const view of this.islands.values()) view.refreshLabel();
  }

  /** The highest solid surface under a point, or null over open water. */
  groundAt(x: number, z: number): Ground | null {
    let best: Ground | null = null;
    for (const view of this.islands.values()) {
      const isl = view.data;
      const dx = x - isl.x;
      const dz = z - isl.z;
      if (dx * dx + dz * dz > (isl.radius * 1.5) ** 2) continue;
      const jh = view.jettyHeightAt(x, z);
      if (jh !== null && (!best || jh > best.height)) best = { height: jh, kind: 'jetty', islandId: isl.id };
      const h = islandHeight(isl, x, z);
      if (h === null) continue;
      const height = h + view.riseOffset;
      if (!best || height > best.height) best = { height, kind: 'island', islandId: isl.id };
    }
    for (const set of this.stoneSets.values()) {
      const rise = set.group.position.y;
      for (const s of set.stones) {
        const dx = x - s.x;
        const dz = z - s.z;
        if (dx * dx + dz * dz <= s.radius * s.radius) {
          const height = s.top + rise;
          if (!best || height > best.height) best = { height, kind: 'stone', islandId: null, stone: s };
        }
      }
    }
    return best;
  }

  /** The stone whose centre is nearest a point, within a distance. Used to steer jumps a little. */
  nearestStone(x: number, z: number, within: number): Stone | null {
    let best: Stone | null = null;
    let bestD = within;
    for (const set of this.stoneSets.values()) {
      for (const s of set.stones) {
        const d = Math.hypot(x - s.x, z - s.z);
        if (d < bestD) {
          best = s;
          bestD = d;
        }
      }
    }
    return best;
  }

  /** Show or hide the rowboat moored at an island's jetty. */
  setBoatVisible(islandId: string, visible: boolean): void {
    this.islands.get(islandId)?.setBoatVisible(visible);
  }

  colliders(): Collider[] {
    return this.colliderCache;
  }

  interactables(): Interactable[] {
    return this.interactCache;
  }

  islandCentre(id: string): THREE.Vector3 | null {
    const v = this.islands.get(id);
    if (!v) return null;
    return new THREE.Vector3(v.data.x, 0, v.data.z);
  }

  private rebuildCaches(state: WorldState): void {
    this.colliderCache = [...this.islands.values()].flatMap((v) => v.colliders());
    const items: Interactable[] = [];
    for (const island of state.islands) {
      items.push({
        kind: 'beacon',
        islandId: island.id,
        x: island.x,
        z: island.z,
        range: island.home ? 3.4 : 2.6,
        label: island.home ? 'Tend Home' : `Tend ${island.name}`,
      });
      for (const b of island.builds) {
        items.push({
          kind: 'build',
          islandId: island.id,
          buildId: b.id,
          x: island.x + b.x,
          z: island.z + b.z,
          range: formDef(b.form).radius + 1.4,
          label: `Read “${b.label}”`,
        });
      }
    }
    if (this.bottleVisible) {
      items.push({ kind: 'bottle', x: this.bottle.position.x, z: this.bottle.position.z, range: 2.2, label: 'Open the message in a bottle' });
    }
    for (const island of state.islands) {
      const tip = jettyTip(island);
      if (island.home && state.islands.length < 2) continue;
      items.push({
        kind: 'jetty',
        islandId: island.id,
        x: tip.x,
        z: tip.z,
        range: 2.0,
        label: island.home ? 'Take the rowboat' : 'Row back to Home',
      });
    }
    const home = state.islands.find((i) => i.home);
    const homeView = home ? this.islands.get(home.id) : undefined;
    const w = homeView?.wardrobePosition();
    if (home && w) items.push({ kind: 'wardrobe', x: home.x + w.x, z: home.z + w.z, range: 2.0, label: 'Change how you look' });
    const f = homeView?.flagPosition();
    if (home && f) items.push({ kind: 'flag', x: home.x + f.x, z: home.z + f.z, range: 2.0, label: 'See how your Ora is split' });
    const tb = homeView?.tablePosition();
    if (home && tb) items.push({ kind: 'tapestry', x: home.x + tb.x, z: home.z + tb.z, range: 2.6, label: 'Look at your tapestry' });
    if (this.crab && this.crab.leaving < 0) {
      items.push({ kind: 'crab', x: this.crab.base.x, z: this.crab.base.z, range: 2.6, label: 'See what the hermit crab has brought' });
    }
    this.interactCache = items;
  }

  private syncStones(state: WorldState): void {
    const wanted = new Set<string>();
    for (const island of state.islands) {
      if (!island.parentId) continue;
      let parent;
      try {
        parent = getIsland(state, island.parentId);
      } catch {
        continue;
      }
      const key = `${parent.id}>${island.id}`;
      wanted.add(key);
      if (this.stoneSets.has(key)) continue;
      const others = state.islands.filter((i) => i.id !== parent.id && i.id !== island.id);
      const stones = stonesBetween(parent, island, others);
      const group = new THREE.Group();
      stones.forEach((s, i) => {
        const m = new THREE.Mesh(this.stoneGeo, mat(i % 2 ? PALETTE.stone : '#c9c1b1'));
        const depth = s.top + 5;
        m.scale.set(s.radius, depth, s.radius);
        m.position.set(s.x, s.top - depth / 2, s.z);
        m.rotation.y = i * 1.3;
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        const moss = new THREE.Mesh(this.stoneGeo, mat('#9cc771'));
        moss.scale.set(s.radius * 0.7, 0.06, s.radius * 0.7);
        moss.position.set(s.x + 0.15, s.top + 0.02, s.z - 0.1);
        moss.rotation.y = i;
        group.add(moss);
      });
      this.group.add(group);
      this.stoneSets.set(key, { key, group, stones, childId: island.id });
    }
    for (const [key, set] of this.stoneSets) {
      if (!wanted.has(key)) {
        this.group.remove(set.group);
        this.stoneSets.delete(key);
      }
    }
  }
}

function makeBottle(): THREE.Group {
  const outer = new THREE.Group();
  const g = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: '#9fe0d0', transparent: true, opacity: 0.7, roughness: 0.2, flatShading: true });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.6, 7), glass);
  body.rotation.z = Math.PI / 2;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.3, 7), glass);
  neck.rotation.z = -Math.PI / 2;
  neck.position.x = 0.42;
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 6), mat(PALETTE.wood));
  cork.rotation.z = Math.PI / 2;
  cork.position.x = 0.6;
  const note = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.4, 6), mat('#fff6dc', { emissive: 0.3 }));
  note.rotation.z = Math.PI / 2;
  const glow = new THREE.PointLight('#ffe9a8', 2.5, 5);
  glow.position.y = 0.6;
  g.add(body, neck, cork, note, glow);
  outer.add(g);
  return outer;
}
