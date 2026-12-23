// Before every weighing she drives the sword into the plinth: a flash, sparks, a wave of light over the floor.
import * as THREE from 'three';
import { glow } from './stage.js';

const { smootherstep } = THREE.MathUtils;
const SPARKS = 70;
const RAISED = 1; // the seconds of the ritual: the sword is up, falls, hits, and the sand may pour
const FALLS = 1.12;
const HITS = 1.27;
const ENDS = 2;

/** How high the sword is held, from 0 to 1, at a moment of the ritual. */
function swordHeight(t) {
  if (t < 0.35) return 0;
  if (t < RAISED) return smootherstep(t, 0.35, RAISED);
  if (t < FALLS) return 1;
  return Math.max(0, 1 - ((t - FALLS) / 0.15) ** 2);
}

export class Strike {
  /** @param {{ scene, robot, random, onHit: () => void, onEnd: () => void }} options */
  constructor({ scene, robot, random, onHit, onEnd }) {
    Object.assign(this, { robot, random, onHit, onEnd });
    this.at = robot.strikeAt;
    this.time = null; // of the ritual, null while there is none
    this.wave = null; // seconds since the blow, null once the wave is gone
    this.shake = 0;

    this.flash = new THREE.PointLight(0xffd9a0, 0, 7, 1.6);
    this.flash.position.copy(this.at).y += 0.25;
    const light = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    const ring = glow(512, 0.3, 0.5, [
      [0, '#000'],
      [0.7, '#ccc'],
      [0.82, '#fff'],
      [1, '#000'],
    ]);
    this.ring = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ ...light, map: ring, color: 0xffd9a0 }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.set(this.at.x, 0.02, this.at.z);

    this.places = new Float32Array(SPARKS * 3);
    this.speeds = Array.from({ length: SPARKS }, () => new THREE.Vector3());
    this.sparkTime = 0;
    this.sparks = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(this.places, 3)),
      new THREE.PointsMaterial({ ...light, size: 0.065, color: 0xffc765 }),
    );
    this.sparks.frustumCulled = false;
    this.ring.visible = this.sparks.visible = false;
    scene.add(this.flash, this.ring, this.sparks);
  }

  get active() {
    return this.time !== null || this.wave !== null;
  }

  begin() {
    this.time = 0;
  }

  hit() {
    this.wave = 0;
    this.shake = 1;
    this.sparkTime = 0;
    this.ring.visible = this.sparks.visible = true;
    this.speeds.forEach((v, i) => {
      this.places.set([this.at.x, this.at.y + 0.02, this.at.z], i * 3);
      const a = this.random() * Math.PI * 2;
      const s = 0.5 + this.random() * 2;
      v.set(Math.cos(a) * s, 0.9 + this.random() * 2.6, Math.sin(a) * s);
    });
    this.onHit();
  }

  update(dt) {
    if (this.time !== null) {
      const before = this.time;
      this.time += dt;
      this.robot.liftSword(swordHeight(this.time) * 0.72);
      if (before < HITS && this.time >= HITS) this.hit();
      if (this.time > ENDS) {
        this.time = null;
        this.onEnd();
      }
    }
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.flash.intensity = 44 * this.shake ** 3;
    if (this.wave !== null) {
      this.wave += dt;
      this.ring.scale.setScalar(0.4 + this.wave * 9);
      this.ring.material.opacity = 0.75 * Math.max(0, 1 - this.wave / 1.2) ** 1.5;
      if (this.wave > 1.7) {
        this.wave = null;
        this.ring.visible = false;
      }
    }
    if (this.sparks.visible) this.moveSparks(dt);
  }

  moveSparks(dt) {
    this.sparkTime += dt;
    this.speeds.forEach((v, i) => {
      v.y -= 7 * dt;
      this.places[i * 3] += v.x * dt;
      this.places[i * 3 + 1] = Math.max(0.02, this.places[i * 3 + 1] + v.y * dt);
      this.places[i * 3 + 2] += v.z * dt;
    });
    this.sparks.geometry.attributes.position.needsUpdate = true;
    this.sparks.material.opacity = Math.max(0, 1 - this.sparkTime / 0.95);
    if (this.sparkTime > 0.95) this.sparks.visible = false;
  }

  /** How high the blow tosses a grain that lies at this place on the floor. */
  toss(x, z) {
    if (this.wave === null) return 0;
    const far = Math.hypot(x - this.at.x, z - this.at.z);
    const k = (this.wave - far / 5.5) / 0.4;
    return k > 0 && k < 1 ? Math.sin(k * Math.PI) * 0.34 * Math.exp(-far * 0.35) : 0;
  }
}
