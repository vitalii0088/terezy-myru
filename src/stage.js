// The empty stage: renderer, light and floor.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const FOV = 28;

/** A round glow painted from the centre outwards; stops are [place, colour]. */
export function glow(size, inner, outer, stops) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const half = size / 2;
  const gradient = g.createRadialGradient(half, half, size * inner, half, half, size * outer);
  for (const [place, colour] of stops) gradient.addColorStop(place, colour);
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function addLights(scene) {
  const key = new THREE.DirectionalLight(0xfff0d2, 3.1);
  key.position.set(-5.5, 9.5, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0012;
  key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -5, near: 1, far: 26 });
  // Two cold lights from behind cut the figure out of the black.
  const right = new THREE.DirectionalLight(0xbcd2ff, 3.4);
  right.position.set(6, 5.5, -5);
  const left = new THREE.DirectionalLight(0xdfe8ff, 2.6);
  left.position.set(-6.5, 4, -5);
  for (const light of [key, right, left]) {
    light.target.position.set(0, 2.4, 0);
    scene.add(light, light.target);
  }
}

function addFloor(scene) {
  const map = glow(1024, 0, 0.3, [
    [0, '#fff'],
    [0.4, '#5c5c5c'],
    [0.7, '#1c1c1c'],
    [1, '#000'],
  ]);
  // The floor only adds light, so the photographs stay visible beneath it.
  const material = new THREE.MeshLambertMaterial({
    color: 0x55514c,
    map,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), material);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.renderOrder = -5;
  scene.add(floor);
}

/** Whether the processor draws instead of a graphics card: in search engines, virtual machines, some old computers. */
export function drawsWithoutCard() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return false; // no scene at all, and the page says so
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

/** @param {{ light: boolean }} options light: the cheapest picture, for a computer without a graphics card */
export function buildStage(canvas, { light }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !light,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(light ? 1 : Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = !light;
  renderer.shadowMap.autoUpdate = false; // redrawn only when something that casts a shadow has moved
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.42;
  addLights(scene);
  addFloor(scene);
  return { renderer, scene, camera: new THREE.PerspectiveCamera(FOV, 1, 0.01, 160) };
}

/** Lowers the resolution step by step while frames take too long, so that weak phones stay smooth. */
export function keepSmooth(renderer, onChange) {
  let slow = 0;
  let frames = 0;
  return (seconds) => {
    if (seconds > 0.2) return; // the tab was hidden
    frames++;
    slow += seconds > 0.04 ? 1 : 0;
    if (frames < 45) return;
    if (slow > 30 && renderer.getPixelRatio() > 1) {
      renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() * 0.75));
      onChange();
    }
    slow = frames = 0;
  };
}
