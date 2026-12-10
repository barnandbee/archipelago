import * as THREE from 'three';
import { DEFAULT_APPEARANCE } from '../core/appearance';
import type { Appearance } from '../core/types';
import { makeAvatar } from './avatar';
import type { MoveInput } from './input';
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

  private legs: THREE.Object3D[] = [];
  private arms: THREE.Object3D[] = [];
  /** Sitting in the rowboat: no walking, legs forward. */
  seated = false;

  constructor(appearance: Appearance = DEFAULT_APPEARANCE) {
    this.mesh.add(this.body);
    this.setAppearance(appearance);
  }

  /** Rebuild the figure, e.g. after a visit to the wardrobe. */
  setAppearance(a: Appearance): void {
    this.body.clear();
    const avatar = makeAvatar(a);
    this.body.add(avatar.group);
    this.legs = avatar.legs;
    this.arms = avatar.arms;
    this.syncMesh();
  }

  /** Sit in the boat at a point, facing a direction. */
  sit(x: number, y: number, z: number, facing: number): void {
    this.seated = true;
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.facing = facing;
    this.onGround = true;
    this.syncMesh();
  }

  /** Step out of the boat onto solid ground. */
  stand(x: number, z: number, facing: number, world: WorldView): void {
    this.seated = false;
    this.facing = facing;
    this.teleport(x, z, world);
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
        // If the last safe spot has gone (an island was let go), wash up at Home.
        if (!world.groundAt(this.lastSafe.x, this.lastSafe.z)) {
          const g = world.groundAt(0, 4.6);
          this.lastSafe.set(0, (g?.height ?? 1.2) + 0.05, 4.6);
        }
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

    // In the air near stepping stones, steer gently towards the stone ahead so
    // hops land on it more often than not. It only bends the path, never adds speed.
    if (!this.onGround) this.assistJump(dt, world);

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
      if (this.onGround && (ground.kind === 'island' || ground.kind === 'jetty')) {
        this.islandId = ground.islandId;
        if (ground.height > 0.8) this.lastSafe.copy(this.position);
      }
      // After a fall from the stones, you come back on the last stone you stood on.
      if (this.onGround && ground.kind === 'stone' && ground.stone) {
        this.lastSafe.set(ground.stone.x, ground.height + 0.05, ground.stone.z);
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

  private assistJump(dt: number, world: WorldView): void {
    const vx = this.velocity.x;
    const vz = this.velocity.z;
    const speed = Math.hypot(vx, vz);
    const lookX = this.position.x + vx * 0.3;
    const lookZ = this.position.z + vz * 0.3;
    const stone = world.nearestStone(lookX, lookZ, 2.0);
    if (!stone || stone.top > this.position.y + 0.3) return;
    const dx = stone.x - this.position.x;
    const dz = stone.z - this.position.z;
    const d = Math.hypot(dx, dz);
    if (d < stone.radius * 0.4) return;
    if (speed > 1.5) {
      // Only steer towards stones roughly ahead.
      if ((dx * vx + dz * vz) / (d * speed) < 0.35) return;
      const cur = Math.atan2(vz, vx);
      const want = Math.atan2(dz, dx);
      const diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
      const turn = Math.max(-2.8 * dt, Math.min(2.8 * dt, diff));
      this.velocity.x = Math.cos(cur + turn) * speed;
      this.velocity.z = Math.sin(cur + turn) * speed;
    } else if (d < stone.radius + 0.9) {
      // Dropping almost straight down beside a stone: drift onto it.
      this.velocity.x += (dx / d) * 4 * dt;
      this.velocity.z += (dz / d) * 4 * dt;
    }
  }

  private canStand(x: number, z: number, world: WorldView): boolean {
    const g = world.groundAt(x, z);
    if (!g) return true;
    return g.height <= this.position.y + STEP;
  }

  private syncMesh(): void {
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.facing;
    if (this.seated) {
      this.body.position.y = -0.22;
      this.body.rotation.z = 0;
      this.body.scale.set(1, 1, 1);
      for (const leg of this.legs) leg.rotation.x = -1.35;
      this.arms.forEach((arm, i) => (arm.rotation.x = -0.9 + Math.sin(this.walkPhase + i * Math.PI) * 0.1));
      this.mesh.visible = true;
      return;
    }
    const bob = this.onGround ? Math.abs(Math.sin(this.walkPhase)) * 0.07 : 0;
    this.body.position.y = bob;
    this.body.rotation.z = this.onGround ? Math.sin(this.walkPhase) * 0.05 : 0;
    const s = this.squash;
    this.body.scale.set(1 + s * 0.6, 1 - s, 1 + s * 0.6);
    const moving = Math.min(1, Math.hypot(this.velocity.x, this.velocity.z) / WALK);
    const swing = this.onGround ? Math.sin(this.walkPhase) * 0.7 * moving : 0;
    this.legs.forEach((leg, i) => (leg.rotation.x = this.onGround ? (i ? swing : -swing) : -0.45 + i * 0.3));
    this.arms.forEach((arm, i) => (arm.rotation.x = this.onGround ? (i ? -swing : swing) * 0.8 : -0.6));
    this.mesh.visible = this.respawnTimer <= 0 || Math.floor(this.respawnTimer * 10) % 2 === 0;
  }

  /** Rowing animation while seated. */
  row(dt: number, strength: number): void {
    this.walkPhase += dt * 4.2 * strength;
    this.syncMesh();
  }
}
