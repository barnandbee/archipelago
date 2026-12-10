import * as THREE from 'three';
import type { Point } from '../core/route';
import { mat } from './palette';

/** A small wooden rowboat: low, open, with oars and no mast, so it never looks like the Boat build. */
export interface Rowboat {
  group: THREE.Group;
  /** rowing: 0 resting, 1 rowing hard. */
  animate(t: number, rowing: number): void;
}

const HULL = '#9a6b47';
const INSIDE = '#6e4a30';
const SEAT = '#c9a06a';
const STRIPE = '#f3ede0';

function hullShape(scale = 1): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-0.55 * scale, -1.05 * scale);
  s.lineTo(0.55 * scale, -1.05 * scale);
  s.quadraticCurveTo(0.68 * scale, 0.3 * scale, 0, 1.25 * scale);
  s.quadraticCurveTo(-0.68 * scale, 0.3 * scale, -0.55 * scale, -1.05 * scale);
  return s;
}

function slab(shape: THREE.Shape, depth: number): THREE.ExtrudeGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
  // Shape is drawn in x/y with the bow at +y; lay it flat with the bow at +z.
  g.rotateX(-Math.PI / 2);
  g.rotateY(Math.PI);
  return g;
}

export function makeRowboat(): Rowboat {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(slab(hullShape(), 0.4), mat(HULL));
  hull.castShadow = true;
  hull.receiveShadow = true;
  const stripe = new THREE.Mesh(slab(hullShape(1.025), 0.06), mat(STRIPE));
  stripe.position.y = 0.3;
  const inside = new THREE.Mesh(slab(hullShape(0.82), 0.05), mat(INSIDE));
  inside.position.y = 0.36;
  group.add(hull, stripe, inside);
  for (const z of [0.35, -0.55]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.06, 0.22), mat(SEAT));
    seat.position.set(0, 0.4, z);
    seat.castShadow = true;
    group.add(seat);
  }

  const oars: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.56, 0.46, 0.05);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 5), mat(SEAT));
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = side * 0.75;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.15), mat(HULL));
    blade.position.x = side * 1.62;
    pivot.add(shaft, blade);
    pivot.userData.side = side;
    oars.push(pivot);
    group.add(pivot);
  }

  return {
    group,
    animate(t, rowing) {
      for (const pivot of oars) {
        const side = pivot.userData.side as number;
        const phase = t * 4.2;
        // At rest the oars lie along the boat; rowing sweeps them in a loop.
        const restYaw = side * 1.25;
        const sweep = Math.sin(phase) * 0.55;
        pivot.rotation.y = restYaw * (1 - rowing) + side * sweep * rowing;
        pivot.rotation.z = side * (0.18 + Math.cos(phase) * 0.14 * rowing) * (0.4 + 0.6 * rowing);
      }
    },
  };
}

/** Convert a heading (angle in the x/z plane) to the y-rotation that points a boat's bow along it. */
export function headingToYaw(heading: number): number {
  return Math.PI / 2 - heading;
}

/** One trip in the rowboat along a smoothed path. */
export class BoatRide {
  readonly curve: THREE.CatmullRomCurve3;
  readonly duration: number;
  t = 0;
  private heading: number;

  /** startHeading: where the moored boat's bow points when the trip begins. */
  constructor(points: Point[], readonly fromId: string, readonly toId: string, startHeading: number) {
    this.heading = startHeading;
    this.curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(p.x, 0, p.z)),
      false,
      'centripetal',
    );
    const length = this.curve.getLength();
    this.duration = Math.min(10, Math.max(3.5, length / 11));
  }

  get done(): boolean {
    return this.t >= this.duration;
  }

  /** Advance and return where the boat is, which way it faces, and how hard it is rowing. */
  step(dt: number): { x: number; z: number; heading: number; rowing: number } {
    this.t = Math.min(this.duration, this.t + dt);
    const u = this.t / this.duration;
    // Ease in and out so it pulls away and glides in.
    const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    const p = this.curve.getPointAt(e);
    const tan = this.curve.getTangentAt(Math.min(0.999, Math.max(0.001, e)));
    // The boat backs out bow-first towards land, then turns to follow the path.
    const target = Math.atan2(tan.z, tan.x);
    const diff = Math.atan2(Math.sin(target - this.heading), Math.cos(target - this.heading));
    this.heading += diff * Math.min(1, dt * 2.4);
    const rowing = Math.min(1, Math.min(u, 1 - u) * 8);
    return { x: p.x, z: p.z, heading: this.heading, rowing };
  }
}
