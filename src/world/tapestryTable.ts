// The tapestry table at Home: a low wooden table with a woven cloth laid over
// it and rolled up at the back. Each stitch the player has earned shows as a
// small coloured motif on the cloth, so it fills slowly over time.

import * as THREE from 'three';
import { mat, PALETTE } from './palette';

const TOP_W = 2.1;
const TOP_D = 1.15;
const TOP_Y = 0.92;
const TEX_W = 512;
const TEX_H = 384;
/** Share of the texture's height that hangs down the front edge. */
const HANG = 0.3;

export class TapestryTable {
  readonly group = new THREE.Group();
  private canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture;
  private key = '';

  constructor() {
    const wood = mat(PALETTE.wood);
    const dark = mat(PALETTE.woodDark);
    const top = new THREE.Mesh(new THREE.BoxGeometry(TOP_W, 0.12, TOP_D), wood);
    top.position.y = TOP_Y;
    top.castShadow = true;
    top.receiveShadow = true;
    this.group.add(top);
    const legGeo = new THREE.BoxGeometry(0.13, TOP_Y, 0.13);
    for (const [x, z] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const leg = new THREE.Mesh(legGeo, dark);
      leg.position.set(x * (TOP_W / 2 - 0.14), TOP_Y / 2, z * (TOP_D / 2 - 0.14));
      leg.castShadow = true;
      this.group.add(leg);
    }

    this.canvas.width = TEX_W;
    this.canvas.height = TEX_H;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    const cloth = new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.95, side: THREE.DoubleSide });

    // The cloth lies on the table and falls over the front edge.
    const clothW = TOP_W - 0.16;
    const lieD = TOP_D - 0.3;
    const hangH = 0.42;
    const lie = new THREE.PlaneGeometry(clothW, lieD);
    setV(lie, HANG, 1);
    const lieMesh = new THREE.Mesh(lie, cloth);
    lieMesh.rotation.x = -Math.PI / 2;
    lieMesh.position.set(0, TOP_Y + 0.065, TOP_D / 2 - lieD / 2 - 0.02);
    lieMesh.receiveShadow = true;
    this.group.add(lieMesh);
    const hang = new THREE.PlaneGeometry(clothW, hangH);
    setV(hang, 0, HANG);
    const hangMesh = new THREE.Mesh(hang, cloth);
    hangMesh.position.set(0, TOP_Y + 0.065 - hangH / 2, TOP_D / 2 - 0.01);
    this.group.add(hangMesh);

    // The rest of the tapestry, still rolled, at the back.
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, clothW + 0.06, 10), mat('#d9c9a6'));
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, TOP_Y + 0.22, -TOP_D / 2 + 0.2);
    roll.castShadow = true;
    this.group.add(roll);
    for (const x of [-1, 1]) {
      const end = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8), dark);
      end.rotation.z = Math.PI / 2;
      end.position.set(x * (clothW / 2 + 0.07), TOP_Y + 0.22, -TOP_D / 2 + 0.2);
      this.group.add(end);
    }
    this.setStitches([]);
  }

  /** Draw one small motif per stitch, in the order they happened. */
  setStitches(colors: string[]): void {
    const key = colors.join(',');
    if (key === this.key && this.key !== '') return;
    this.key = key || ' ';
    const g = this.canvas.getContext('2d');
    if (!g) return;
    // Linen with a faint weave.
    g.fillStyle = '#efe4cc';
    g.fillRect(0, 0, TEX_W, TEX_H);
    g.strokeStyle = 'rgba(150, 120, 80, 0.08)';
    g.lineWidth = 1;
    for (let x = 0; x < TEX_W; x += 4) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, TEX_H);
      g.stroke();
    }
    for (let y = 0; y < TEX_H; y += 4) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(TEX_W, y);
      g.stroke();
    }
    // A woven border.
    g.strokeStyle = '#c2603f';
    g.lineWidth = 10;
    g.strokeRect(14, 14, TEX_W - 28, TEX_H - 28);
    g.strokeStyle = '#2f9e94';
    g.lineWidth = 4;
    g.setLineDash([10, 6]);
    g.strokeRect(28, 28, TEX_W - 56, TEX_H - 56);
    g.setLineDash([]);

    // Motifs in rows on the part that lies flat, starting top left.
    const cell = 62;
    const cols = Math.floor((TEX_W - 80) / cell);
    const top = 44;
    const rows = Math.floor((TEX_H * (1 - HANG) - top - 10) / cell);
    colors.slice(0, cols * rows).forEach((c, i) => {
      const cx = 40 + cell / 2 + (i % cols) * cell;
      const cy = top + cell / 2 + Math.floor(i / cols) * cell;
      diamond(g, cx, cy, 21, c);
    });
    // A running stitch along the hanging edge.
    g.strokeStyle = '#7d68c9';
    g.lineWidth = 4;
    g.setLineDash([12, 8]);
    g.beginPath();
    g.moveTo(40, TEX_H - 60);
    g.lineTo(TEX_W - 40, TEX_H - 60);
    g.stroke();
    g.setLineDash([]);
    this.texture.needsUpdate = true;
  }
}

/** Squash a plane's UVs into one band of the texture: v from v0 at the bottom to v1 at the top. */
function setV(geo: THREE.PlaneGeometry, v0: number, v1: number): void {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0));
  uv.needsUpdate = true;
}

function diamond(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y - r);
  g.lineTo(x + r, y);
  g.lineTo(x, y + r);
  g.lineTo(x - r, y);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(255, 250, 240, 0.85)';
  g.lineWidth = 2;
  g.setLineDash([4, 3]);
  g.stroke();
  g.setLineDash([]);
}
