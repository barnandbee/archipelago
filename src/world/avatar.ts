import * as THREE from 'three';
import type { Appearance } from '../core/types';
import { mat } from './palette';

/** The player's figure, built from their chosen appearance. Feet at y = 0, facing +z. */
export interface Avatar {
  group: THREE.Group;
  /** Pivots at the hips and shoulders, for walking. Empty for the cloak. */
  legs: THREE.Object3D[];
  arms: THREE.Object3D[];
}

const TROUSERS = '#3d4250';
const SHOES = '#2a2522';
const SHIRT = '#f3ede0';

function mesh(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, emissive = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat(color, { emissive }));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** A second colour for scarves and hats that stands out from the outfit. */
function accent(outfit: string, kind: 'scarf' | 'hat'): string {
  if (kind === 'scarf') return outfit === '#3f8f8a' ? '#e2a03f' : '#3f8f8a';
  return outfit === '#c4607a' ? '#3f8f8a' : '#c4607a';
}

function limb(color: string, x: number, y: number, length: number, width: number, end?: { color: string; geo: THREE.BufferGeometry }): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  pivot.add(mesh(new THREE.BoxGeometry(width, length, width * 1.08), color, 0, -length / 2, 0));
  if (end) pivot.add(mesh(end.geo, end.color, 0, -length - 0.02, 0.03));
  return pivot;
}

