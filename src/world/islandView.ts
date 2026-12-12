import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { formDef } from '../core/forms';
import { islandLook, pickTree, type IslandLook, type TreeKind } from '../core/look';
import { qualityDef } from '../core/qualities';
import { rng } from '../core/random';
import { isBuildAwake } from '../core/rules';
import type { OraPart } from '../core/split';
import {
  FLAG_SPOT,
  islandHeightLocal,
  TAPESTRY_SPOT,
  jettyHeightLocal,
  jettyOf,
  mooringOf,
  plateauRadius,
  shoreRadius,
  wardrobeSpot,
  type Jetty,
} from '../core/terrain';
import type { Island, Tag } from '../core/types';
import { makeBuildMesh, setDormant, type BuildMesh } from './builds';
import { mat, PALETTE } from './palette';
import { OraFlag } from './oraFlag';
import { TapestryTable } from './tapestryTable';
import { headingToYaw, makeRowboat, type Rowboat } from './rowboat';

const SEABED = new THREE.Color('#3f8f9c');
const RINGS = 15;
const SEGMENTS = 56;
const SKIRT_DEPTH = -6;

interface Tree {
  group: THREE.Group;
  foliage: THREE.Mesh[];
  lx: number;
  lz: number;
  lush: THREE.Color;
}

const LEAF: Record<TreeKind, string[]> = {
  pine: ['#4f9a62'],
  round: ['#72b85a'],
  birch: ['#a6d06a', '#b5d77a'],
  cypress: ['#3f7f52'],
  autumn: ['#e09a3e', '#d4663f', '#e8c04a'],
  blossom: ['#f2a7c0', '#f7c9d6', '#efb3c9'],
  lantern: ['#9a8ae0', '#7f9de3', '#b49bdc'],
  mushroom: ['#4fb3a5', '#e69a86', '#5aa7c9'],
};

const flagMats = new Map<string, THREE.MeshStandardMaterial>();
function flagMat(color: string): THREE.MeshStandardMaterial {
  let m = flagMats.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, side: THREE.DoubleSide });
    flagMats.set(color, m);
  }
  return m;
}
const flagGeo = new THREE.BufferGeometry();
flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -0.38, 0, 0.72, -0.19, 0], 3));
flagGeo.computeVertexNormals();
const poleGeo = new THREE.CylinderGeometry(0.035, 0.04, 1.8, 5);
const finialGeo = new THREE.OctahedronGeometry(0.08);

export interface Collider {
  x: number;
  z: number;
  r: number;
  top: number;
}

/** Everything drawn for one island, and the world-space colliders it adds. */
export class IslandView {
  readonly group = new THREE.Group();
  readonly id: string;
  private terrain: THREE.Mesh;
  private faceKinds: Uint8Array;
  private faceShade: Float32Array;
  private faceDepth: Float32Array;
  private trees: Tree[] = [];
  private flowers: THREE.InstancedMesh;
  private flowerSpots: { x: number; y: number; z: number }[] = [];
  private crystal: THREE.Mesh;
  private crystalMat: THREE.MeshStandardMaterial;
  private orbs: THREE.Mesh[] = [];
  private label: THREE.Sprite;
  private labelKey = '';
  private buildsGroup = new THREE.Group();
  private buildMeshes = new Map<string, { mesh: BuildMesh; awake: boolean; colorKey: string }>();
  private pennants = new Map<string, { group: THREE.Group; key: string; flags: THREE.Mesh[] }>();
  private vitality = -1;
  private look: IslandLook;
  readonly jetty: Jetty;
  private boat: Rowboat;
  private wardrobe: THREE.Group | null = null;
  private flag: OraFlag | null = null;
  private table: TapestryTable | null = null;
  /** Animated rise from the sea for newly raised islands. */
  riseOffset = 0;
  /** Set when the island is leaving: it sinks back into the sea. */
  private sinking = false;

