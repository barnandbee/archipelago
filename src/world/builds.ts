import * as THREE from 'three';
import type { FormId } from '../core/types';
import { DORMANT_MAT, mat, PALETTE } from './palette';

export interface BuildMesh {
  group: THREE.Group;
  animate?: (t: number) => void;
}

type Geo = THREE.BufferGeometry;

function part(geo: Geo, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, emissive = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat(color, { emissive }));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const cyl = (rt: number, rb: number, h: number, seg = 7) => new THREE.CylinderGeometry(rt, rb, h, seg);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

function lighthouse(): BuildMesh {
  const g = new THREE.Group();
  g.add(part(cyl(0.8, 0.9, 0.4, 8), PALETTE.rock, 0, 0.2));
  g.add(part(cyl(0.55, 0.75, 1.3, 8), PALETTE.white, 0, 1.05));
  g.add(part(cyl(0.48, 0.55, 0.7, 8), PALETTE.roof, 0, 2.05));
  g.add(part(cyl(0.42, 0.48, 1.0, 8), PALETTE.white, 0, 2.9));
  g.add(part(cyl(0.62, 0.62, 0.12, 8), PALETTE.metal, 0, 3.46));
  const lamp = part(cyl(0.36, 0.36, 0.55, 8), PALETTE.ora, 0, 3.8, 0, 0.9);
  lamp.material = (lamp.material as THREE.MeshStandardMaterial).clone();
  g.add(lamp);
  g.add(part(new THREE.ConeGeometry(0.55, 0.6, 8), PALETTE.roof, 0, 4.37));
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(0.5, 5, 6, 1, true),
    new THREE.MeshBasicMaterial({ color: PALETTE.ora, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.rotation.z = Math.PI / 2;
  beam.position.set(2.5, 0, 0);
  const pivot = new THREE.Group();
  pivot.position.y = 3.8;
  pivot.add(beam);
  pivot.userData.noDormant = true;
  g.add(pivot);
  return {
    group: g,
    animate: (t) => {
      pivot.rotation.y = t * 0.8;
      (lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.7 + Math.sin(t * 2) * 0.2;
    },
  };
}

function sapling(): BuildMesh {
  const g = new THREE.Group();
  const sway = new THREE.Group();
  sway.add(part(cyl(0.06, 0.1, 0.9, 5), PALETTE.trunk, 0, 0.45));
  sway.add(part(new THREE.IcosahedronGeometry(0.45, 0), '#86cf63', 0, 1.05));
  sway.add(part(new THREE.IcosahedronGeometry(0.32, 0), '#9ad870', 0.25, 1.35, 0.1));
  sway.add(part(new THREE.IcosahedronGeometry(0.28, 0), '#7cc25b', -0.22, 1.3, -0.12));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    sway.add(part(new THREE.OctahedronGeometry(0.07), '#ffd6e2', Math.cos(a) * 0.4, 1.15 + (i % 2) * 0.2, Math.sin(a) * 0.4));
  }
  g.add(part(cyl(0.45, 0.5, 0.15, 7), '#7a5b3e', 0, 0.07));
  g.add(sway);
  return { group: g, animate: (t) => (sway.rotation.z = Math.sin(t * 1.3) * 0.05) };
}

function hearth(): BuildMesh {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    g.add(part(new THREE.DodecahedronGeometry(0.2), PALETTE.rock, Math.cos(a) * 0.55, 0.12, Math.sin(a) * 0.55));
  }
  const log1 = part(cyl(0.07, 0.07, 0.8, 5), PALETTE.woodDark, 0, 0.12);
  log1.rotation.z = Math.PI / 2;
  log1.rotation.y = 0.6;
  const log2 = log1.clone();
  log2.rotation.y = -0.6;
  g.add(log1, log2);
  const flameMat = new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: '#ff9a3c', emissiveIntensity: 1.2, flatShading: true });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 5), flameMat);
  flame.position.y = 0.42;
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 5), new THREE.MeshStandardMaterial({ color: '#fff0a8', emissive: '#ffe27a', emissiveIntensity: 1.4, flatShading: true }));
  inner.position.y = 0.33;
  g.add(flame, inner);
  const seat = part(cyl(0.12, 0.12, 0.9, 6), PALETTE.wood, 0, 0.12, 1.15);
  seat.rotation.z = Math.PI / 2;
  g.add(seat);
  return {
    group: g,
    animate: (t) => {
      const s = 1 + Math.sin(t * 9) * 0.08 + Math.sin(t * 13.7) * 0.05;
      flame.scale.set(1, s, 1);
      inner.scale.set(1, 2 - s, 1);
      flame.rotation.y = t * 2;
    },
  };
}

