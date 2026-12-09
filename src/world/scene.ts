import * as THREE from 'three';
import { PALETTE } from './palette';

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  sky: THREE.Mesh;
  resize(): void;
}

export const SUN_DIR = new THREE.Vector3(-0.55, 0.75, 0.38).normalize();

export function createStage(container: HTMLElement): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(PALETTE.skyHorizon.clone().lerp(PALETTE.skyTop, 0.25), 70, 230);

  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 900);

  const hemi = new THREE.HemisphereLight(0xdff0ff, 0xe8d6ae, 1.5);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sun.position.copy(SUN_DIR).multiplyScalar(60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -38;
  sc.right = 38;
  sc.top = 38;
  sc.bottom = -38;
  sc.near = 1;
  sc.far = 160;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);

  const sky = makeSky();
  scene.add(sky);
  addClouds(scene);

  const resize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  return { renderer, scene, camera, sun, sky, resize };
}

function makeSky(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(800, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: PALETTE.skyTop },
      horizon: { value: PALETTE.skyHorizon },
      sunDir: { value: SUN_DIR },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 col = mix(horizon, top, smoothstep(0.0, 0.55, h));
        float sun = pow(max(dot(normalize(vDir), sunDir), 0.0), 300.0);
        float glow = pow(max(dot(normalize(vDir), sunDir), 0.0), 8.0) * 0.18;
        col += vec3(1.0, 0.92, 0.75) * (sun * 1.2 + glow);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

function addClouds(scene: THREE.Scene): void {
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.25 });
  const blob = new THREE.IcosahedronGeometry(1, 0);
  const group = new THREE.Group();
  group.name = 'clouds';
  for (let i = 0; i < 14; i++) {
    const cloud = new THREE.Group();
    const parts = 3 + (i % 3);
    for (let p = 0; p < parts; p++) {
      const m = new THREE.Mesh(blob, cloudMat);
      const s = 3 + ((i * 7 + p * 3) % 5);
      m.scale.set(s * 1.4, s * 0.8, s);
      m.position.set((p - parts / 2) * s * 1.3, ((p * 13) % 3) * 0.8, ((p * 5) % 3) * 1.2);
      cloud.add(m);
    }
    const angle = (i / 14) * Math.PI * 2 + i * 0.37;
    const dist = 120 + (i % 4) * 40;
    cloud.position.set(Math.cos(angle) * dist, 38 + (i % 5) * 6, Math.sin(angle) * dist);
    cloud.userData.speed = 0.6 + (i % 3) * 0.3;
    group.add(cloud);
  }
  scene.add(group);
}

export function animateClouds(scene: THREE.Scene, dt: number): void {
  const group = scene.getObjectByName('clouds');
  if (!group) return;
  for (const c of group.children) {
    c.position.x += dt * (c.userData.speed as number);
    if (c.position.x > 260) c.position.x = -260;
  }
}
