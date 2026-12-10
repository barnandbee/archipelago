// The flag at Home. It flies the same split as the Ora bar at the top of the
// screen: one band per quality, then upkeep, then what rests free at Home.

import * as THREE from 'three';
import type { OraPart } from '../core/split';
import { mat, PALETTE } from './palette';

const POLE_HEIGHT = 5.0;
const FLAG_W = 2.9;
const FLAG_H = 1.65;
const COLS = 20;
const ROWS = 6;
const TEX_W = 512;
const TEX_H = 256;

export class OraFlag {
  readonly group = new THREE.Group();
  private cloth: THREE.Mesh;
  private base: Float32Array;
  private canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture;
  private key = '';

  constructor() {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, POLE_HEIGHT, 6), mat(PALETTE.white));
    pole.position.y = POLE_HEIGHT / 2;
    pole.castShadow = true;
    this.group.add(pole);

    const finial = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), mat('#f0c75e', { emissive: 0.2 }));
    finial.position.y = POLE_HEIGHT + 0.08;
    this.group.add(finial);

    const stoneGeo = new THREE.DodecahedronGeometry(0.26, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const s = new THREE.Mesh(stoneGeo, mat(i % 2 ? PALETTE.rock : '#b9ae9c'));
      s.position.set(Math.cos(a) * 0.32, 0.1, Math.sin(a) * 0.32);
      s.scale.set(1, 0.7, 0.9);
      s.castShadow = true;
      this.group.add(s);
    }

    this.canvas.width = TEX_W;
    this.canvas.height = TEX_H;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    // Hoist edge at x = 0, top edge at y = 0, so the cloth hangs from the pole's top.
    const geo = new THREE.PlaneGeometry(FLAG_W, FLAG_H, COLS, ROWS);
    geo.translate(FLAG_W / 2 + 0.06, -FLAG_H / 2, 0);
    this.base = Float32Array.from(geo.getAttribute('position').array as Float32Array);
    this.cloth = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ map: this.texture, side: THREE.DoubleSide, roughness: 0.85 }),
    );
    this.cloth.position.y = POLE_HEIGHT - 0.12;
    this.cloth.castShadow = true;
    this.group.add(this.cloth);
  }

  /** Redraw the bands. Cheap to call often: it only draws when the split changes. */
  setSplit(parts: OraPart[], total: number): void {
    const key = parts.map((p) => `${p.kind}:${p.color}:${p.value.toFixed(2)}`).join('|') + `/${total}`;
    if (key === this.key) return;
    this.key = key;
    const g = this.canvas.getContext('2d');
    if (!g) return;
    g.fillStyle = '#f4ecd8';
    g.fillRect(0, 0, TEX_W, TEX_H);
    const sum = Math.max(0.01, total);
    let x = 0;
    const edges: number[] = [];
    for (const p of parts) {
      const x0 = Math.round(x);
      x += (p.value / sum) * TEX_W;
      const x1 = Math.round(x);
      if (x1 <= x0) continue;
      g.save();
      g.beginPath();
      g.rect(x0, 0, x1 - x0, TEX_H);
      g.clip();
      if (p.kind === 'quality') {
        g.fillStyle = p.color;
        g.fillRect(x0, 0, x1 - x0, TEX_H);
      } else if (p.kind === 'upkeep') {
        stripes(g, x0, x1, '#cfc6b4', '#bdb3a0', 22, 1);
      } else {
        stripes(g, x0, x1, '#f7dfa0', '#f2d185', 34, -1);
      }
      g.restore();
      edges.push(x1);
    }
    edges.pop();
    g.fillStyle = 'rgba(255, 250, 240, 0.95)';
    for (const e of edges) g.fillRect(e - 2, 0, 4, TEX_H);
    // A darker hem along the pole side.
    g.fillStyle = 'rgba(80, 60, 40, 0.18)';
    g.fillRect(0, 0, 10, TEX_H);
    this.texture.needsUpdate = true;
  }

  update(t: number): void {
    const pos = this.cloth.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const x = this.base[i];
      const y = this.base[i + 1];
      const free = Math.min(1, x / FLAG_W);
      arr[i + 2] = Math.sin(x * 2.3 - t * 3.2 + y * 0.7) * 0.17 * free + Math.sin(x * 4.1 - t * 5.0) * 0.04 * free;
      arr[i + 1] = y - free * free * 0.08;
    }
    pos.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
  }
}

function stripes(g: CanvasRenderingContext2D, x0: number, x1: number, a: string, b: string, period: number, dir: 1 | -1): void {
  g.fillStyle = a;
  g.fillRect(x0, 0, x1 - x0, TEX_H);
  g.strokeStyle = b;
  g.lineWidth = period / 2;
  for (let k = x0 - TEX_H; k < x1 + TEX_H; k += period) {
    g.beginPath();
    g.moveTo(k, 0);
    g.lineTo(k + dir * TEX_H, TEX_H);
    g.stroke();
  }
}
