// Pours the sand of every view once, with real physics, and stores where each grain came to rest:
// site/data/pile-<view>.json. The page only animates the fall, so it needs no physics engine and no strong processor.
import fs from 'node:fs';
import path from 'node:path';
import RAPIER from '@dimforge/rapier3d-compat';
import { ROOT } from './lib.mjs';
import { PAN_R, bowlProfile, filesOf, massOf, newsOf, pourOrder, unitRadius } from '../src/grains.js';

const DATA = path.join(ROOT, 'site', 'data');
const POUR_SECONDS = 11;
const SETTLE_SECONDS = 3.2;
const OFFSET = { war: -10, peace: 10 }; // the pans stand far apart in one world

function randomFrom(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** The pan as a triangle mesh, with a wall above the rim that keeps bouncing grains inside. */
function panCollider() {
  const profile = [...bowlProfile(12), [PAN_R, 0.5], [PAN_R * 1.02, 3.2]];
  const around = 40;
  const points = [];
  const faces = [];
  for (const [r, y] of profile) {
    for (let s = 0; s < around; s++) {
      const a = (s / around) * Math.PI * 2;
      points.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  }
  for (let i = 0; i < profile.length - 1; i++) {
    for (let s = 0; s < around; s++) {
      const a = i * around + s;
      const b = i * around + ((s + 1) % around);
      if (i) faces.push(a, b, a + around);
      faces.push(b, b + around, a + around);
    }
  }
  return RAPIER.ColliderDesc.trimesh(new Float32Array(points), new Uint32Array(faces)).setFriction(0.9);
}

/** @returns {number[]} x, y, z of every grain in tenths of a millimetre, in the order of pourOrder() */
export function settle(news, groups) {
  const random = randomFrom(7);
  const unit = unitRadius(news, groups);
  const grains = pourOrder(news).map((n) => ({ pan: n.pan, r: unit * Math.cbrt(massOf(n, groups)) }));
  const world = new RAPIER.World({ x: 0, y: -9.8, z: 0 });
  world.timestep = 1 / 60;
  world.numSolverIterations = 2;
  for (const pan of ['war', 'peace']) world.createCollider(panCollider().setTranslation(OFFSET[pan], 0, 0));

  const drop = (g, clock) => {
    const a = random() * Math.PI * 2;
    const d = Math.sqrt(random()) * 0.42;
    const body = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(OFFSET[g.pan] + Math.cos(a) * d, 1.35 + random() * 0.5, Math.sin(a) * d)
      .setLinvel(0, -1.5, 0)
      .setAngularDamping(7)
      .setLinearDamping(0.8);
    g.body = world.createRigidBody(body);
    g.born = clock;
    world.createCollider(
      RAPIER.ColliderDesc.ball(g.r * 0.96)
        .setFriction(0.85)
        .setRestitution(0.05),
      g.body,
    );
  };

  let falling = [];
  for (let clock = 0, next = 0; clock < POUR_SECONDS + SETTLE_SECONDS; clock += world.timestep) {
    const due = Math.min(grains.length, Math.floor((clock / POUR_SECONDS) * grains.length));
    for (; next < due; next++) {
      drop(grains[next], clock);
      falling.push(grains[next]);
    }
    world.step();
    falling = falling.filter((g) => {
      const at = g.body.translation();
      if (at.y < -1.2) {
        g.body.setTranslation({ x: OFFSET[g.pan], y: 1.4, z: 0 }, true);
        g.body.setLinvel({ x: 0, y: -1, z: 0 }, true);
      }
      // A grain that has come to rest becomes a fixed support, or every step would solve the whole pile again.
      const age = clock - g.born;
      const v = g.body.linvel();
      if (age <= 1.3 || (v.x ** 2 + v.y ** 2 + v.z ** 2 >= 0.004 && age <= 4)) return true;
      g.body.setBodyType(RAPIER.RigidBodyType.Fixed, false);
      return false;
    });
  }
  const places = grains.flatMap((g) => {
    const at = g.body.translation();
    return [at.x - OFFSET[g.pan], at.y, at.z].map((v) => Math.round(v * 1e4));
  });
  world.free();
  return places;
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA, `${f}.json`), 'utf8'));
  await RAPIER.init();
  const { years, groups } = read('index');
  const news = new Map(years.map((y) => [y, read(y)]));
  for (const view of ['all', 'now', ...years]) {
    const places = settle(
      newsOf(
        view,
        filesOf(view, years).flatMap((y) => news.get(y)),
      ),
      groups,
    );
    fs.writeFileSync(path.join(DATA, `pile-${view}.json`), JSON.stringify(places));
    console.log(`Насипано «${view}»: ${places.length / 3} піщинок`);
  }
}