function prism(w: number, h: number, d: number): Geo {
  const geo = new THREE.CylinderGeometry(1, 1, d, 3, 1);
  geo.rotateX(Math.PI / 2);
  geo.rotateZ(Math.PI / 2);
  geo.scale(w / 1.5, h / 1.5, 1);
  return geo;
}

function workshop(): BuildMesh {
  const g = new THREE.Group();
  g.add(part(box(2.0, 1.3, 1.6), PALETTE.wood, 0, 0.65));
  const roof = part(prism(2.6, 1.2, 2.0), PALETTE.roof, 0, 1.6);
  roof.rotation.y = Math.PI / 2;
  g.add(roof);
  g.add(part(box(0.5, 0.85, 0.06), PALETTE.woodDark, 0, 0.43, 0.81));
  g.add(part(box(0.4, 0.35, 0.06), '#cfe9f2', 0.65, 0.8, 0.81, 0.2));
  g.add(part(box(0.3, 0.7, 0.3), PALETTE.rockDark, -0.6, 2.0, -0.3));
  g.add(part(box(0.5, 0.35, 0.3), PALETTE.metal, 1.35, 0.45, 0.4));
  g.add(part(box(0.25, 0.4, 0.25), PALETTE.woodDark, 1.35, 0.2, 0.4));
  const smoke = new THREE.Group();
  smoke.userData.noDormant = true;
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14 + i * 0.05, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, flatShading: true }));
    smoke.add(puff);
  }
  smoke.position.set(-0.6, 2.4, -0.3);
  g.add(smoke);
  return {
    group: g,
    animate: (t) => {
      smoke.children.forEach((p, i) => {
        const k = (t * 0.4 + i / 3) % 1;
        p.position.set(Math.sin(k * 6 + i) * 0.1, k * 1.4, 0);
        p.scale.setScalar(0.6 + k);
      });
    },
  };
}

function tower(): BuildMesh {
  const g = new THREE.Group();
  g.add(part(cyl(0.85, 1.0, 1.4, 8), PALETTE.rock, 0, 0.7));
  g.add(part(cyl(0.7, 0.85, 1.3, 8), '#b8ad9c', 0, 2.05));
  g.add(part(cyl(0.6, 0.7, 1.1, 8), PALETTE.rock, 0, 3.25));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.add(part(box(0.25, 0.3, 0.25), PALETTE.rock, Math.cos(a) * 0.55, 3.95, Math.sin(a) * 0.55));
  }
  g.add(part(box(0.25, 0.5, 0.08), PALETTE.woodDark, 0, 2.2, 0.79));
  g.add(part(cyl(0.03, 0.03, 1.2, 4), PALETTE.metal, 0, 4.4));
  const flag = part(box(0.6, 0.35, 0.03), '#f0c75e', 0.3, 4.8);
  const pivot = new THREE.Group();
  pivot.add(flag);
  g.add(pivot);
  return { group: g, animate: (t) => (pivot.rotation.y = Math.sin(t * 1.7) * 0.4) };
}

function bench(): BuildMesh {
  const g = new THREE.Group();
  g.add(part(box(1.5, 0.1, 0.45), PALETTE.wood, 0, 0.45));
  g.add(part(box(1.5, 0.4, 0.08), PALETTE.wood, 0, 0.75, -0.2));
  for (const x of [-0.65, 0.65]) {
    for (const z of [-0.17, 0.17]) g.add(part(box(0.08, 0.45, 0.08), PALETTE.woodDark, x, 0.22, z));
  }
  g.add(part(new THREE.DodecahedronGeometry(0.15), '#f2a2b2', 1.0, 0.15, 0.2));
  g.add(part(new THREE.DodecahedronGeometry(0.12), '#ffe08a', 1.15, 0.12, -0.05));
  return { group: g };
}

function garden(): BuildMesh {
  const g = new THREE.Group();
  g.add(part(box(1.9, 0.3, 1.3), PALETTE.wood, 0, 0.15));
  g.add(part(box(1.7, 0.08, 1.1), '#6d4c33', 0, 0.31));
  const colors = ['#f28aa0', '#ffd166', '#a78bfa', '#ff9f6b', '#f6f1e7'];
  const plants: THREE.Object3D[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const x = -0.6 + c * 0.4;
      const z = -0.35 + r * 0.35;
      const stem = part(new THREE.ConeGeometry(0.08, 0.3, 4), '#5ea350', x, 0.5, z);
      const flower = part(new THREE.IcosahedronGeometry(0.09, 0), colors[(r * 4 + c) % colors.length], x, 0.68, z);
      g.add(stem, flower);
      plants.push(flower);
    }
  }
  return {
    group: g,
    animate: (t) => plants.forEach((p, i) => (p.position.y = 0.68 + Math.sin(t * 2 + i) * 0.02)),
  };
}

