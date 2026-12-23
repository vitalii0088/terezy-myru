// Titles written on the grains that are close enough to read.
import * as THREE from 'three';
import { $, el } from './dom.js';

const MIN_RADIUS = 50; // pixels
const point = new THREE.Vector3();
const ray = new THREE.Vector3();
const right = new THREE.Vector3();
const up = new THREE.Vector3();

export class Labels {
  constructor({ sand, view }) {
    Object.assign(this, { sand, view });
    this.pool = Array.from({ length: 16 }, () => {
      const label = el('div');
      label.style.display = 'none';
      $('labels').append(label);
      return label;
    });
    this.written = new Set();
  }

  has(grain) {
    return this.written.has(grain);
  }

  clear() {
    if (!this.written.size) return;
    this.written.clear();
    for (const label of this.pool) label.style.display = 'none';
  }

  /** Grains that are large on the screen, those near its middle first. */
  candidates() {
    const { view, sand } = this;
    const { camera, width, height } = view;
    const found = [];
    for (const g of sand.grains) {
      if (!g.shown || g.veil < 0.6) continue;
      const distance = camera.position.distanceTo(g.world);
      const radius = view.pixels(g.r, distance);
      if (radius < MIN_RADIUS) continue;
      point.copy(g.world).project(camera);
      if (point.z > 1 || Math.abs(point.x) > 1.15 || Math.abs(point.y) > 1.15) continue;
      const x = ((point.x + 1) / 2) * width;
      const y = ((1 - point.y) / 2) * height;
      found.push({ g, radius, distance, x, y, off: Math.hypot(point.x, point.y) });
    }
    // In a deep pile most grains near the middle are buried, so start from the closest to the eye.
    found.sort((a, b) => a.distance - b.distance);
    return found.slice(0, 90).sort((a, b) => a.off - b.off);
  }

  /** Whether the whole face of the grain is visible: only then titles never overlap. */
  isOpen(g) {
    const eye = this.view.camera.position;
    const w = g.r * 0.62;
    const h = g.r * 0.4;
    const spots = [[0, 0], [-w, h], [w, h], [-w, -h], [w, -h]]; // prettier-ignore
    return spots.every(([x, y]) => {
      ray.copy(g.world).addScaledVector(right, x).addScaledVector(up, y).sub(eye);
      const length = ray.length();
      return !this.sand.hit(eye, ray.divideScalar(length), { max: length - g.r * 0.6, skip: g });
    });
  }

  draw() {
    this.sand.locateAll();
    this.written.clear();
    right.setFromMatrixColumn(this.view.camera.matrixWorld, 0);
    up.setFromMatrixColumn(this.view.camera.matrixWorld, 1);
    let used = 0;
    for (const c of this.candidates()) {
      if (used >= this.pool.length) break;
      if (!this.isOpen(c.g)) continue;
      this.write(this.pool[used++], c);
      this.written.add(c.g);
    }
    for (const label of this.pool.slice(used)) label.style.display = 'none';
  }

  write(label, { g, radius, x, y }) {
    if (label.dataset.id !== g.id) {
      label.dataset.id = g.id;
      label.textContent = g.title;
      label.className = g.pan;
    }
    const side = radius * 1.5;
    Object.assign(label.style, {
      display: '',
      width: `${side.toFixed(1)}px`,
      height: `${side.toFixed(1)}px`,
      fontSize: `${(Math.min(radius * 0.19, 26) * (g.title.length > 70 ? 0.84 : 1)).toFixed(1)}px`,
      opacity: Math.min(1, (radius - MIN_RADIUS) / 14).toFixed(2),
      transform: `translate(${(x - side / 2).toFixed(1)}px,${(y - side / 2).toFixed(1)}px)`,
    });
  }
}
