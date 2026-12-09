import * as THREE from 'three';
import type { MoveInput } from './input';
import { mat } from './palette';
import type { WorldView } from './worldView';

const WALK = 6.2;
const SPRINT = 9.0;
const JUMP = 8.6;
const GRAVITY = 24;
const STEP = 0.45;
const RADIUS = 0.38;
const WATER_LINE = -0.65;

export interface PlayerEvents {
  landed: boolean;
  splashed: boolean;
}

export class Player {
  readonly mesh = new THREE.Group();
  readonly position = new THREE.Vector3(0, 1.2, 4.5);
  readonly velocity = new THREE.Vector3();
  facing = Math.PI;
  onGround = false;
  islandId: string | null = 'home';
  private lastSafe = new THREE.Vector3(0, 1.2, 4.5);
  private coyote = 0;
  private jumpBuffer = 0;
  private walkPhase = 0;
  private squash = 0;
  private respawnTimer = 0;
  private body = new THREE.Group();

  constructor() {
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.44, 1.05, 7), mat('#d9714e'));
    cloak.position.y = 0.52;
    const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.47, 0.1, 7), mat('#b95a3d'));
    hem.position.y = 0.05;
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 1), mat('#f1cfa8'));
    head.position.y = 1.18;
    const hair = new THREE.Mesh(new THREE.IcosahedronGeometry(0.285, 1), mat('#5a3d2b'));
    hair.position.set(0, 1.25, -0.05);
    hair.scale.set(1, 0.85, 0.95);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.08, 5, 9), mat('#3f8f8a'));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.95;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.05), mat('#3f8f8a'));
    tail.position.set(0.12, 0.78, -0.24);
    tail.rotation.z = 0.2;
    const eyeGeo = new THREE.SphereGeometry(0.035, 6, 4);
    const eyeMat = mat('#2a2522');
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.09, 1.2, 0.24);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.09;
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.2), mat('#c99a4b'));
    pack.position.set(0, 0.72, -0.3);
    const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), mat('#ffd27a', { emissive: 1 }));
    lantern.position.set(0.22, 0.62, -0.38);
    for (const m of [cloak, hem, head, hair, scarf, tail, pack]) m.castShadow = true;
    this.body.add(cloak, hem, head, hair, scarf, tail, eyeL, eyeR, pack, lantern);
    this.mesh.add(this.body);
    this.syncMesh();
  }

  get respawning(): boolean {
    return this.respawnTimer > 0;
  }

  /** Put the player somewhere specific, e.g. beside an island's beacon. */
  teleport(x: number, z: number, world: WorldView): void {
    const g = world.groundAt(x, z);
    this.position.set(x, (g?.height ?? 1.2) + 0.05, z);
    this.velocity.set(0, 0, 0);
    this.lastSafe.copy(this.position);
    this.syncMesh();
  }

  update(dt: number, input: MoveInput, cameraYaw: number, world: WorldView): PlayerEvents {
    const events: PlayerEvents = { landed: false, splashed: false };

    if (this.respawnTimer > 0) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.position.copy(this.lastSafe);
        this.velocity.set(0, 0, 0);
      }
      this.syncMesh();
      return events;
    }

    // Desired direction, relative to where the camera looks.
    const fx = -Math.sin(cameraYaw);
    const fz = -Math.cos(cameraYaw);
    const rx = Math.cos(cameraYaw);
    const rz = -Math.sin(cameraYaw);
    let mx = fx * input.z + rx * input.x;
    let mz = fz * input.z + rz * input.x;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    const speed = input.sprint ? SPRINT : WALK;
    const accel = (this.onGround ? 14 : 6) * dt;
    this.velocity.x += (mx * speed - this.velocity.x) * Math.min(1, accel);
    this.velocity.z += (mz * speed - this.velocity.z) * Math.min(1, accel);

    if (len > 0.1) {
      const target = Math.atan2(mx, mz);
      let diff = target - this.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.facing += diff * Math.min(1, dt * 12);
    }

    // Jumping, with a little forgiveness either side of leaving the ground.
    this.coyote = this.onGround ? 0.12 : Math.max(0, this.coyote - dt);
    this.jumpBuffer = input.jumpPressed ? 0.14 : Math.max(0, this.jumpBuffer - dt);
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.velocity.y = JUMP;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.onGround = false;
      this.squash = -0.25;
    }
    this.velocity.y -= GRAVITY * dt;
    if (!input.jump && this.velocity.y > 2) this.velocity.y -= GRAVITY * 1.2 * dt;

    // Horizontal move: blocked by ledges taller than a step, then pushed out of colliders.
    const nx = this.position.x + this.velocity.x * dt;
    const nz = this.position.z + this.velocity.z * dt;
    if (this.canStand(nx, nz, world)) {
      this.position.x = nx;
      this.position.z = nz;
    } else if (this.canStand(nx, this.position.z, world)) {
      this.position.x = nx;
    } else if (this.canStand(this.position.x, nz, world)) {
      this.position.z = nz;
    }
    for (const c of world.colliders()) {
      const dx = this.position.x - c.x;
      const dz = this.position.z - c.z;
      const min = c.r + RADIUS;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        this.position.x = c.x + (dx / d) * min;
        this.position.z = c.z + (dz / d) * min;
      }
    }

    // Vertical move and landing.
    const wasGround = this.onGround;
    this.position.y += this.velocity.y * dt;
    const ground = world.groundAt(this.position.x, this.position.z);
    if (ground) {
      const gap = this.position.y - ground.height;
      const snap = wasGround && this.velocity.y <= 0 && gap > 0 && gap < 0.4;
      if (gap <= 0 || snap) {
        this.position.y = ground.height;
        if (this.velocity.y < -6) this.squash = 0.22;
        if (!wasGround) events.landed = true;
        this.velocity.y = 0;
        this.onGround = true;
      } else {
        this.onGround = false;
      }
      if (this.onGround && ground.kind === 'island') {
        this.islandId = ground.islandId;
        if (ground.height > 0.8) this.lastSafe.copy(this.position);
      }
    } else {
      this.onGround = false;
    }

    if (this.position.y < WATER_LINE) {
      events.splashed = true;
      this.respawnTimer = 0.7;
      this.velocity.set(0, 0, 0);
    }

    // Animation.
    const moving = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.onGround && moving > 0.5) this.walkPhase += dt * moving * 2.2;
    this.squash += (0 - this.squash) * Math.min(1, dt * 10);
    this.syncMesh();
    return events;
  }

  private canStand(x: number, z: number, world: WorldView): boolean {
    const g = world.groundAt(x, z);
    if (!g) return true;
    return g.height <= this.position.y + STEP;
  }

  private syncMesh(): void {
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.facing;
    const bob = this.onGround ? Math.abs(Math.sin(this.walkPhase)) * 0.07 : 0;
    this.body.position.y = bob;
    this.body.rotation.z = this.onGround ? Math.sin(this.walkPhase) * 0.05 : 0;
    const s = this.squash;
    this.body.scale.set(1 + s * 0.6, 1 - s, 1 + s * 0.6);
    this.mesh.visible = this.respawnTimer <= 0 || Math.floor(this.respawnTimer * 10) % 2 === 0;
  }
}