  constructor(private island: Island, rising: boolean) {
    this.id = island.id;
    this.look = islandLook(island);
    this.jetty = jettyOf(island);
    this.group.position.set(island.x, 0, island.z);

    const { geometry, kinds, shade, depth } = buildTerrain(island);
    this.faceKinds = kinds;
    this.faceShade = shade;
    this.faceDepth = depth;
    this.terrain = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }),
    );
    this.terrain.receiveShadow = true;
    this.terrain.castShadow = true;
    this.group.add(this.terrain);

    this.addRocks();
    this.placeTrees();
    this.flowers = this.makeFlowers();
    this.group.add(this.flowers);

    this.group.add(this.makeJetty());
    this.boat = makeRowboat();
    const moor = mooringOf(island);
    this.boat.group.position.set(moor.x - island.x, -0.12, moor.z - island.z);
    this.boat.group.rotation.y = headingToYaw(moor.heading);
    this.group.add(this.boat.group);
    if (island.home) {
      this.wardrobe = makeWardrobe();
      this.group.add(this.wardrobe);
      this.flag = new OraFlag();
      this.flag.group.position.set(FLAG_SPOT.x, (islandHeightLocal(island, FLAG_SPOT.x, FLAG_SPOT.z) ?? 1.2) - 0.05, FLAG_SPOT.z);
      // Face the spot where the player arrives, so the bands read on waking.
      this.flag.group.rotation.y = Math.atan2(0 - FLAG_SPOT.x, 4.6 - FLAG_SPOT.z);
      this.group.add(this.flag.group);
      this.table = new TapestryTable();
      this.table.group.position.set(
        TAPESTRY_SPOT.x,
        (islandHeightLocal(island, TAPESTRY_SPOT.x, TAPESTRY_SPOT.z) ?? 1.2) - 0.04,
        TAPESTRY_SPOT.z,
      );
      // The cloth's hanging edge faces where the player arrives.
      this.table.group.rotation.y = Math.atan2(0 - TAPESTRY_SPOT.x, 4.6 - TAPESTRY_SPOT.z);
      this.table.group.scale.setScalar(1.3);
      this.group.add(this.table.group);
    }

    const beacon = island.home ? this.makeWell() : this.makeBeacon();
    this.crystal = beacon.crystal;
    this.crystalMat = beacon.crystalMat;
    this.group.add(beacon.group);

    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    this.label.position.set(0, island.home ? 5.4 : 5.8, 0);
    this.label.renderOrder = 10;
    this.group.add(this.label);

    this.group.add(this.buildsGroup);

    if (rising) this.riseOffset = -7;
    this.group.position.y = this.riseOffset;
  }

  get data(): Island {
    return this.island;
  }

  /** Bring the visuals in line with the island's current data. */
  sync(island: Island, vitality: number, labelText: string, freeOrbs = 0, tags: Tag[] = []): void {
    this.island = island;
    if (Math.abs(vitality - this.vitality) > 0.001) {
      this.vitality = vitality;
      this.applyVitality(vitality);
    }
    this.syncBuilds(tags);
    this.updateLabel(island.name, labelText);
    if (island.home) this.setOrbs(freeOrbs);
    if (this.wardrobe) {
      const spot = wardrobeSpot(island);
      this.wardrobe.position.set(spot.x, (islandHeightLocal(island, spot.x, spot.z) ?? 1.2) - 0.03, spot.z);
      this.wardrobe.rotation.y = Math.atan2(-spot.x, -spot.z);
    }
  }

  /** Home's flag flies the current Ora split. */
  setOraSplit(parts: OraPart[], total: number): void {
    this.flag?.setSplit(parts, total);
  }

  /** Start sinking back into the sea. The world view removes it once it is under. */
  sink(): void {
    this.sinking = true;
  }

  get sunk(): boolean {
    return this.sinking && this.riseOffset <= -8.9;
  }

  /** Home's tapestry table shows one motif per stitch. */
  setStitchColors(colors: string[]): void {
    this.table?.setStitches(colors);
  }

  /** Local position of Home's tapestry table, if this island has one. */
  tablePosition(): { x: number; z: number } | null {
    return this.table ? { ...TAPESTRY_SPOT } : null;
  }

  /** Local position of Home's flagpole, if this island has one. */
  flagPosition(): { x: number; z: number } | null {
    return this.flag ? { x: FLAG_SPOT.x, z: FLAG_SPOT.z } : null;
  }

  /** Local position of Home's wardrobe, if this island has one. */
  wardrobePosition(): { x: number; z: number } | null {
    return this.wardrobe ? { x: this.wardrobe.position.x, z: this.wardrobe.position.z } : null;
  }

  /** The moored rowboat hides while it is out on a trip. */
  setBoatVisible(visible: boolean): void {
    this.boat.group.visible = visible;
  }

  /** Deck height of this island's jetty at a world point, or null. */
  jettyHeightAt(x: number, z: number): number | null {
    const h = jettyHeightLocal(this.jetty, x - this.island.x, z - this.island.z);
    return h === null ? null : h + this.riseOffset;
  }

  update(dt: number, t: number, cam?: THREE.Vector3): void {
    if (cam) {
      // Names fade out when the camera is close, so they never fill the screen.
      const lx = this.island.x - cam.x;
      const ly = this.label.position.y + this.group.position.y - cam.y;
      const lz = this.island.z - cam.z;
      const d = Math.sqrt(lx * lx + ly * ly + lz * lz);
      const m = this.label.material as THREE.SpriteMaterial;
      m.opacity = Math.min(1, Math.max(0, (d - 9) / 8));
      this.label.visible = m.opacity > 0.02;
    }
    if (this.sinking) {
      this.riseOffset = Math.max(-9, this.riseOffset - dt * (0.8 - this.riseOffset * 0.7));
      this.group.position.y = this.riseOffset;
      this.label.visible = false;
    } else if (this.riseOffset < 0) {
      this.riseOffset = Math.min(0, this.riseOffset + dt * 3.2 * Math.max(0.15, -this.riseOffset / 7));
      if (this.riseOffset > -0.01) this.riseOffset = 0;
      this.group.position.y = this.riseOffset;
    }
    this.crystal.rotation.y = t * 0.6;
    this.crystal.position.y = (this.island.home ? 1.0 : 3.35) + Math.sin(t * 1.3 + this.island.seed) * 0.08;
    this.orbs.forEach((orb, i) => {
      if (!orb.visible) return;
      const a = t * 0.5 + (i / Math.max(1, this.orbs.length)) * Math.PI * 2;
      orb.position.set(Math.cos(a) * 1.25, 2.0 + Math.sin(t * 1.4 + i) * 0.18, Math.sin(a) * 1.25);
    });
    for (const { mesh, awake } of this.buildMeshes.values()) {
      if (awake && mesh.animate) mesh.animate(t + this.island.seed);
    }
    this.flag?.update(t + this.island.seed);
    for (const p of this.pennants.values()) {
      p.flags.forEach((f, i) => {
        f.rotation.y = Math.sin(t * 3.1 + i * 1.7 + this.island.seed) * 0.35;
        f.scale.x = 1 + Math.sin(t * 5.3 + i) * 0.08;
      });
    }
    if (this.boat.group.visible) {
      this.boat.group.position.y = -0.12 + Math.sin(t * 1.3 + this.island.seed) * 0.04;
      this.boat.group.rotation.z = Math.sin(t * 0.9 + this.island.seed) * 0.03;
      this.boat.animate(t, 0);
    }
  }

  /** Fade trees that stand between the camera and the player. */
  fadeOccluders(cam: THREE.Vector3, target: THREE.Vector3): void {
    const ox = this.island.x;
    const oz = this.island.z;
    const ax = cam.x - ox;
    const az = cam.z - oz;
    const bx = target.x - ox;
    const bz = target.z - oz;
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz || 1;
    for (const tree of this.trees) {
      const t = Math.max(0, Math.min(1, ((tree.lx - ax) * dx + (tree.lz - az) * dz) / len2));
      const px = ax + dx * t - tree.lx;
      const pz = az + dz * t - tree.lz;
      const blocking = t > 0.05 && t < 0.97 && px * px + pz * pz < 1.9 * 1.9;
      const opacity = blocking ? 0.28 : 1;
      for (const f of tree.foliage) {
        const m = f.material as THREE.MeshStandardMaterial;
        if (m.opacity !== opacity) {
          m.transparent = opacity < 1;
          m.opacity = opacity;
          m.depthWrite = opacity === 1;
          m.needsUpdate = true;
        }
      }
    }
  }

  colliders(): Collider[] {
    const out: Collider[] = [];
    const { x, z } = this.island;
    out.push({ x, z, r: this.island.home ? 1.6 : 0.75, top: 99 });
    for (const tree of this.trees) {
      if (tree.group.visible) out.push({ x: x + tree.lx, z: z + tree.lz, r: 0.35, top: 99 });
    }
    for (const b of this.island.builds) {
      out.push({ x: x + b.x, z: z + b.z, r: formDef(b.form).radius, top: 99 });
    }
    if (this.wardrobe) out.push({ x: x + this.wardrobe.position.x, z: z + this.wardrobe.position.z, r: 0.75, top: 99 });
    if (this.flag) out.push({ x: x + FLAG_SPOT.x, z: z + FLAG_SPOT.z, r: 0.4, top: 99 });
    if (this.table) {
      // Two circles cover the long table.
      const a = this.table.group.rotation.y;
      for (const s of [-0.72, 0.72]) {
        out.push({ x: x + TAPESTRY_SPOT.x + Math.cos(a) * s, z: z + TAPESTRY_SPOT.z - Math.sin(a) * s, r: 0.92, top: 99 });
      }
    }
    return out;
  }

  // ------------------------------------------------------------ pieces

  private applyVitality(v: number): void {
    const colors = this.terrain.geometry.getAttribute('color') as THREE.BufferAttribute;
    const grass = PALETTE.grassDormant.clone().lerp(new THREE.Color(this.look.grass), v);
    const sand = new THREE.Color(this.look.sand);
    const c = new THREE.Color();
    for (let f = 0; f < this.faceKinds.length; f++) {
      const kind = this.faceKinds[f];
      const shade = this.faceShade[f];
      if (kind === 0) c.copy(grass);
      else if (kind === 1) c.copy(sand).lerp(grass, 0.25 * v);
      else if (kind === 2) c.copy(sand);
      else c.copy(PALETTE.rock).lerp(PALETTE.rockDark, shade);
      if (kind !== 3) c.multiplyScalar(0.94 + shade * 0.1);
      // Below the waterline, fade toward the sea so island sides read as a seabed.
      const depth = this.faceDepth[f];
      if (depth < -0.1) c.lerp(SEABED, Math.min(0.9, (-depth - 0.1) / 2.2));
      for (let k = 0; k < 3; k++) colors.setXYZ(f * 3 + k, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;

    for (const tree of this.trees) {
      const col = PALETTE.foliageDormant.clone().lerp(tree.lush, v);
      for (const f of tree.foliage) (f.material as THREE.MeshStandardMaterial).color.copy(col);
      tree.group.scale.setScalar(0.78 + 0.22 * v);
    }

    const count = Math.round(this.flowerSpots.length * Math.min(1, v * 1.1));
    this.flowers.count = count;
    this.crystalMat.emissiveIntensity = 0.15 + v * 1.1;
  }

  /** Somewhere trees should not grow: the path from Home's spawn, the jetty, the wardrobe. */
  private keepClear(lx: number, lz: number): boolean {
    if (this.island.home && Math.abs(lx) < 2.6 && lz > 0) return true;
    return this.underProps(lx, lz);
  }

  /** Under the jetty deck or the wardrobe. */
  private underProps(lx: number, lz: number): boolean {
    const ux = Math.cos(this.jetty.angle);
    const uz = Math.sin(this.jetty.angle);
    const along = lx * ux + lz * uz;
    const across = -lx * uz + lz * ux;
    if (along > this.jetty.start - 1.8 && Math.abs(across) < 2.4) return true;
    if (this.island.home) {
      const w = wardrobeSpot(this.island);
      if (Math.hypot(lx - w.x, lz - w.z) < 2.4) return true;
      // The table, and the open ground in front of it towards the well.
      if (Math.hypot(lx - TAPESTRY_SPOT.x, lz - TAPESTRY_SPOT.z) < 2.8) return true;
      if (Math.hypot(lx - TAPESTRY_SPOT.x * 0.45, lz - (TAPESTRY_SPOT.z + 4.6) * 0.45) < 2.6) return true;
      // The flagpole and the space its flag flies over.
      if (Math.hypot(lx - FLAG_SPOT.x, lz - FLAG_SPOT.z) < 1.4) return true;
      if (Math.hypot(lx - FLAG_SPOT.x - 1.4, lz - FLAG_SPOT.z - 0.45) < 2.2) return true;
    }
    return false;
  }

  private placeTrees(): void {
    const rand = rng(Math.floor(this.island.seed * 977) + 11);
    const target = Math.round(this.island.radius * this.island.radius * 0.13 * this.look.treeDensity);
    const spots: { lx: number; lz: number }[] = [];
    for (let attempt = 0; attempt < 240 && spots.length < target; attempt++) {
      const a = rand() * Math.PI * 2;
      const r = 3.4 + rand() * (plateauRadius(this.island, a) * 0.88 - 3.4);
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      if (spots.some((s) => Math.hypot(s.lx - lx, s.lz - lz) < 2.1)) continue;
      if (this.keepClear(lx, lz)) continue;
      spots.push({ lx, lz });
    }
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 1, 5);
    const jitter = this.look.leafJitter;
    for (const { lx, lz } of spots) {
      const kind = pickTree(this.look, rand());
      const group = new THREE.Group();
      const h = islandHeightLocal(this.island, lx, lz) ?? 1;
      group.position.set(lx, h - 0.05, lz);
      const palette = LEAF[kind];
      const lush = new THREE.Color(palette[Math.floor(rand() * palette.length) % palette.length]);
      lush.offsetHSL((rand() - 0.5) * 0.05 * jitter, (rand() - 0.5) * 0.12 * jitter, (rand() - 0.5) * 0.1 * jitter);
      const fmat = new THREE.MeshStandardMaterial({ color: lush, flatShading: true, roughness: 0.9 });
      const foliage: THREE.Mesh[] = [];
      const addLeaf = (geo: THREE.BufferGeometry, y: number, x = 0, z = 0) => {
        const m = new THREE.Mesh(geo, fmat);
        m.position.set(x, y, z);
        m.castShadow = true;
        foliage.push(m);
        group.add(m);
        return m;
      };
      let height = 0.9 + rand() * 0.5;
      if (kind === 'birch') height = 1.5 + rand() * 0.6;
      if (kind === 'cypress') height = 0.5 + rand() * 0.2;
      if (kind === 'lantern') height = 1.7 + rand() * 0.6;
      if (kind === 'mushroom') height = 1.0 + rand() * 0.4;
      const pale = kind === 'birch' || kind === 'mushroom';
      const thin = kind === 'birch' ? 0.75 : kind === 'lantern' ? 0.6 : kind === 'mushroom' ? 1.6 : 1;
      const trunk = new THREE.Mesh(trunkGeo, mat(pale ? '#ece6da' : kind === 'lantern' ? '#6f5a8a' : PALETTE.trunk));
      trunk.castShadow = true;
      trunk.scale.set(thin, height, thin);
      trunk.position.y = height / 2;
      group.add(trunk);
      if (kind === 'lantern') {
        // A tall glowing lantern shape, with a smaller one hung beside it.
        const big = addLeaf(new THREE.OctahedronGeometry(0.62 + rand() * 0.12, 0), height + 0.45);
        big.scale.set(1, 1.35, 1);
        big.rotation.y = rand() * Math.PI;
        const small = addLeaf(new THREE.OctahedronGeometry(0.32, 0), height - 0.2, 0.5, 0.1);
        small.scale.set(1, 1.4, 1);
      } else if (kind === 'mushroom') {
        const capR = 1.05 + rand() * 0.3;
        addLeaf(new THREE.CylinderGeometry(capR * 0.35, capR, 0.55, 8), height + 0.2);
        addLeaf(new THREE.CylinderGeometry(capR * 0.12, capR * 0.35, 0.3, 8), height + 0.62);
      } else if (kind === 'pine') {
        for (let k = 0; k < 3; k++) addLeaf(new THREE.ConeGeometry(0.95 - k * 0.22, 1.1, 6), height + 0.35 + k * 0.6);
      } else if (kind === 'cypress') {
        const tall = 2.3 + rand() * 0.9;
        addLeaf(new THREE.ConeGeometry(0.5 + rand() * 0.12, tall, 6), height + tall / 2 - 0.1);
      } else if (kind === 'birch') {
        const a = addLeaf(new THREE.IcosahedronGeometry(0.62 + rand() * 0.15, 0), height + 0.35, 0.18, 0);
        const b = addLeaf(new THREE.IcosahedronGeometry(0.5 + rand() * 0.12, 0), height + 0.85, -0.15, 0.1);
        a.rotation.set(rand(), rand(), rand());
        b.rotation.set(rand(), rand(), rand());
      } else {
        const blob = addLeaf(new THREE.IcosahedronGeometry(0.95 + rand() * 0.3, 0), height + 0.7);
        blob.rotation.set(rand(), rand(), rand());
        if (kind === 'blossom' || (kind === 'round' && rand() < 0.3)) {
          const small = addLeaf(new THREE.IcosahedronGeometry(0.55 + rand() * 0.2, 0), height + 1.25, 0.4, -0.2);
          small.rotation.set(rand(), rand(), rand());
        }
      }
      group.rotation.y = rand() * Math.PI * 2;
      this.trees.push({ group, foliage, lx, lz, lush });
      this.group.add(group);
    }
  }

  private addRocks(): void {
    const rand = rng(Math.floor(this.island.seed * 331) + 5);
    const geo = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < this.look.rocks; i++) {
      const a = rand() * Math.PI * 2;
      const r = shoreRadius(this.island, a) * (0.86 + rand() * 0.1);
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      if (this.keepClear(lx, lz)) continue;
      const h = islandHeightLocal(this.island, lx, lz) ?? -0.5;
      const rock = new THREE.Mesh(geo, mat(i % 2 ? PALETTE.rock : PALETTE.rockDark));
      const s = 0.35 + rand() * 0.6;
      rock.scale.set(s * 1.3, s, s);
      rock.position.set(lx, h + s * 0.3, lz);
      rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      rock.castShadow = true;
      this.group.add(rock);
    }
  }

  /** A plank jetty from the top of the island out over the water, on posts. */
  private makeJetty(): THREE.Group {
    const j = this.jetty;
    const g = new THREE.Group();
    const ux = Math.cos(j.angle);
    const uz = Math.sin(j.angle);
    const yaw = Math.atan2(-uz, ux);
    const light: THREE.BufferGeometry[] = [];
    const dark: THREE.BufferGeometry[] = [];
    const posts: THREE.BufferGeometry[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const along = (d: number, across = 0) => new THREE.Vector3(ux * d - uz * across, 0, uz * d + ux * across);
    const plank = 0.42;
    let i = 0;
    for (let d = j.start + plank / 2; d < j.end; d += plank, i++) {
      const p = along(d);
      const h = jettyHeightLocal(j, p.x, p.z) ?? 0.5;
      const next = jettyHeightLocal(j, along(Math.min(j.end - 0.01, d + 0.2)).x, along(Math.min(j.end - 0.01, d + 0.2)).z) ?? h;
      const prev = jettyHeightLocal(j, along(Math.max(j.start + 0.01, d - 0.2)).x, along(Math.max(j.start + 0.01, d - 0.2)).z) ?? h;
      const tilt = Math.atan2(next - prev, 0.4);
      const geo = new THREE.BoxGeometry(plank * 0.9, 0.12, j.width + (i % 3 === 0 ? 0.1 : 0));
      q.setFromEuler(new THREE.Euler(0, yaw, tilt, 'YXZ'));
      m.compose(new THREE.Vector3(p.x, h - 0.06, p.z), q, new THREE.Vector3(1, 1, 1));
      geo.applyMatrix4(m);
      (i % 2 ? dark : light).push(geo);
      // Two beams under the planks tie the deck together along its length.
      for (const side of [-1, 1]) {
        const beam = new THREE.BoxGeometry(plank + 0.02, 0.12, 0.14);
        const b = along(d, side * (j.width / 2 - 0.18));
        m.compose(new THREE.Vector3(b.x, h - 0.17, b.z), q, new THREE.Vector3(1, 1, 1));
        beam.applyMatrix4(m);
        posts.push(beam);
      }
    }
    for (let d = j.shore - 0.4; d <= j.end; d += 1.5) {
      for (const side of [-1, 1]) {
        const p = along(Math.min(d, j.end - 0.15), side * (j.width / 2 - 0.05));
        const top = (jettyHeightLocal(j, along(Math.min(d, j.end - 0.15)).x, along(Math.min(d, j.end - 0.15)).z) ?? 0.5) + (d + 1.5 > j.end ? 0.35 : 0);
        const geo = new THREE.CylinderGeometry(0.1, 0.12, top + 2.6, 5);
        geo.translate(p.x, (top - 2.6) / 2, p.z);
        posts.push(geo);
      }
    }
    const add = (list: THREE.BufferGeometry[], color: THREE.ColorRepresentation) => {
      if (!list.length) return;
      const mesh = new THREE.Mesh(mergeGeometries(list), mat(color));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    };
    add(light, PALETTE.wood);
    add(dark, '#a97a50');
    add(posts, PALETTE.woodDark);
    return g;
  }

  private makeFlowers(): THREE.InstancedMesh {
    const rand = rng(Math.floor(this.island.seed * 541) + 3);
    const count = Math.round(this.island.radius * 5);
    const geo = new THREE.OctahedronGeometry(0.13, 0);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 }), count);
    const qualityColors = this.island.home
      ? ['#ffd27a', '#f6f1e7', '#f2a2b2']
      : this.island.qualities.map((q) => qualityDef(q).color).concat('#f6f1e7');
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = 2.4 + rand() * (plateauRadius(this.island, a) * 0.92 - 2.4);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      // Flowers under the jetty or wardrobe are tucked out of sight.
      const y = (islandHeightLocal(this.island, x, z) ?? 1) + (this.underProps(x, z) ? -0.4 : 0.1);
      this.flowerSpots.push({ x, y, z });
      m.makeTranslation(x, y, z);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(qualityColors[i % qualityColors.length]));
    }
    mesh.count = 0;
    return mesh;
  }

  private makeBeacon(): { group: THREE.Group; crystal: THREE.Mesh; crystalMat: THREE.MeshStandardMaterial } {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 0.4, 6), mat(PALETTE.rock));
    base.position.y = 1.35;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 1.6, 6), mat('#cfc6b6'));
    pillar.position.y = 2.3;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.35, 0.25, 6), mat(PALETTE.rock));
    cap.position.y = 3.15;
    for (const m of [base, pillar, cap]) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    const color = this.island.qualities[0] ? qualityDef(this.island.qualities[0]).color : '#ffd27a';
    const crystalMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, flatShading: true });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crystalMat);
    crystal.scale.y = 1.5;
    crystal.position.y = 3.35;
    crystal.castShadow = true;
    g.add(base, pillar, cap, crystal);
    return { group: g, crystal, crystalMat };
  }

  /** Home's well holds the free Ora. One floating orb per whole free Ora. */
  private makeWell(): { group: THREE.Group; crystal: THREE.Mesh; crystalMat: THREE.MeshStandardMaterial } {
    const g = new THREE.Group();
    g.position.y = 1.2;
    const stoneGeo = new THREE.DodecahedronGeometry(0.42, 0);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const s = new THREE.Mesh(stoneGeo, mat(i % 2 ? PALETTE.rock : '#b9ae9c'));
      s.position.set(Math.cos(a) * 1.3, 0.25, Math.sin(a) * 1.3);
      s.scale.set(1, 0.9, 0.8);
      s.rotation.y = -a;
      s.castShadow = true;
      g.add(s);
    }
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#ffc95c',
      emissive: '#ffab2e',
      emissiveIntensity: 0.45,
      flatShading: true,
      transparent: true,
      opacity: 0.92,
    });
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.12, 10), crystalMat);
    pool.position.y = 0.32;
    g.add(pool);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), crystalMat);
    crystal.position.y = 1.0;
    g.add(crystal);
    const orbGeo = new THREE.IcosahedronGeometry(0.17, 1);
    const orbMat = new THREE.MeshStandardMaterial({ color: '#ffb52e', emissive: '#ff9f1a', emissiveIntensity: 0.55, flatShading: true });
    for (let i = 0; i < 16; i++) {
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.visible = false;
      this.orbs.push(orb);
      g.add(orb);
    }
    return { group: g, crystal, crystalMat };
  }

  private setOrbs(n: number): void {
    const show = Math.min(this.orbs.length, Math.floor(n + 1e-6));
    this.orbs.forEach((o, i) => (o.visible = i < show));
  }

  /** A small pole beside each labelled build, with one coloured pennant per label. */
  private syncPennants(tags: Tag[]): void {
    const colorOf = new Map(tags.map((t) => [t.id, t.color]));
    const seen = new Set<string>();
    for (const build of this.island.builds) {
      const colors = build.tags.map((id) => colorOf.get(id)).filter((c): c is string => !!c);
      if (!colors.length) continue;
      seen.add(build.id);
      const key = `${colors.join(',')}|${build.x},${build.z},${build.rot}`;
      const existing = this.pennants.get(build.id);
      if (existing?.key === key) continue;
      if (existing) this.buildsGroup.remove(existing.group);
      const g = new THREE.Group();
      const r = formDef(build.form).radius + 0.3;
      const px = build.x + Math.cos(build.rot) * r;
      const pz = build.z - Math.sin(build.rot) * r;
      g.position.set(px, (islandHeightLocal(this.island, px, pz) ?? 1.2) - 0.02, pz);
      const pole = new THREE.Mesh(poleGeo, mat(PALETTE.woodDark));
      pole.position.y = 0.9;
      pole.castShadow = true;
      const finial = new THREE.Mesh(finialGeo, mat('#e8c26a'));
      finial.position.y = 1.85;
      g.add(pole, finial);
      const flags = colors.map((c, i) => {
        const f = new THREE.Mesh(flagGeo, flagMat(c));
        f.position.set(0.03, 1.76 - i * 0.42, 0);
        f.castShadow = true;
        g.add(f);
        return f;
      });
      this.buildsGroup.add(g);
      this.pennants.set(build.id, { group: g, key, flags });
    }
    for (const [id, p] of this.pennants) {
      if (!seen.has(id)) {
        this.buildsGroup.remove(p.group);
        this.pennants.delete(id);
      }
    }
  }

  /** Redraw the floating name, e.g. once the web font has loaded. */
  refreshLabel(): void {
    const [name, sub] = this.labelKey.split('|');
    this.labelKey = '';
    if (name !== undefined) this.updateLabel(name, sub ?? '');
  }

  private updateLabel(name: string, sub: string): void {
    const key = `${name}|${sub}`;
    if (key === this.labelKey) return;
    this.labelKey = key;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 58px Nunito, "Trebuchet MS", sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(30, 52, 56, 0.55)';
    ctx.fillStyle = '#ffffff';
    const title = name.length > 22 ? name.slice(0, 21) + '…' : name;
    ctx.strokeText(title, 256, 58);
    ctx.fillText(title, 256, 58);
    ctx.font = '700 36px Nunito, "Trebuchet MS", sans-serif';
    ctx.lineWidth = 8;
    ctx.fillStyle = '#ffe3a3';
    ctx.strokeText(sub, 256, 118);
    ctx.fillText(sub, 256, 118);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const material = this.label.material as THREE.SpriteMaterial;
    material.map?.dispose();
    material.map = tex;
    material.needsUpdate = true;
    this.label.scale.set(6.4, 2, 1);
  }

  private syncBuilds(tags: Tag[]): void {
    const seen = new Set<string>();
    // Milestone ribbons follow the island's qualities, so they are remade if those change.
    const colors = this.island.qualities.map((q) => qualityDef(q).color);
    const colorKey = colors.join(',');
    for (const build of this.island.builds) {
      seen.add(build.id);
      let entry = this.buildMeshes.get(build.id);
      if (entry && build.milestone && entry.colorKey !== colorKey) {
        this.buildsGroup.remove(entry.mesh.group);
        this.buildMeshes.delete(build.id);
        entry = undefined;
      }
      if (!entry) {
        const mesh = makeBuildMesh(build.form, colors);
        const h = islandHeightLocal(this.island, build.x, build.z) ?? 1.2;
        mesh.group.position.set(build.x, h - 0.03, build.z);
        mesh.group.rotation.y = build.rot;
        if (build.gift) mesh.group.add(giftShell(formDef(build.form).radius));
        this.buildsGroup.add(mesh.group);
        entry = { mesh, awake: true, colorKey };
        this.buildMeshes.set(build.id, entry);
      }
      const awake = isBuildAwake(this.island, build);
      if (awake !== entry.awake) {
        setDormant(entry.mesh.group, !awake);
        entry.awake = awake;
      }
    }
    for (const [id, entry] of this.buildMeshes) {
      if (!seen.has(id)) {
        this.buildsGroup.remove(entry.mesh.group);
        this.buildMeshes.delete(id);
      }
    }
    this.syncPennants(tags);
    // Trees make room for builds.
    for (const tree of this.trees) {
      tree.group.visible = !this.island.builds.some((b) => Math.hypot(b.x - tree.lx, b.z - tree.lz) < formDef(b.form).radius + 1.1);
    }
  }
}

