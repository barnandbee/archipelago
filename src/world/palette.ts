import * as THREE from 'three';

export const PALETTE = {
  grassLush: new THREE.Color('#8cc663'),
  grassDormant: new THREE.Color('#b5ad93'),
  sand: new THREE.Color('#ecd9a4'),
  rock: new THREE.Color('#a39888'),
  rockDark: new THREE.Color('#857b6d'),
  trunk: new THREE.Color('#8a6142'),
  pineLush: new THREE.Color('#4f9a62'),
  roundLush: new THREE.Color('#72b85a'),
  foliageDormant: new THREE.Color('#a8a088'),
  stone: new THREE.Color('#bdb5a6'),
  water: new THREE.Color('#5cb8c8'),
  skyTop: new THREE.Color('#86c3e6'),
  skyHorizon: new THREE.Color('#fbe3c8'),
  ora: new THREE.Color('#ffd27a'),
  wood: new THREE.Color('#b9875a'),
  woodDark: new THREE.Color('#8d6443'),
  roof: new THREE.Color('#d0694e'),
  white: new THREE.Color('#f6f1e7'),
  metal: new THREE.Color('#6f7f86'),
  dormant: new THREE.Color('#b9b3a6'),
};

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

/** Shared flat-shaded materials, one per colour, so hundreds of meshes stay cheap. */
export function mat(color: THREE.ColorRepresentation, opts: { emissive?: number; rough?: number } = {}): THREE.MeshStandardMaterial {
  const c = new THREE.Color(color);
  const key = `${c.getHexString()}|${opts.emissive ?? 0}|${opts.rough ?? 0.9}`;
  let m = materialCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: c,
      flatShading: true,
      roughness: opts.rough ?? 0.9,
      metalness: 0,
      emissive: opts.emissive ? c : new THREE.Color(0x000000),
      emissiveIntensity: opts.emissive ?? 0,
    });
    materialCache.set(key, m);
  }
  return m;
}

export const DORMANT_MAT = new THREE.MeshStandardMaterial({ color: PALETTE.dormant, flatShading: true, roughness: 1 });
