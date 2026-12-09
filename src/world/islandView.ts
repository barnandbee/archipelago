import * as THREE from 'three';
import { formDef } from '../core/forms';
import { qualityDef } from '../core/qualities';
import { rng } from '../core/random';
import { isBuildAwake } from '../core/rules';
import { islandHeightLocal, plateauRadius, shoreRadius } from '../core/terrain';
import type { Island } from '../core/types';
import { makeBuildMesh, setDormant, type BuildMesh } from './builds';
import { mat, PALETTE } from './palette';

const SEABED = new THREE.Color('#3f8f9c');
const RINGS = 15;
const SEGMENTS = 56;
const SKIRT_DEPTH = -6;

interface Tree {
  group: THREE.Group;
  foliage: THREE.Mesh[];
  lx: number;
  lz: number;
  pine: boolean;
}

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
  private buildMeshes = new Map<string, { mesh: BuildMesh; awake: boolean }>();
  private vitality = -1;
  /** Animated rise from the sea for newly raised islands. */
  riseOffset = 0;

  constructor(private island: Island, rising: boolean) {
    this.id = island.id;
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
  sync(island: Island, vitality: number, labelText: string, freeOrbs = 0): void {
    this.island = island;
    if (Math.abs(vitality - this.vitality) > 0.001) {
      this.vitality = vitality;
      this.applyVitality(vitality);
    }
    this.syncBuilds();
    this.updateLabel(island.name, labelText);
    if (island.home) this.setOrbs(freeOrbs);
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
    if (this.riseOffset < 0) {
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
    return out;
  }

  // ------------------------------------------------------------ pieces

  private applyVitality(v: number): void {
    const colors = this.terrain.geometry.getAttribute('color') as THREE.BufferAttribute;
    const grass = PALETTE.grassDormant.clone().lerp(PALETTE.grassLush, v);
    const c = new THREE.Color();
    for (let f = 0; f < this.faceKinds.length; f++) {
      const kind = this.faceKinds[f];
      const shade = this.faceShade[f];
      if (kind === 0) c.copy(grass);
      else if (kind === 1) c.copy(PALETTE.sand).lerp(grass, 0.25 * v);
      else if (kind === 2) c.copy(PALETTE.sand);
      else c.copy(PALETTE.rock).lerp(PALETTE.rockDark, shade);
      if (kind !== 3) c.multiplyScalar(0.94 + shade * 0.1);
      // Below the waterline, fade toward the sea so island sides read as a seabed.
      const depth = this.faceDepth[f];
      if (depth < -0.1) c.lerp(SEABED, Math.min(0.9, (-depth - 0.1) / 2.2));
      for (let k = 0; k < 3; k++) colors.setXYZ(f * 3 + k, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;

    for (const tree of this.trees) {
      const lush = tree.pine ? PALETTE.pineLush : PALETTE.roundLush;
      const col = PALETTE.foliageDormant.clone().lerp(lush, v);
      for (const f of tree.foliage) (f.material as THREE.MeshStandardMaterial).color.copy(col);
      tree.group.scale.setScalar(0.78 + 0.22 * v);
    }

    const count = Math.round(this.flowerSpots.length * Math.min(1, v * 1.1));
    this.flowers.count = count;
    this.crystalMat.emissiveIntensity = 0.15 + v * 1.1;
  }

  private placeTrees(): void {
    const rand = rng(Math.floor(this.island.seed * 977) + 11);
    const target = Math.round(this.island.radius * this.island.radius * 0.13);
    const spots: { lx: number; lz: number }[] = [];
    for (let attempt = 0; attempt < 200 && spots.length < target; attempt++) {
      const a = rand() * Math.PI * 2;
      const r = 3.4 + rand() * (plateauRadius(this.island, a) * 0.88 - 3.4);
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      if (spots.some((s) => Math.hypot(s.lx - lx, s.lz - lz) < 2.1)) continue;
      if (this.island.home && Math.abs(lx) < 2.6 && lz > 0) continue;
      spots.push({ lx, lz });
    }
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 1, 5);
    for (const { lx, lz } of spots) {
      const pine = rand() < 0.45;
      const group = new THREE.Group();
      const h = islandHeightLocal(this.island, lx, lz) ?? 1;
      group.position.set(lx, h - 0.05, lz);
      const trunk = new THREE.Mesh(trunkGeo, mat(PALETTE.trunk));
      trunk.castShadow = true;
      const height = 0.9 + rand() * 0.5;
      trunk.scale.y = height;
      trunk.position.y = height / 2;
      group.add(trunk);
      const foliage: THREE.Mesh[] = [];
      const fmat = new THREE.MeshStandardMaterial({ color: PALETTE.roundLush, flatShading: true, roughness: 0.9 });
      if (pine) {
        for (let k = 0; k < 3; k++) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95 - k * 0.22, 1.1, 6), fmat);
          cone.position.y = height + 0.35 + k * 0.6;
          cone.castShadow = true;
          foliage.push(cone);
          group.add(cone);
        }
      } else {
        const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95 + rand() * 0.3, 0), fmat);
        blob.position.y = height + 0.7;
        blob.rotation.set(rand(), rand(), rand());
        blob.castShadow = true;
        foliage.push(blob);
        group.add(blob);
      }
      group.rotation.y = rand() * Math.PI * 2;
      this.trees.push({ group, foliage, lx, lz, pine });
      this.group.add(group);
    }
  }

  private addRocks(): void {
    const rand = rng(Math.floor(this.island.seed * 331) + 5);
    const geo = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 6; i++) {
      const a = rand() * Math.PI * 2;
      const r = shoreRadius(this.island, a) * (0.86 + rand() * 0.1);
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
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
      const y = (islandHeightLocal(this.island, x, z) ?? 1) + 0.1;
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

  private syncBuilds(): void {
    const seen = new Set<string>();
    for (const build of this.island.builds) {
      seen.add(build.id);
      let entry = this.buildMeshes.get(build.id);
      if (!entry) {
        const mesh = makeBuildMesh(build.form);
        const h = islandHeightLocal(this.island, build.x, build.z) ?? 1.2;
        mesh.group.position.set(build.x, h - 0.03, build.z);
        mesh.group.rotation.y = build.rot;
        this.buildsGroup.add(mesh.group);
        entry = { mesh, awake: true };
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
    // Trees make room for builds.
    for (const tree of this.trees) {
      tree.group.visible = !this.island.builds.some((b) => Math.hypot(b.x - tree.lx, b.z - tree.lz) < formDef(b.form).radius + 1.1);
    }
  }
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
