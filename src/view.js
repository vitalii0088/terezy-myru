// The camera: the home view, flights to a grain and back, and the space that the words leave free.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FOV } from './stage.js';

const HALF = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const FIGURE = { width: 7.6, height: 5.35, middle: 2.62 }; // the scales with their pans, in metres
const TILT = 0.13; // the home view looks slightly down
const FAR = 54; // never outside the sphere of photographs
const shift = new THREE.Vector3();

// The same conditions as in style.css: words above and below the figure, and a phone on its side.
const stacked = matchMedia('(max-width: 760px) and (min-height: 521px), (max-aspect-ratio: 1/1)');
export const isNarrow = () => stacked.matches;
const isLow = () => innerHeight <= 520;

export class View {
  constructor({ camera, renderer, canvas, calm }) {
    Object.assign(this, { camera, renderer, calm });
    this.controls = new OrbitControls(camera, canvas);
    Object.assign(this.controls, {
      enableDamping: !calm,
      dampingFactor: 0.09,
      zoomToCursor: true,
      zoomSpeed: 1.6,
      rotateSpeed: 0.55,
      minDistance: 0.1,
      minPolarAngle: 0.5,
      maxPolarAngle: 1.76,
    });
    this.home = { position: new THREE.Vector3(), target: new THREE.Vector3(), distance: 1 };
    this.flight = null;
    this.offset = { x: 0, y: 0 };
    this.aside = 0; // how far to the right of the middle the figure stands
    this.width = this.height = 1;
    this.wordsTop = 1; // where the texts at the bottom begin
  }

  /** Fits the figure between the header and the words, whatever the screen and the language. */
  resize(stay) {
    const { camera, home } = this;
    this.width = innerWidth;
    this.height = innerHeight;
    this.renderer.setSize(this.width, this.height, false);
    camera.aspect = this.width / this.height;

    let top = isLow() ? 14 : 26;
    let bottom = Math.max(118, this.height * 0.17);
    this.wordsTop = document.querySelector('main').getBoundingClientRect().top;
    if (isNarrow() || isLow()) {
      bottom = this.height - this.wordsTop + (isLow() ? 22 : 34); // the names of the pans hang below them
    }
    if (isNarrow()) top = document.querySelector('header').getBoundingClientRect().bottom + 8;
    const free = Math.max(120, this.height - top - bottom);
    const byHeight = (FIGURE.height * this.height) / (2 * HALF * free);
    // Beside the figure stands the answer, unless it is stacked above.
    const beside = isNarrow() ? 0 : document.querySelector('#answer').getBoundingClientRect().right;
    const byWidth = (FIGURE.width * this.height) / (2 * HALF * (this.width - beside));
    home.distance = Math.max(byHeight, byWidth) + 1.2;
    const metresPerPixel = (2 * HALF * home.distance) / this.height;
    const spare = Math.max(0, free - FIGURE.height / metresPerPixel); // on tall screens most of it goes above
    home.target.set(0, FIGURE.middle - ((bottom - top) / 2 - spare * 0.3) * metresPerPixel, 0);
    home.position.set(0, Math.sin(TILT), Math.cos(TILT)).multiplyScalar(home.distance).add(home.target);
    // The answer stands on the left: the scales move aside as far as the screen allows.
    const pixel = 1 / metresPerPixel;
    const wants = beside + 12 - (this.width / 2 - 2.9 * pixel);
    const allows = this.width / 2 - 3.6 * pixel;
    this.aside = isNarrow() ? 0 : Math.max(0, Math.min(wants, allows));
    this.controls.maxDistance = Math.min(FAR, home.distance * 1.15);
    if (stay) return;
    this.offset.x = -this.aside;
    this.flight = null;
    this.controls.enabled = true;
    camera.position.copy(home.position);
    this.controls.target.copy(home.target);
  }

  /** How many pixels a length takes at a distance. */
  pixels(length, distance) {
    return (length / distance / (2 * HALF)) * this.height;
  }

  get isNear() {
    return this.camera.position.distanceTo(this.controls.target) < this.home.distance * 0.62;
  }

  fly(position, target) {
    if (this.calm) {
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      return;
    }
    this.controls.enabled = false;
    this.flight = {
      time: 0,
      from: { position: this.camera.position.clone(), target: this.controls.target.clone() },
      to: { position: position.clone(), target: target.clone() },
    };
  }

  flyHome() {
    this.fly(this.home.position, this.home.target);
  }

  flyTo(grain) {
    const distance = grain.r / ((isNarrow() ? 0.13 : 0.19) * 2 * HALF);
    const direction = this.camera.position.clone().sub(this.controls.target).normalize();
    direction.y = Math.max(0.45, direction.y);
    this.fly(direction.normalize().multiplyScalar(distance).add(grain.world), grain.world);
  }

  /** The visitor took over. */
  stopFlight() {
    this.flight = null;
    this.controls.enabled = true;
  }

  /** The pan swings, and the view of a grain goes with it. */
  follow(movement) {
    for (const { position, target } of this.flight
      ? [this.flight.to]
      : [{ position: this.camera.position, target: this.controls.target }]) {
      position.add(movement);
      target.add(movement);
    }
  }

  update(dt, reading) {
    const { camera, controls, home, flight } = this;
    if (flight) {
      flight.time = Math.min(1, flight.time + dt / 1.25);
      const k = 1 - (1 - flight.time) ** 4;
      controls.target.lerpVectors(flight.from.target, flight.to.target, k);
      camera.position.lerpVectors(flight.from.position, flight.to.position, k);
      camera.lookAt(controls.target);
      if (flight.time >= 1) this.stopFlight();
      return;
    }
    // Seen from afar, the figure drifts back to the middle of the screen.
    if (!reading && camera.position.distanceTo(controls.target) > home.distance * 0.8) {
      shift.subVectors(home.target, controls.target).multiplyScalar(Math.min(1, dt * 3));
      controls.target.add(shift);
      camera.position.add(shift);
    }
    controls.update();
    camera.position.y = Math.max(0.12, camera.position.y);
  }

  /** Keeps the subject in the middle of the space that an open panel leaves free. */
  makeRoom(panel, dt) {
    const open = !panel.hidden;
    const k = this.calm ? 1 : Math.min(1, dt * 6);
    this.offset.x += ((open && !isNarrow() ? panel.offsetWidth / 2 : -this.aside) - this.offset.x) * k;
    this.offset.y += ((open && isNarrow() ? panel.offsetHeight / 2 : 0) - this.offset.y) * k;
    const { width, height, offset, camera } = this;
    if (Math.abs(offset.x) + offset.y > 0.5)
      camera.setViewOffset(width, height, offset.x, offset.y, width, height);
    else if (camera.view?.enabled) camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
}