/** A small wooden wardrobe with a hanging rail, where the player changes clothes. */
function makeWardrobe(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.9, 0.7), mat(PALETTE.wood));
  body.position.y = 0.95;
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 0.82), mat(PALETTE.woodDark));
  top.position.y = 1.97;
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.6, 0.05), mat('#c99a66'));
  doorL.position.set(-0.29, 1.0, 0.36);
  const doorR = doorL.clone();
  doorR.position.x = 0.29;
  const knobL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), mat('#e8c26a'));
  knobL.position.set(-0.07, 1.0, 0.4);
  const knobR = knobL.clone();
  knobR.position.x = 0.07;
  // A scarf hanging over one door, so it reads as clothes.
  const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.7, 0.04), mat('#3f8f8a'));
  scarf.position.set(0.45, 1.35, 0.4);
  scarf.rotation.z = 0.08;
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.18, 7), mat('#d9714e'));
  hat.position.set(-0.3, 2.13, 0.05);
  for (const m of [body, top, doorL, doorR, hat]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  g.add(body, top, doorL, doorR, knobL, knobR, scarf, hat);
  return g;
}

/**
 * Polar-grid terrain, non-indexed so every face is flat and has its own
 * colour. Face kinds: 0 grass, 1 grassy sand, 2 sand, 3 rock skirt.
 */