function telescope(): BuildMesh {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = part(cyl(0.03, 0.04, 1.3, 4), PALETTE.woodDark, Math.cos(a) * 0.3, 0.6, Math.sin(a) * 0.3);
    leg.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3);
    g.add(leg);
  }
  const head = new THREE.Group();
  head.position.y = 1.25;
  const tube = part(cyl(0.12, 0.17, 1.3, 7), '#c99a4b', 0, 0, 0);
  tube.rotation.z = Math.PI / 2 - 0.5;
  head.add(tube);
  const lens = part(cyl(0.18, 0.18, 0.08, 7), '#bfe6f2', 0.56, 0.31, 0, 0.3);
  lens.rotation.z = Math.PI / 2 - 0.5;
  head.add(lens);
  g.add(head);
  return { group: g, animate: (t) => (head.rotation.y = Math.sin(t * 0.25) * 1.2) };
}

function windmill(): BuildMesh {
  const g = new THREE.Group();
  g.add(part(cyl(0.55, 0.85, 2.8, 8), PALETTE.white, 0, 1.4));
  g.add(part(new THREE.ConeGeometry(0.75, 0.9, 8), PALETTE.roof, 0, 3.25));
  g.add(part(box(0.4, 0.7, 0.06), PALETTE.woodDark, 0, 0.35, 0.8));
  const hub = new THREE.Group();
  hub.position.set(0, 2.6, 0.75);
  hub.add(part(cyl(0.12, 0.12, 0.2, 6), PALETTE.woodDark).rotateX(Math.PI / 2));
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group();
    blade.rotation.z = (i / 4) * Math.PI * 2;
    blade.add(part(box(0.08, 1.6, 0.05), PALETTE.woodDark, 0, 0.85, 0.08));
    blade.add(part(box(0.38, 1.25, 0.03), '#efe6d2', 0.22, 1.0, 0.1));
    hub.add(blade);
  }
  g.add(hub);
  return { group: g, animate: (t) => (hub.rotation.z = -t * 1.1) };
}

function arch(): BuildMesh {
  const g = new THREE.Group();
  for (const x of [-0.9, 0.9]) g.add(part(box(0.35, 1.4, 0.35), PALETTE.rock, x, 0.7));
  const top = part(new THREE.TorusGeometry(0.9, 0.18, 5, 9, Math.PI), PALETTE.rock, 0, 1.4);
  g.add(top);
  g.add(part(new THREE.OctahedronGeometry(0.16), PALETTE.ora, 0, 2.3, 0, 0.8));
  const vine = part(new THREE.IcosahedronGeometry(0.18, 0), '#6fb35a', -0.9, 1.5, 0.12);
  g.add(vine, part(new THREE.IcosahedronGeometry(0.14, 0), '#7cc25b', 0.55, 2.05, 0.1));
  const gem = g.children[g.children.length - 3];
  return { group: g, animate: (t) => (gem.position.y = 2.3 + Math.sin(t * 1.6) * 0.06) };
}

function boat(): BuildMesh {
  const g = new THREE.Group();
  g.add(part(box(0.3, 0.3, 0.9), PALETTE.woodDark, -0.6, 0.15));
  g.add(part(box(0.3, 0.3, 0.9), PALETTE.woodDark, 0.6, 0.15));
  const hull = new THREE.Group();
  hull.position.y = 0.55;
  hull.add(part(box(1.8, 0.4, 0.9), '#3f8f9a'));
  const prow = part(new THREE.ConeGeometry(0.45, 0.7, 4), '#3f8f9a', 1.2, 0);
  prow.rotation.z = -Math.PI / 2;
  prow.rotation.x = Math.PI / 4;
  hull.add(prow);
  hull.add(part(box(1.7, 0.08, 0.8), PALETTE.wood, 0, 0.21));
  hull.add(part(cyl(0.04, 0.05, 2.0, 5), PALETTE.woodDark, 0, 1.2));
  const sailGeo = new THREE.BufferGeometry();
  sailGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.35, 0, 0, 2.1, 0, 1.0, 0.35, 0], 3));
  sailGeo.computeVertexNormals();
  const sail = new THREE.Mesh(sailGeo, new THREE.MeshStandardMaterial({ color: '#f6f1e7', side: THREE.DoubleSide, flatShading: true }));
  sail.castShadow = true;
  sail.position.x = 0.05;
  hull.add(sail);
  g.add(hull);
  return { group: g, animate: (t) => (hull.rotation.x = Math.sin(t * 0.8) * 0.03) };
}

