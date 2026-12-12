// Choosing how the character looks: at the start, and later at the wardrobe
// on Home. A small turning preview shows the result.

import * as THREE from 'three';
import { availableAccessories, HAIR_COLORS, HAIR_STYLES, OUTFIT_COLORS, OUTFITS, SKIN_TONES } from '../core/appearance';
import type { Accessory, Appearance } from '../core/types';
import { makeAvatar } from '../world/avatar';
import { $$, closeModal, esc, openModal } from './dom';

/** A small rotating 3D view of an appearance. Stops itself once its canvas leaves the page. */
function startPreview(canvas: HTMLCanvasElement): ((a: Appearance) => void) | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff6e8', '#7aa7a0', 1.6));
  const sun = new THREE.DirectionalLight('#fff1d6', 1.6);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const ground = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.8, 0.12, 10),
    new THREE.MeshStandardMaterial({ color: '#8cc663', flatShading: true }),
  );
  ground.position.y = -0.06;
  scene.add(ground);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 1.1, 3.6);
  camera.lookAt(0, 0.78, 0);
  const holder = new THREE.Group();
  scene.add(holder);

  let last = 0;
  const loop = (t: number) => {
    if (!canvas.isConnected) {
      renderer.dispose();
      return;
    }
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w && h && (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio()))) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const dt = last ? (t - last) / 1000 : 0;
    last = t;
    holder.rotation.y += dt * 0.6;
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  return (a: Appearance) => {
    holder.clear();
    holder.add(makeAvatar(a).group);
  };
}

const swatches = (key: keyof Appearance, colors: string[], current: string, label: string) =>
  `<div class="swatches" role="radiogroup" aria-label="${label}">${colors
    .map((c) => `<button type="button" class="swatch ${c === current ? 'on' : ''}" role="radio" aria-checked="${c === current}" data-k="${key}" data-v="${c}" style="background:${c}" aria-label="${label}"></button>`)
    .join('')}</div>`;

const choices = (key: keyof Appearance, list: { id: string; name: string }[], current: string, label: string) =>
  `<div class="looks" role="radiogroup" aria-label="${label}">${list
    .map((o) => `<button type="button" class="look ${o.id === current ? 'on' : ''}" role="radio" aria-checked="${o.id === current}" data-k="${key}" data-v="${o.id}">${esc(o.name)}</button>`)
    .join('')}</div>`;

/**
 * The appearance editor, rendered into a container. Returns a function that
 * reads the current choice.
 */
export function mountAppearanceEditor(
  root: HTMLElement,
  initial: Appearance,
  onChange?: (a: Appearance) => void,
  found: readonly Accessory[] = [],
): () => Appearance {
  const a: Appearance = { ...initial };
  root.innerHTML = `
    <div class="wardrobe">
      <canvas class="preview" aria-hidden="true"></canvas>
      <div class="wardrobe-options">
        <div class="opt"><span>Skin</span>${swatches('skin', SKIN_TONES, a.skin, 'Skin tone')}</div>
        <div class="opt"><span>Hair</span>${choices('hair', HAIR_STYLES, a.hair, 'Hair style')}${swatches('hairColor', HAIR_COLORS, a.hairColor, 'Hair colour')}</div>
        <div class="opt"><span>Clothes</span>${choices('outfit', OUTFITS, a.outfit, 'Clothes')}${swatches('outfitColor', OUTFIT_COLORS, a.outfitColor, 'Clothes colour')}</div>
        <div class="opt"><span>Extra</span>${choices('accessory', availableAccessories(found), a.accessory, 'Extra')}</div>
      </div>
    </div>`;
  const show = startPreview(root.querySelector('canvas')!);
  if (!show) root.querySelector('canvas')!.remove();
  show?.(a);
  root.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-k]');
    if (!btn) return;
    const key = btn.dataset.k as keyof Appearance;
    (a as unknown as Record<string, string>)[key] = btn.dataset.v!;
    for (const b of $$(`[data-k="${key}"]`, root)) {
      const on = b === btn;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    }
    show?.(a);
    onChange?.({ ...a });
  });
  return () => ({ ...a });
}

/** The wardrobe at Home. */
export function openWardrobe(current: Appearance, onSave: (a: Appearance) => void, found: readonly Accessory[] = []): void {
  const body = openModal({
    title: 'Wardrobe',
    wide: true,
    html: `<p class="lede">Change how you look. Nothing here affects your Ora.${found.length ? ' Things the hermit crab brought are here too.' : ''}</p>
      <div data-editor></div>
      <div class="row end"><button class="btn" data-cancel>Keep as I was</button><button class="btn primary" data-save>Wear this</button></div>`,
  });
  const read = mountAppearanceEditor(body.querySelector<HTMLElement>('[data-editor]')!, current, undefined, found);
  body.querySelector('[data-cancel]')!.addEventListener('click', () => closeModal());
  body.querySelector('[data-save]')!.addEventListener('click', () => {
    onSave(read());
    closeModal();
  });
}