function buildTerrain(island: Island): { geometry: THREE.BufferGeometry; kinds: Uint8Array; shade: Float32Array; depth: Float32Array } {
  const rand = rng(Math.floor(island.seed * 1231) + 7);
  const rings: THREE.Vector3[][] = [];
  const centreY = islandHeightLocal(island, 0, 0) ?? 1.2;
  for (let k = 1; k <= RINGS + 1; k++) {
    const ring: THREE.Vector3[] = [];
    for (let s = 0; s < SEGMENTS; s++) {
      const jitter = k <= RINGS && k > 1 ? (rand() - 0.5) * 0.35 : 0;
      const angle = ((s + jitter) / SEGMENTS) * Math.PI * 2;
      const shore = shoreRadius(island, angle);
      if (k === RINGS + 1) {
        const r = shore * 1.12;
        ring.push(new THREE.Vector3(Math.cos(angle) * r, SKIRT_DEPTH, Math.sin(angle) * r));
      } else {
        const f = k / RINGS;
        const r = shore * Math.min(1, f + (k < RINGS ? (rand() - 0.5) * 0.02 : 0));
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        const y = islandHeightLocal(island, x, z) ?? -0.7;
        ring.push(new THREE.Vector3(x, y, z));
      }
    }
    rings.push(ring);
  }
  const positions: number[] = [];
  const kinds: number[] = [];
  const shade: number[] = [];
  const depth: number[] = [];
  const centre = new THREE.Vector3(0, centreY, 0);
  const pushFace = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, skirt: boolean) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    const avg = (a.y + b.y + c.y) / 3;
    let kind = 0;
    if (skirt || avg < -1.2) kind = 3;
    else if (avg < 0.35) kind = 2;
    else if (avg < 0.95) kind = 1;
    kinds.push(kind);
    shade.push(rand());
    depth.push(avg);
  };
  for (let s = 0; s < SEGMENTS; s++) {
    const n = (s + 1) % SEGMENTS;
    pushFace(centre, rings[0][n], rings[0][s], false);
  }
  for (let k = 0; k < rings.length - 1; k++) {
    const skirt = k === rings.length - 2;
    for (let s = 0; s < SEGMENTS; s++) {
      const n = (s + 1) % SEGMENTS;
      const a = rings[k][s];
      const b = rings[k][n];
      const c = rings[k + 1][s];
      const d = rings[k + 1][n];
      pushFace(a, b, c, skirt);
      pushFace(b, d, c, skirt);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3));
  geometry.computeVertexNormals();
  return { geometry, kinds: Uint8Array.from(kinds), shade: Float32Array.from(shade), depth: Float32Array.from(depth) };
}

/** A small spiral shell beside a build the hermit crab gave. */
function giftShell(radius: number): THREE.Group {
  const g = new THREE.Group();
  const sizes: [number, number, number][] = [
    [0.13, 0.08, 0],
    [0.09, 0.17, 0.03],
    [0.055, 0.23, 0.05],
  ];
  sizes.forEach(([r, y, x], i) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(i % 2 ? '#fbe8c8' : '#f4c7a1'));
    m.position.set(x, y, 0);
    m.castShadow = true;
    g.add(m);
  });
  g.position.set(radius + 0.25, 0, radius * 0.4);
  g.rotation.y = 0.6;
  return g;
}
