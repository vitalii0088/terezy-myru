// The sand: every grain is one news item. Where the grains come to rest was worked out by scripts/piles.mjs,
// so the page only lets them fall there. That costs a phone almost nothing.
import * as THREE from 'three';
import { massOf, pourOrder, unitRadius } from './grains.js';

const POUR_SECONDS = 8;
const FALL_SECONDS = 0.55;
const HOP_SECONDS = 0.22;
export const MELT_SECONDS = 0.45;
const PANS = ['war', 'peace'];
const TONES = {
  war: [0x8c2114, 0x6f190f, 0xa8301b],
  peace: [0xe2ab3a, 0xd1932a, 0xecc163],
  neutral: [0x77796c, 0x64675c, 0x8a8a7b],
};

const toGrain = new THREE.Vector3();
const spin = new THREE.Quaternion();
const matrix = new THREE.Matrix4();
const size = new THREE.Vector3();
const colour = new THREE.Color();
const AXIS = new THREE.Vector3(0.6, 0.3, 0.74).normalize();

/** One rough pebble, shared by every grain; each is turned and scaled differently. */
function pebble(random) {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const points = geometry.attributes.position;
  const stretch = new Map(); // faces repeat their corners, and a corner must move once for all of them
  const v = new THREE.Vector3();
  for (let i = 0; i < points.count; i++) {
    v.fromBufferAttribute(points, i);
    const corner = v
      .toArray()
      .map((x) => x.toFixed(3))
      .join();
    if (!stretch.has(corner)) stretch.set(corner, 0.86 + random() * 0.24);
    v.multiplyScalar(stretch.get(corner));
    points.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export class Sand {
  /** @param {{ holders: Record<string, THREE.Object3D>, groups: object, random: () => number }} options */
  constructor({ holders, groups, random }) {
    Object.assign(this, { holders, groups, random });
    this.geometry = pebble(random);
    this.shape = this.geometry.attributes.position.array.slice();
    this.size = this.wantedSize = 1; // of all grains at once, see melt()
    this.material = new THREE.MeshStandardMaterial({
      roughness: 0.5,
      metalness: 0.02,
      flatShading: true,
      envMapIntensity: 0.55,
    });
    this.meshes = {}; // one per pile, attached to its pan: a resting pile moves with the pan at no cost
    this.lit = new Set();
    this.placesStale = true;
  }

  /** Replaces all grains. "pile" holds x, y, z in tenths of a millimetre, in the order in which grains fall. */
  fill(news, pile) {
    const order = pourOrder(news);
    if (pile.length !== order.length * 3) throw new Error('The pile does not match the news');
    const unit = unitRadius(news, this.groups);
    this.by = { war: [], peace: [], neutral: [] };
    this.mass = { war: 0, peace: 0, neutral: 0 };
    this.byId = new Map();
    this.grains = news.map((n) => {
      const mass = massOf(n, this.groups);
      const r = (n.pan === 'neutral' ? Math.max(0.034, unit) * 0.74 : unit) * Math.cbrt(mass);
      const tone = TONES[n.pan][Math.floor(this.random() * 3)];
      const turn = new THREE.Euler(this.random() * 6, this.random() * 6, this.random() * 6);
      const grain = {
        ...n,
        mass,
        r,
        tone,
        index: this.by[n.pan].length,
        rest: new THREE.Vector3(), // where it lies, in the frame of its pan
        pos: new THREE.Vector3(),
        world: new THREE.Vector3(),
        turn: new THREE.Quaternion().setFromEuler(turn),
        quat: new THREE.Quaternion(),
        shown: false,
        veil: 1, // shrinks to 0 when the grain would hide the chosen one
      };
      grain.quat.copy(grain.turn);
      this.by[n.pan].push(grain);
      this.mass[n.pan] += mass;
      this.byId.set(n.id, grain);
      return grain;
    });
    this.order = order.map((n, i) => {
      const grain = this.byId.get(n.id);
      grain.rest.fromArray(pile, i * 3).multiplyScalar(1e-4);
      return grain;
    });
    for (const g of this.by.neutral) this.layOnFloor(g);
    for (const pan of Object.keys(this.holders)) this.buildMesh(pan);
    this.lit.clear();
    this.empty();
  }

  /** Neutral news weighs nothing: it lies on the floor around the plinth. */
  layOnFloor(g) {
    let x, z;
    do {
      x = (this.random() + this.random() - 1) * 4.1;
      z = -0.7 + this.random() * 2.7;
    } while (Math.hypot(x, z + 0.3) < 1.3);
    g.rest.set(x, g.r * 0.85, z);
    g.pos.copy(g.rest);
    g.shown = true;
  }

  buildMesh(pan) {
    this.meshes[pan]?.removeFromParent();
    this.meshes[pan]?.dispose();
    const grains = this.by[pan];
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, Math.max(1, grains.length));
    mesh.count = grains.length;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    for (const g of grains) mesh.setColorAt(g.index, colour.setHex(g.tone));
    this.holders[pan].add(mesh);
    this.meshes[pan] = mesh;
  }

  /** All grains shrink to nothing, and those of the next fill() grow back; "at once" is for no motion. */
  melt(away, atOnce = false) {
    this.wantedSize = away ? 0 : 1;
    if (atOnce) this.resize(Infinity);
  }

  get melting() {
    return this.size !== this.wantedSize;
  }

  /** Every grain is the same pebble, so resizing that one resizes them all. */
  resize(dt) {
    const step = Math.min(dt / MELT_SECONDS, 1);
    const left = this.wantedSize - this.size;
    this.size = Math.abs(left) <= step ? this.wantedSize : this.size + Math.sign(left) * step;
    const points = this.geometry.attributes.position;
    const k = Math.max(0.0001, this.size * this.size * (3 - 2 * this.size));
    for (let i = 0; i < points.array.length; i++) points.array[i] = this.shape[i] * k;
    points.needsUpdate = true;
  }

  /** Clears the pans; the grains wait for pour(). */
  empty() {
    this.next = this.order.length; // nothing falls until pour()
    this.falling = [];
    this.clock = 0;
    this.pouring = false;
    this.landed = { war: 0, peace: 0 };
    this.landedMass = { war: 0, peace: 0 };
    for (const g of this.order) g.shown = g.down = false;
    for (const g of this.grains) this.draw(g);
    this.placesStale = true;
  }

  pour() {
    this.empty();
    this.next = 0;
    this.pouring = true;
  }

  /** Puts everything in place at once, for those who prefer no motion. */
  finish() {
    for (const g of this.order) {
      g.pos.copy(g.rest);
      g.quat.copy(g.turn);
      g.shown = true;
      this.draw(g);
    }
    for (const pan of PANS) {
      this.landed[pan] = this.by[pan].length;
      this.landedMass[pan] = this.mass[pan];
    }
    this.next = this.order.length;
    this.falling = [];
    this.pouring = false;
    this.placesStale = true;
  }

  /** @returns {boolean} true in the frame in which the last grain has come to rest */
  update(dt) {
    if (this.melting) this.resize(dt);
    if (!this.pouring) return false;
    this.clock += dt;
    const due = Math.min(this.order.length, Math.floor((this.clock / POUR_SECONDS) * this.order.length));
    for (; this.next < due; this.next++) this.falling.push(this.release(this.order[this.next]));
    this.falling = this.falling.filter((g) => this.fall(g));
    this.placesStale = true;
    if (this.next < this.order.length || this.falling.length) return false;
    this.pouring = false;
    return true;
  }

  release(g) {
    const a = this.random() * Math.PI * 2;
    const d = Math.sqrt(this.random()) * 0.42;
    g.from = { x: Math.cos(a) * d, y: 1.35 + this.random() * 0.5, z: Math.sin(a) * d };
    g.born = this.clock;
    g.shown = true;
    return g;
  }

  /** Moves a falling grain; @returns {boolean} whether it is still moving */
  fall(g) {
    const k = (this.clock - g.born) / FALL_SECONDS;
    if (k < 1) {
      const y = g.from.y + (g.rest.y - g.from.y) * (0.35 * k + 0.65 * k * k);
      g.pos.set(g.from.x + (g.rest.x - g.from.x) * k, y, g.from.z + (g.rest.z - g.from.z) * k);
      g.quat.copy(g.turn).multiply(spin.setFromAxisAngle(AXIS, (1 - k) * 5));
      this.draw(g);
      return true;
    }
    if (!g.down) {
      g.down = true;
      this.landed[g.pan]++;
      this.landedMass[g.pan] += g.mass;
    }
    const hop = (this.clock - g.born - FALL_SECONDS) / HOP_SECONDS;
    g.pos.copy(g.rest);
    g.quat.copy(g.turn);
    if (hop < 1) g.pos.y += g.r * 1.3 * Math.sin(hop * Math.PI) * (1 - hop);
    else g.down = false;
    this.draw(g);
    return hop < 1;
  }

  /** The news whose turn it is to fall. */
  get current() {
    return this.pouring ? this.order[this.next] : undefined;
  }

  /** Lifts the grains on the floor by toss(x, z). */
  tossNeutral(toss) {
    for (const g of this.by.neutral) {
      g.pos.y = g.rest.y + toss(g.rest.x, g.rest.z);
      this.draw(g);
    }
    this.placesStale = true;
  }

  draw(g) {
    const mesh = this.meshes[g.pan];
    const r = g.shown ? Math.max(0.0001, g.r * g.veil) : 0.0001;
    mesh.setMatrixAt(g.index, matrix.compose(g.pos, g.quat, size.setScalar(r)));
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Brightens these grains and no others. */
  highlight(...grains) {
    const now = new Set(grains.filter(Boolean));
    for (const g of new Set([...this.lit, ...now])) {
      if (this.lit.has(g) === now.has(g)) continue;
      const mesh = this.meshes[g.pan];
      mesh.setColorAt(g.index, colour.setHex(g.tone).multiplyScalar(now.has(g) ? 1.7 : 1));
      mesh.instanceColor.needsUpdate = true;
    }
    this.lit = now;
  }

  /** Where a grain is in the scene right now. */
  locate(g) {
    g.world.copy(g.pos);
    return g.pan === 'neutral' ? g.world : g.world.applyMatrix4(this.holders[g.pan].matrixWorld);
  }

  locateAll() {
    if (!this.placesStale) return;
    this.placesStale = false;
    for (const g of this.grains) this.locate(g);
  }

  /** The first grain on a ray, or null. "slack" makes grains easier to hit than they look. */
  hit(origin, direction, { max = Infinity, skip = null, slack = 1 } = {}) {
    this.locateAll();
    let best = null;
    let nearest = max;
    for (const g of this.grains) {
      if (g === skip || !g.shown || g.veil < 0.5) continue;
      toGrain.subVectors(g.world, origin);
      const along = toGrain.dot(direction);
      if (along < 0 || along > nearest + g.r) continue;
      const aside = toGrain.lengthSq() - along * along;
      const reach = (g.r * slack) ** 2;
      if (aside > reach) continue;
      const distance = along - Math.sqrt(reach - aside);
      if (distance < nearest) {
        nearest = distance;
        best = g;
      }
    }
    return best;
  }

  /**
   * Shrinks the grains between the eye and the chosen one, so that a buried grain can be read.
   * @returns {boolean} whether anything is hidden or still changing
   */
  clearSight(eye, chosen, step) {
    this.locateAll();
    const sight = new THREE.Vector3();
    const length = chosen ? sight.subVectors(chosen.world, eye).length() : 0;
    if (chosen) sight.divideScalar(length);
    let hiding = false;
    for (const g of this.grains) {
      let want = 1;
      if (chosen && g !== chosen && g.pan === chosen.pan) {
        toGrain.subVectors(g.world, eye);
        const along = toGrain.dot(sight);
        const aside = toGrain.lengthSq() - along * along;
        if (along < length && along > -0.5 && aside < (g.r + chosen.r * 1.02) ** 2) want = 0;
      }
      if (g.veil !== want) {
        g.veil = Math.abs(want - g.veil) < 0.004 ? want : g.veil + (want - g.veil) * step;
        this.draw(g);
      }
      if (g.veil < 1) hiding = true;
    }
    return hiding;
  }
}
