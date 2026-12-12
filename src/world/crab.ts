import * as THREE from 'three';
import { mat } from './palette';

const SHELL = ['#f4c7a1', '#fbe8c8', '#e9a07e'];
const BODY = '#e0673f';
const BODY_DARK = '#b84c2c';

export interface CrabModel {
  group: THREE.Group;
  /** Turned by the scuttle. */
  legs: THREE.Object3D[];
  claws: THREE.Object3D[];
  /** The glinting thing it carries, which bobs above its shell. */
  glint: THREE.Object3D;
  body: THREE.Object3D;
}

function part(geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, emissive = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat(color, { emissive }));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** A small low-poly hermit crab in a spiral shell, facing +z, feet at y = 0. */
export function makeCrab(): CrabModel {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  // Body, peeping out of the front of the shell.
  const torso = part(new THREE.IcosahedronGeometry(0.2, 0), BODY, 0, 0.2, 0.12);
  torso.scale.set(1.25, 0.7, 1);
  body.add(torso);

  // A spiral shell: a few stones of shell, each smaller and higher, turning as they go.
  const whorls: [number, number, number, number][] = [
    [0.33, 0, 0.36, -0.14],
    [0.25, 0.07, 0.6, -0.12],
    [0.17, 0.1, 0.78, -0.06],
    [0.1, 0.08, 0.91, -0.01],
  ];
  whorls.forEach(([r, x, y, z], i) => {
    const w = part(new THREE.IcosahedronGeometry(r, 1), SHELL[i % SHELL.length], x, y, z);
    w.scale.set(1, 0.85, 1);
    w.rotation.set(0.3 * i, 0.9 * i, 0);
    body.add(w);
  });
  // The shell's mouth, a darker ring where the crab looks out.
  const mouth = part(new THREE.TorusGeometry(0.2, 0.05, 5, 10), '#d98a68', 0, 0.3, 0.08);
  mouth.rotation.x = 0.2;
  body.add(mouth);

  // Eyes on stalks.
  for (const side of [-1, 1]) {
    const stalk = part(new THREE.CylinderGeometry(0.018, 0.022, 0.2, 5), BODY, side * 0.08, 0.36, 0.26);
    stalk.rotation.z = side * -0.25;
    body.add(stalk, part(new THREE.SphereGeometry(0.045, 6, 4), '#2a2522', side * 0.105, 0.47, 0.27));
  }

  // Claws: one big, one small, as hermit crabs have.
  const claws: THREE.Object3D[] = [];
  for (const [side, size] of [
    [1, 1.25],
    [-1, 0.85],
  ] as const) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.16, 0.18, 0.24);
    const arm = part(new THREE.BoxGeometry(0.06, 0.06, 0.16), BODY_DARK, 0, 0, 0.06);
    const pincer = part(new THREE.IcosahedronGeometry(0.08 * size, 0), BODY, 0, 0.01, 0.17);
    pincer.scale.set(0.9, 0.7, 1.3);
    const tip = part(new THREE.BoxGeometry(0.03, 0.03, 0.1 * size), BODY_DARK, side * -0.03, 0.05, 0.24);
    pivot.add(arm, pincer, tip);
    pivot.rotation.y = side * -0.35;
    claws.push(pivot);
    body.add(pivot);
  }

  // Three legs a side.
  const legs: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.18, 0.14, 0.12 - k * 0.11);
      const leg = part(new THREE.BoxGeometry(0.2, 0.035, 0.035), BODY_DARK, side * 0.1, -0.03, 0);
      leg.rotation.z = side * -0.5;
      pivot.add(leg);
      pivot.rotation.y = side * (k - 1) * 0.35;
      legs.push(pivot);
      group.add(pivot);
    }
  }

  // What it has brought: a small gold glint above the shell, easy to spot from across the water.
  const glint = new THREE.Group();
  glint.position.set(0, 1.35, -0.05);
  glint.add(part(new THREE.OctahedronGeometry(0.11), '#ffd27a', 0, 0, 0, 0.9));
  const light = new THREE.PointLight('#ffe2a0', 2, 4);
  glint.add(light);
  group.add(glint);

  group.scale.setScalar(1.6);
  return { group, legs, claws, glint, body };
}
