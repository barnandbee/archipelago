import * as THREE from 'three';
import { PALETTE } from './palette';

const SIZE = 460;
const SEGMENTS = 115;
const CELL = SIZE / SEGMENTS;

export interface Water {
  mesh: THREE.Mesh;
  update(time: number, follow: THREE.Vector3): void;
}

/**
 * A low-poly sea. Waves are displaced in the vertex shader using world
 * coordinates, and flat shading derives normals per face, so the facets catch
 * the light as they move. The mesh follows the camera in whole cells.
 */
export function createWater(): Water {
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEGMENTS, SEGMENTS);
  geo.rotateX(-Math.PI / 2);
  const uniforms = { uTime: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({
    color: PALETTE.water,
    flatShading: true,
    roughness: 0.35,
    metalness: 0.05,
    transparent: true,
    opacity: 0.88,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        float wave(vec2 p) {
          return sin(p.x * 0.23 + uTime * 0.9) * 0.16
               + sin(p.y * 0.31 - uTime * 0.7) * 0.13
               + sin((p.x + p.y) * 0.53 + uTime * 1.4) * 0.06;
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        transformed.y += wave(wp.xz);`,
      );
  };
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.position.y = -0.05;
  mesh.renderOrder = 1;

  return {
    mesh,
    update(time, follow) {
      uniforms.uTime.value = time;
      mesh.position.x = Math.round(follow.x / CELL) * CELL;
      mesh.position.z = Math.round(follow.z / CELL) * CELL;
    },
  };
}
