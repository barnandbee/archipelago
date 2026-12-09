import * as THREE from 'three';
import type { WorldView } from './worldView';

/** Third-person orbit camera that trails the player and stays above ground and water. */
export class FollowCamera {
  yaw = 0.35;
  pitch = 0.42;
  distance = 11;
  private target = new THREE.Vector3();
  private initialised = false;

  constructor(private camera: THREE.PerspectiveCamera) {}

  update(dt: number, focus: THREE.Vector3, orbitDX: number, orbitDY: number, zoom: number, world: WorldView): void {
    this.yaw -= orbitDX * 0.006;
    this.pitch = Math.min(1.25, Math.max(0.08, this.pitch + orbitDY * 0.004));
    this.distance = Math.min(22, Math.max(5, this.distance + zoom * 1.2));

    const goal = focus.clone().add(new THREE.Vector3(0, 1.3, 0));
    if (!this.initialised) {
      this.target.copy(goal);
      this.initialised = true;
    } else {
      this.target.lerp(goal, Math.min(1, dt * 8));
    }
    const cp = Math.cos(this.pitch);
    const pos = new THREE.Vector3(
      this.target.x + Math.sin(this.yaw) * cp * this.distance,
      this.target.y + Math.sin(this.pitch) * this.distance,
      this.target.z + Math.cos(this.yaw) * cp * this.distance,
    );
    const ground = world.groundAt(pos.x, pos.z);
    const floor = Math.max(0.9, (ground?.height ?? 0) + 0.8);
    if (pos.y < floor) pos.y = floor;
    this.camera.position.copy(pos);
    this.camera.lookAt(this.target);
  }

  /** A slow overhead drift used behind the title screen. */
  idle(t: number): void {
    const r = 46;
    this.camera.position.set(Math.cos(t * 0.05) * r, 20, Math.sin(t * 0.05) * r);
    this.camera.lookAt(0, 1, 0);
  }
}