export function makeAvatar(a: Appearance): Avatar {
  const group = new THREE.Group();
  const legs: THREE.Object3D[] = [];
  const arms: THREE.Object3D[] = [];
  const shoe = { color: SHOES, geo: new THREE.BoxGeometry(0.17, 0.09, 0.25) };
  const hand = (skin: string) => ({ color: skin, geo: new THREE.IcosahedronGeometry(0.065, 0) });

  // ---------------------------------------------------------- clothes
  if (a.outfit === 'cloak') {
    group.add(mesh(new THREE.ConeGeometry(0.44, 1.05, 7), a.outfitColor, 0, 0.52));
    const hem = new THREE.Color(a.outfitColor).multiplyScalar(0.82);
    group.add(mesh(new THREE.CylinderGeometry(0.45, 0.47, 0.1, 7), hem, 0, 0.05));
  } else {
    const legColor = a.outfit === 'overalls' ? a.outfitColor : TROUSERS;
    for (const side of [-1, 1]) {
      const leg = limb(legColor, side * 0.11, 0.52, 0.44, 0.15, shoe);
      legs.push(leg);
      group.add(leg);
    }
    const sleeve = a.outfit === 'overalls' ? SHIRT : a.outfitColor;
    for (const side of [-1, 1]) {
      const arm = limb(sleeve, side * 0.34, 0.97, 0.42, 0.12, hand(a.skin));
      arm.rotation.z = side * 0.08;
      arms.push(arm);
      group.add(arm);
    }
    if (a.outfit === 'jacket') {
      group.add(mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.52, 7), a.outfitColor, 0, 0.76));
      group.add(mesh(new THREE.BoxGeometry(0.1, 0.42, 0.03), SHIRT, 0, 0.8, 0.285));
      group.add(mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.1, 7), new THREE.Color(a.outfitColor).multiplyScalar(0.8), 0, 1.0));
    } else if (a.outfit === 'overalls') {
      group.add(mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.34, 7), SHIRT, 0, 0.85));
      group.add(mesh(new THREE.CylinderGeometry(0.3, 0.31, 0.24, 7), a.outfitColor, 0, 0.6));
      group.add(mesh(new THREE.BoxGeometry(0.34, 0.28, 0.06), a.outfitColor, 0, 0.8, 0.26));
      for (const side of [-1, 1]) {
        const strap = mesh(new THREE.BoxGeometry(0.06, 0.34, 0.04), a.outfitColor, side * 0.13, 0.9, 0.2);
        strap.rotation.x = -0.35;
        group.add(strap);
      }
    } else {
      const body = mesh(new THREE.IcosahedronGeometry(0.36, 0), a.outfitColor, 0, 0.8);
      body.scale.set(0.95, 0.82, 0.82);
      group.add(body);
      group.add(mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.1, 7), new THREE.Color(a.outfitColor).multiplyScalar(0.82), 0, 0.56));
      group.add(mesh(new THREE.TorusGeometry(0.14, 0.05, 4, 8), new THREE.Color(a.outfitColor).multiplyScalar(0.82), 0, 1.03).rotateX(Math.PI / 2));
    }
  }

  // ---------------------------------------------------------- head
  group.add(mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 6), a.skin, 0, 1.0));
  group.add(mesh(new THREE.IcosahedronGeometry(0.27, 1), a.skin, 0, 1.18));
  const eyeGeo = new THREE.SphereGeometry(0.035, 6, 4);
  group.add(mesh(eyeGeo, '#2a2522', -0.09, 1.2, 0.24), mesh(eyeGeo, '#2a2522', 0.09, 1.2, 0.24));

  // ---------------------------------------------------------- hair
  const cap = (scale: [number, number, number], y: number, z: number, r = 0.285) => {
    const m = mesh(new THREE.IcosahedronGeometry(r, 1), a.hairColor, 0, y, z);
    m.scale.set(...scale);
    return m;
  };
  if (a.hair === 'short') {
    group.add(cap([1, 0.85, 0.95], 1.25, -0.05));
  } else if (a.hair === 'shaved') {
    group.add(cap([1.0, 0.78, 0.98], 1.22, -0.03, 0.276));
  } else if (a.hair === 'bob') {
    group.add(cap([1.04, 0.85, 0.98], 1.25, -0.04));
    group.add(mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.36, 9, 1, false, 0.95, Math.PI * 2 - 1.9), a.hairColor, 0, 1.1, -0.02));
  } else if (a.hair === 'bun') {
    group.add(cap([1, 0.85, 0.95], 1.25, -0.05));
    group.add(mesh(new THREE.IcosahedronGeometry(0.14, 0), a.hairColor, 0, 1.5, -0.13));
  } else {
    group.add(cap([1, 0.8, 0.95], 1.24, -0.05));
    const puff = new THREE.IcosahedronGeometry(0.13, 0);
    const spots: [number, number, number][] = [
      [0, 1.47, 0.02],
      [-0.17, 1.4, 0.04],
      [0.17, 1.4, 0.04],
      [-0.24, 1.25, -0.08],
      [0.24, 1.25, -0.08],
      [0, 1.4, -0.2],
      [-0.15, 1.2, -0.22],
      [0.15, 1.2, -0.22],
    ];
    for (const [x, y, z] of spots) group.add(mesh(puff, a.hairColor, x, y, z));
  }

  // ---------------------------------------------------------- accessory
  if (a.accessory === 'scarf') {
    const c = accent(a.outfitColor, 'scarf');
    const ring = mesh(new THREE.TorusGeometry(0.21, 0.08, 5, 9), c, 0, 0.97);
    ring.rotation.x = Math.PI / 2;
    const tail = mesh(new THREE.BoxGeometry(0.12, 0.38, 0.05), c, 0.12, 0.8, -0.24);
    tail.rotation.z = 0.2;
    group.add(ring, tail);
  } else if (a.accessory === 'hat') {
    const c = accent(a.outfitColor, 'hat');
    const top = mesh(new THREE.IcosahedronGeometry(0.3, 1), c, 0, 1.36, -0.03);
    top.scale.set(1, 0.68, 1);
    const brim = mesh(new THREE.TorusGeometry(0.27, 0.06, 5, 10), c, 0, 1.29, -0.02);
    brim.rotation.x = Math.PI / 2;
    group.add(top, brim, mesh(new THREE.IcosahedronGeometry(0.07, 0), '#f3ede0', 0, 1.58, -0.03));
  } else if (a.accessory === 'glasses') {
    const ringGeo = new THREE.TorusGeometry(0.065, 0.016, 4, 10);
    group.add(mesh(ringGeo, '#2a2522', -0.09, 1.2, 0.262), mesh(ringGeo, '#2a2522', 0.09, 1.2, 0.262));
    group.add(mesh(new THREE.BoxGeometry(0.06, 0.016, 0.016), '#2a2522', 0, 1.21, 0.27));
  } else if (a.accessory === 'pack') {
    group.add(mesh(new THREE.BoxGeometry(0.36, 0.42, 0.2), '#c99a4b', 0, 0.74, a.outfit === 'cloak' ? -0.3 : -0.36));
    group.add(mesh(new THREE.OctahedronGeometry(0.08), '#ffd27a', 0.22, 0.62, a.outfit === 'cloak' ? -0.38 : -0.44, 1));
  } else if (a.accessory === 'tricorne') {
    // A three-cornered hat with gold trim, one corner to the front.
    const brim = mesh(new THREE.CylinderGeometry(0.43, 0.39, 0.13, 3), '#2f2a3a', 0, 1.44, -0.02);
    const trim = mesh(new THREE.CylinderGeometry(0.455, 0.455, 0.035, 3), '#e2b24a', 0, 1.385, -0.02);
    const crown = mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.2, 8), '#2f2a3a', 0, 1.56, -0.04);
    crown.scale.set(1, 1, 0.92);
    group.add(trim, brim, crown, mesh(new THREE.IcosahedronGeometry(0.05, 0), '#e2b24a', 0, 1.46, 0.36));
  } else if (a.accessory === 'sunglasses') {
    const lens = new THREE.CylinderGeometry(0.078, 0.07, 0.025, 10).rotateX(Math.PI / 2);
    const tint = '#1d2733';
    group.add(mesh(lens, tint, -0.095, 1.205, 0.265), mesh(lens, tint, 0.095, 1.205, 0.265));
    group.add(mesh(new THREE.BoxGeometry(0.07, 0.02, 0.02), tint, 0, 1.225, 0.275));
    for (const side of [-1, 1]) group.add(mesh(new THREE.BoxGeometry(0.02, 0.02, 0.26), tint, side * 0.2, 1.22, 0.14));
    // A glint on one lens.
    group.add(mesh(new THREE.BoxGeometry(0.03, 0.012, 0.005), '#ffffff', -0.115, 1.235, 0.28, 0.6));
  } else if (a.accessory === 'medallion') {
    // A gold medallion on a chain. The cloak slopes, so it hangs a little further out there.
    const cloak = a.outfit === 'cloak';
    const chain = mesh(new THREE.TorusGeometry(0.17, 0.014, 4, 16), '#d9a63a', 0, 0.95, 0.06);
    chain.rotation.x = Math.PI / 2 - 0.6;
    const disc = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 10).rotateX(Math.PI / 2), '#f2c14e', 0, cloak ? 0.8 : 0.84, cloak ? 0.16 : 0.31, 0.15);
    if (cloak) disc.rotation.x = -0.4;
    group.add(chain, disc, mesh(new THREE.OctahedronGeometry(0.035), '#e2574c', 0, disc.position.y, disc.position.z + 0.025, 0.3));
  }

  return { group, legs, arms };
}