function bell(): BuildMesh {
  const g = new THREE.Group();
  for (const x of [-0.6, 0.6]) g.add(part(box(0.15, 1.9, 0.15), PALETTE.woodDark, x, 0.95));
  g.add(part(box(1.5, 0.15, 0.2), PALETTE.woodDark, 0, 1.95));
  g.add(part(prism(1.7, 0.5, 0.5), PALETTE.roof, 0, 2.25));
  const swing = new THREE.Group();
  swing.position.y = 1.85;
  const profile = [
    new THREE.Vector2(0.02, 0),
    new THREE.Vector2(0.18, -0.05),
    new THREE.Vector2(0.24, -0.35),
    new THREE.Vector2(0.4, -0.65),
    new THREE.Vector2(0.38, -0.7),
  ];
  swing.add(part(new THREE.LatheGeometry(profile, 8), '#d4a64a'));
  g.add(swing);
  return { group: g, animate: (t) => (swing.rotation.z = Math.sin(t * 1.4) * 0.12) };
}

/**
 * A band wound round a pole like a barber's stripe: a strip lying on a
 * cylinder of radius r, climbing from y0 to y1 over `turns` turns.
 */
function helixBand(r: number, y0: number, y1: number, turns: number, width: number, phase: number): THREE.BufferGeometry {
  const steps = Math.ceil(turns * 14);
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = phase + t * turns * Math.PI * 2;
    const y = y0 + t * (y1 - y0 - width);
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    pos.push(cx, y, cz, cx, y + width, cz);
    nrm.push(Math.cos(a), 0, Math.sin(a), Math.cos(a), 0, Math.sin(a));
    if (i < steps) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

/**
 * A milestone: a wooden post wound with ribbons in the island's colours, like
 * a barber's pole or a small maypole, with streamers from the top. The stripes
 * turn slowly. Milestones never go dormant.
 */
function milestonePost(colors: string[] = []): BuildMesh {
  const bands = colors.length >= 2 ? colors.slice(0, 3) : [colors[0] ?? '#f2b84b', '#f6f1e7'];
  const g = new THREE.Group();
  // A low wooden footing and a couple of pebbles.
  g.add(part(cyl(0.36, 0.44, 0.14, 8), PALETTE.woodDark, 0, 0.07));
  g.add(part(new THREE.DodecahedronGeometry(0.13), PALETTE.rock, 0.42, 0.06, 0.18));
  g.add(part(new THREE.DodecahedronGeometry(0.09), PALETTE.rockDark, -0.36, 0.05, 0.28));
  // The post, pale so the ribbons show.
  g.add(part(cyl(0.16, 0.18, 1.9, 8), '#efe4cf', 0, 1.09));
  const spin = new THREE.Group();
  const turns = 3;
  const width = 0.26;
  bands.forEach((c, i) => {
    const m = new THREE.Mesh(helixBand(0.192, 0.22, 1.98, turns, width, (i / bands.length) * Math.PI * 2), mat(c));
    m.castShadow = true;
    spin.add(m);
  });
  g.add(spin);
  // A carved cap and a round knob in the first colour.
  g.add(part(cyl(0.27, 0.22, 0.12, 8), PALETTE.wood, 0, 2.1));
  g.add(part(new THREE.IcosahedronGeometry(0.21, 0), bands[0], 0, 2.34));
  // Streamers hang from under the cap and sway.
  const streamers: THREE.Group[] = [];
  bands.forEach((c, i) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 2.04, 0);
    pivot.rotation.y = (i / bands.length) * Math.PI * 2 + 0.4;
    const tail = part(box(0.09, 0.62, 0.015), c, 0.25, -0.31, 0);
    pivot.add(tail);
    pivot.rotation.z = 0.25;
    g.add(pivot);
    streamers.push(pivot);
  });
  return {
    group: g,
    animate: (t) => {
      spin.rotation.y = -t * 0.6;
      streamers.forEach((s, i) => (s.rotation.z = 0.25 + Math.sin(t * 1.7 + i * 2.1) * 0.12));
    },
  };
}

const MAKERS: Record<Exclude<FormId, 'stone'>, () => BuildMesh> = {
  lighthouse,
  sapling,
  hearth,
  workshop,
  tower,
  bench,
  garden,
  telescope,
  windmill,
  arch,
  boat,
  bell,
};

/** Make a build's mesh. Milestones take the island's quality colours for their ribbons. */
export function makeBuildMesh(form: FormId, colors?: string[]): BuildMesh {
  return form === 'stone' ? milestonePost(colors) : MAKERS[form]();
}

/** Dormant builds turn to plain stone-grey and stop moving. Nothing is lost. */
export function setDormant(group: THREE.Object3D, dormant: boolean): void {
  group.traverse((o) => {
    if (o.userData.noDormant) {
      o.visible = !dormant;
      return;
    }
    if (!(o instanceof THREE.Mesh)) return;
    if (o.userData.awakeMat === undefined) o.userData.awakeMat = o.material;
    o.material = dormant ? DORMANT_MAT : (o.userData.awakeMat as THREE.Material);
  });
}
