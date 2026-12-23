// Blind Justice as a robot: a porcelain caryatid with brass joints. Geometry and its small movements.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const bell = (x, w) => Math.exp(-((x / w) ** 2));
const mix = THREE.MathUtils.lerp;

// Smooth curve through evenly spaced values, v in 0..1.
function curve(vals) {
  const n = vals.length - 1,
    at = (i) => vals[Math.max(0, Math.min(n, i))];
  return (v) => {
    const x = Math.min(0.99999, Math.max(0, v)) * n,
      i = Math.floor(x),
      t = x - i,
      a = at(i - 1),
      b = at(i),
      c = at(i + 1),
      d = at(i + 2);
    return (
      0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
    );
  };
}
// Closed surface from fn(angle, v): angle 0 faces the viewer, v runs from bottom to top.
function shell(fn, nu, nv) {
  const pos = [],
    idx = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i < nu; i++) {
      const p = fn((i / nu) * Math.PI * 2, j / nv);
      pos.push(p.x, p.y, p.z);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * nu + i,
        b = j * nu + ((i + 1) % nu),
        c = a + nu,
        d = b + nu;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const RX = 0.232,
  RY = 0.335,
  RZ = 0.275;
function headAt(a, v, face = 1) {
  const el = (v - 0.5) * Math.PI,
    y = Math.sin(el),
    c = Math.cos(el),
    t = Math.max(0, -y);
  const jaw = 1 - 0.36 * t ** 1.7,
    s = a > Math.PI ? a - 2 * Math.PI : a,
    front = Math.max(0, Math.cos(a));
  const p = V(Math.sin(a) * c * RX * jaw, y * RY, Math.cos(a) * c * RZ * (1 - 0.1 * t));
  if (!face) return p;
  const bridge = y > 0.16 || y < -0.32 ? 0 : y > -0.2 ? (0.16 - y) / 0.36 : (y + 0.32) / 0.12;
  let d =
    0.062 * bridge * bell(s, 0.085 + 0.09 * Math.max(0, bridge)) -
    0.026 * (bell(s - 0.42, 0.24) + bell(s + 0.42, 0.24)) * bell(y - 0.09, 0.13);
  d +=
    0.019 * bell(s, 0.27) * (bell(y + 0.5, 0.045) + 1.1 * bell(y + 0.615, 0.05)) -
    0.012 * bell(s, 0.3) * bell(y + 0.557, 0.02);
  d +=
    0.03 * bell(s, 0.3) * bell(y + 0.86, 0.13) +
    0.012 * (bell(s - 0.72, 0.3) + bell(s + 0.72, 0.3)) * bell(y + 0.2, 0.2);
  p.z += d * front;
  return p;
}
const chestX = curve([0.2, 0.25, 0.32, 0.385, 0.405, 0.37, 0.25, 0.1]),
  chestZ = curve([0.15, 0.175, 0.215, 0.25, 0.245, 0.205, 0.15, 0.09]);
const chestAt = (a, v) => V(Math.sin(a) * chestX(v), 2.44 + 0.84 * v, Math.cos(a) * chestZ(v));
const pleat = (a, n, k) => (Math.abs(Math.cos((a * n) / 2)) ** 0.8 - 0.55) * k;
const gownR = curve([0.8, 0.69, 0.6, 0.53, 0.48, 0.45, 0.41, 0.24]);
const gownAt = (a, v) => {
  const r = gownR(v) * (1 + pleat(a, 26, 0.17 * (1 - v * 0.75)));
  return V(Math.sin(a) * r, 0.31 + 1.9 * v, Math.cos(a) * r * 0.8);
};
const foldR = curve([0.56, 0.515, 0.475, 0.41, 0.26]);
const foldAt = (a, v) => {
  const r = foldR(v) * (1 + pleat(a, 18, 0.13 * (1 - v))),
    hem = 1.62 + 0.085 * Math.cos(a * 9) + 0.13 * Math.cos(a * 2);
  return V(Math.sin(a) * r, mix(hem, 2.24, v), Math.cos(a) * r * 0.82);
};

export function buildRobot({ brass, darkBrass, steel, enamel }) {
  const porcelain = new THREE.MeshPhysicalMaterial({
    color: 0xc4c8c8,
    roughness: 0.34,
    clearcoat: 0.7,
    clearcoatRoughness: 0.2,
    side: THREE.DoubleSide,
  });
  const joint = new THREE.MeshStandardMaterial({ color: 0x24282c, metalness: 0.95, roughness: 0.36 });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xe0a63c,
    metalness: 1,
    roughness: 0.28,
    emissive: 0x3a2204,
  });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x1d4f9e, roughness: 0.82, side: THREE.DoubleSide });
  const blade = new THREE.MeshStandardMaterial({ color: 0xc3ccd2, metalness: 1, roughness: 0.2 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.42, metalness: 0.1 });
  const add = (to, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
    return m;
  };
  const lathe = (pts, seg = 40) =>
    new THREE.LatheGeometry(
      pts.map(([r, y]) => new THREE.Vector2(r, y)),
      seg,
    );
  const ring = (to, mat, rx, rz, tube, y) => {
    const m = add(to, new THREE.TorusGeometry(1, tube / rx, 12, 72), mat, 0, y, 0);
    m.rotation.x = Math.PI / 2;
    m.scale.set(rx, rz, rx);
    return m;
  };

  const root = new THREE.Group(),
    figure = new THREE.Group();
  figure.position.z = -0.45;
  root.add(figure);
  add(
    root,
    lathe(
      [
        [0, 0],
        [1.16, 0],
        [1.16, 0.06],
        [1.1, 0.09],
        [1.1, 0.23],
        [1.14, 0.26],
        [1.14, 0.31],
        [0, 0.31],
      ],
      96,
    ),
    stone,
    0,
    0,
    -0.3,
  );
  {
    const r = add(root, new THREE.TorusGeometry(1.105, 0.012, 10, 120), brass, 0, 0.16, -0.3);
    r.rotation.x = Math.PI / 2;
  }

  // gown
  add(figure, shell(gownAt, 416, 40), porcelain);
  add(figure, shell(foldAt, 288, 20), porcelain);
  ring(figure, brass, 0.272, 0.222, 0.03, 2.235);
  // waist: a visible mechanical spine between gown and chest
  for (let i = 0; i < 4; i++) ring(figure, i % 2 ? darkBrass : joint, 0.2, 0.15, 0.032, 2.29 + i * 0.05);
  add(figure, new THREE.CylinderGeometry(0.17, 0.2, 0.3, 32), joint, 0, 2.35, 0).scale.z = 0.75;
  add(figure, shell(chestAt, 96, 40), porcelain);
  ring(figure, brass, 0.15, 0.125, 0.018, 3.235);

  // the scale's dial lives in the chest
  const dial = new THREE.Group();
  dial.position.set(0, 2.9, 0.262);
  dial.rotation.x = -0.1;
  figure.add(dial);
  {
    const b = add(dial, new THREE.CylinderGeometry(0.178, 0.19, 0.05, 56), brass, 0, 0, -0.02);
    b.rotation.x = Math.PI / 2;
    const f = add(dial, new THREE.CircleGeometry(0.158, 56), enamel, 0, 0, 0.0065);
    f.castShadow = false;
  }
  for (let i = -6; i <= 6; i++) {
    const a = (i * Math.PI) / 18,
      h = i === 0 ? 0.045 : i % 3 ? 0.02 : 0.034,
      r = 0.146 - h / 2;
    const t = add(
      dial,
      new THREE.BoxGeometry(i % 3 ? 0.004 : 0.007, h, 0.002),
      steel,
      Math.sin(a) * r,
      Math.cos(a) * r,
      0.008,
    );
    t.rotation.z = -a;
    t.castShadow = false;
  }
  const needle = new THREE.Group();
  needle.position.z = 0.013;
  dial.add(needle);
  add(needle, new THREE.ConeGeometry(0.0085, 0.15, 8), steel, 0, 0.055, 0).castShadow = false;
  {
    const h = add(needle, new THREE.CylinderGeometry(0.018, 0.018, 0.01, 24), brass);
    h.rotation.x = Math.PI / 2;
  }

  // ---------- limbs ----------
  const UP = V(0, 1, 0);
  function limb(a, b, r0, r1) {
    // two porcelain sleeves over a steel rod
    const g = new THREE.Group(),
      L = a.distanceTo(b);
    g.position.copy(a);
    g.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
    figure.add(g);
    add(g, new THREE.CylinderGeometry(r1 * 0.5, r0 * 0.5, L, 20), joint, 0, L / 2, 0);
    const s = 0.1 * L,
      m = 0.66 * L,
      e = 0.9 * L,
      rm = mix(r0, r1, 0.62);
    add(
      g,
      lathe([
        [r0 * 0.55, s],
        [r0 * 0.88, s + 0.015],
        [r0 * 1.04, s + 0.13 * L],
        [r0 * 1.02, mix(s, m, 0.55)],
        [rm, m - 0.012],
        [rm * 0.6, m],
      ]),
      porcelain,
    );
    add(
      g,
      lathe([
        [rm * 0.6, m + 0.022],
        [rm * 0.98, m + 0.032],
        [r1 * 1.02, e - 0.012],
        [r1 * 0.6, e],
      ]),
      porcelain,
    );
    const c = add(g, new THREE.TorusGeometry(rm * 0.72, 0.012, 10, 40), brass, 0, m + 0.011, 0);
    c.rotation.x = Math.PI / 2;
    return g;
  }
  function hinge(p, r) {
    const g = new THREE.Group();
    g.position.copy(p);
    figure.add(g);
    add(g, new THREE.SphereGeometry(r, 32, 24), joint);
    const c = add(g, new THREE.CylinderGeometry(r * 0.62, r * 0.62, r * 2.12, 32), brass);
    c.rotation.x = Math.PI / 2;
    return g;
  }
  function fist(p, from, side) {
    // closed around a vertical rod at p
    const g = new THREE.Group();
    g.position.copy(p);
    figure.add(g);
    for (let i = 0; i < 4; i++) {
      // each finger: two porcelain segments with a dark knuckle
      const y = 0.075 - i * 0.05,
        k = 1 - Math.abs(i - 1.2) * 0.04;
      for (const [s, len] of [
        [-0.55, 1.5],
        [1.12, 1.3],
      ]) {
        const f = add(g, new THREE.TorusGeometry(0.064 * k, 0.0235, 10, 18, len), porcelain, 0, y, 0);
        f.rotation.set(Math.PI / 2, 0, side > 0 ? Math.PI - s - len : s);
      }
      add(
        g,
        new THREE.SphereGeometry(0.0225, 14, 10),
        joint,
        Math.cos(1.03) * 0.064 * -side,
        y,
        Math.sin(1.03) * 0.064,
      );
    }
    const thumb = add(
      g,
      new THREE.CapsuleGeometry(0.025, 0.085, 6, 14),
      porcelain,
      side * 0.035,
      0.118,
      0.05,
    );
    thumb.rotation.set(0, 0, side * 1.15);
    const palm = add(g, new THREE.SphereGeometry(0.1, 28, 20), porcelain, side * 0.075, -0.005, -0.035);
    palm.scale.set(0.62, 1.1, 0.8);
    const w = from.clone().sub(p).normalize().multiplyScalar(0.15);
    w.x += side * 0.03;
    add(g, new THREE.SphereGeometry(0.058, 24, 18), joint, w.x, w.y, w.z);
    return { hand: g, wrist: w };
  }
  const z = 0.45; // the scale hangs this far in front of the figure
  const [, swordArm] = [
    [V(-0.455, 3.07, 0), V(-0.74, 3.93, 0.02), V(0, 4.9, z), -1],
    [V(0.455, 3.07, 0), V(0.83, 2.42, -0.02), V(0.62, 1.815, z + 0.02), 1],
  ].map(([S, E, H, side]) => {
    const { hand, wrist } = fist(H, E, side),
      W = H.clone().add(wrist);
    const upper = limb(S, E, 0.115, 0.088),
      fore = limb(E, W, 0.1, 0.064),
      elbow = hinge(E, 0.088);
    add(figure, new THREE.SphereGeometry(0.135, 32, 24), joint, S.x, S.y, S.z);
    const cap = add(
      figure,
      new THREE.SphereGeometry(0.19, 48, 24, 0, Math.PI * 2, 0, 1.75),
      porcelain,
      S.x * 1.03,
      S.y + 0.02,
      0,
    );
    cap.rotation.z = side < 0 ? 0.35 : -0.6;
    cap.scale.set(1, 0.92, 0.95);
    const stud = add(
      figure,
      new THREE.TorusGeometry(0.192, 0.009, 8, 64),
      brass,
      cap.position.x,
      cap.position.y,
      0,
    );
    stud.rotation.set(Math.PI / 2, side < 0 ? 0.35 : -0.6, 0);
    stud.scale.set(1, 0.95, 1);
    return { S, E, H, hand, wrist, upper, fore, elbow };
  });

  // sword, point down on the plinth
  const sword = new THREE.Group();
  sword.position.copy(swordArm.H);
  figure.add(sword);
  add(sword, new THREE.CylinderGeometry(0.024, 0.024, 0.34, 18), joint);
  add(sword, new THREE.SphereGeometry(0.044, 24, 18), brass, 0, 0.2, 0);
  {
    const g = add(sword, new THREE.CapsuleGeometry(0.02, 0.38, 6, 16), brass, 0, -0.18, 0);
    g.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) add(sword, new THREE.SphereGeometry(0.031, 18, 14), brass, s * 0.2, -0.18, 0);
  }
  {
    const b = add(sword, new THREE.CylinderGeometry(0.052, 0.046, 1.16, 4, 1), blade, 0, -0.77, 0);
    b.scale.z = 0.24;
    const t = add(sword, new THREE.CylinderGeometry(0.046, 0.001, 0.15, 4, 1), blade, 0, -1.425, 0);
    t.scale.z = 0.24;
    for (const m of [b, t]) m.material.flatShading = true;
  }

  // Lifts the sword off the plinth: two bones, bent at the elbow.
  const { S: SH, E: EL, H: HD } = swordArm,
    L1 = SH.distanceTo(EL),
    L2 = EL.distanceTo(HD.clone().add(swordArm.wrist)),
    UPWARD = V(0, 1, 0),
    w = V(),
    d = V(),
    e = V(),
    pole = V();
  function liftSword(up) {
    swordArm.hand.position.copy(HD);
    swordArm.hand.position.y += up;
    swordArm.hand.position.z += up * 0.12;
    sword.position.copy(swordArm.hand.position);
    w.copy(swordArm.hand.position).add(swordArm.wrist);
    d.subVectors(w, SH);
    const D = Math.min(d.length(), L1 + L2 - 0.001);
    d.normalize();
    const a = (L1 * L1 - L2 * L2 + D * D) / (2 * D);
    pole.subVectors(EL, SH);
    pole.x += up * 0.6;
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    e.copy(SH)
      .addScaledVector(d, a)
      .addScaledVector(pole, Math.sqrt(Math.max(0, L1 * L1 - a * a)));
    swordArm.elbow.position.copy(e);
    swordArm.fore.position.copy(e);
    swordArm.fore.quaternion.setFromUnitVectors(UPWARD, w.sub(e).normalize());
    swordArm.upper.quaternion.setFromUnitVectors(UPWARD, e.sub(SH).normalize());
  }
  const strikeAt = V(HD.x, 0.32, HD.z + figure.position.z);

  // ---------- head ----------
  for (let i = 0; i < 4; i++)
    ring(figure, i % 2 ? brass : joint, 0.094 - i * 0.003, 0.09, 0.024, 3.27 + i * 0.042);
  const head = new THREE.Group();
  head.position.set(0, 3.42, 0);
  figure.add(head);
  const skull = new THREE.Group();
  skull.position.set(0, 0.315, 0.025);
  head.add(skull);
  add(head, new THREE.CylinderGeometry(0.075, 0.085, 0.24, 28), joint, 0, 0.02, -0.02);
  add(
    skull,
    shell((a, v) => headAt(a, v), 220, 150),
    porcelain,
  );
  // hair: cables combed back from the forehead
  for (let i = -7; i <= 7; i++) {
    const a = i * 0.19,
      pts = [];
    for (let k = 0; k <= 22; k++) {
      const b = mix(0.74 - Math.abs(i) * 0.018, 3.5, k / 22),
        r = 1.035 + 0.012 * Math.cos(i * 2.4 + k * 0.5);
      pts.push(
        V(
          Math.sin(a) * RX * r * (0.94 + 0.06 * Math.sin(b)),
          Math.cos(a) * Math.sin(b) * RY * r + Math.abs(Math.sin(a)) * 0.05,
          Math.cos(a) * Math.cos(b) * RZ * r - Math.abs(Math.sin(a)) * 0.02,
        ),
      );
    }
    add(
      skull,
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.0265, 10),
      i % 2 ? brass : darkBrass,
    );
    add(skull, new THREE.SphereGeometry(0.029, 14, 10), joint, pts[0].x, pts[0].y, pts[0].z);
  }
  add(skull, new THREE.SphereGeometry(0.13, 28, 20), darkBrass, 0, 0.02, -0.34);
  // blindfold
  const band = (out) => (a, v) => {
    const p = headAt(a, mix(0.475, 0.605, v) + 0.012 * Math.cos(a) + 0.004 * Math.sin(a * 5), 0);
    const k = out + 0.007 * Math.sin(v * 15 + Math.sin(a * 2) * 1.6) - 0.012 * (2 * v - 1) ** 6;
    p.x += Math.sin(a) * k;
    p.z += Math.cos(a) * (k + 0.012 * bell(a > Math.PI ? a - 2 * Math.PI : a, 0.2));
    return p;
  };
  add(skull, shell(band(0.026), 200, 26), cloth);
  for (const s of [-1, 1]) {
    const d = add(skull, new THREE.CylinderGeometry(0.062, 0.07, 0.03, 36), brass, s * 0.258, -0.055, -0.015);
    d.rotation.z = Math.PI / 2;
    const e = add(
      skull,
      new THREE.CylinderGeometry(0.034, 0.034, 0.045, 28),
      joint,
      s * 0.262,
      -0.055,
      -0.015,
    );
    e.rotation.z = Math.PI / 2;
  }
  add(skull, new THREE.SphereGeometry(0.045, 20, 16), cloth, 0.2, 0.03, -0.2);
  const tails = [
    [0.62, -0.42, 0.075],
    [0.47, -0.66, 0.066],
  ].map(([dx, dy, w], n) => {
    const N = 26,
      g = new THREE.BufferGeometry(),
      arr = new Float32Array((N + 1) * 6),
      idx = [];
    for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    g.setIndex(idx);
    const m = add(skull, g, cloth);
    m.frustumCulled = false;
    return (time, sway) => {
      for (let i = 0; i <= N; i++) {
        const t = i / N,
          wv = Math.sin(t * 6.5 - time * 1.5 + n * 1.9) * 0.05 * t,
          x = 0.2 + dx * t ** 0.85 + sway * t * 0.6,
          y = 0.03 + dy * t ** 1.5 + wv,
          zz = -0.2 + 0.1 * Math.sin(t * 5 - time * 1.1 + n) * t,
          h = w * (0.35 + 0.65 * Math.min(1, t * 3));
        arr.set([x + h * 0.35, y + h * 0.8, zz + 0.02, x - h * 0.35, y - h * 0.8, zz - 0.02], i * 6);
      }
      g.attributes.position.needsUpdate = true;
      g.computeVertexNormals();
    };
  });

  // ---------- cracks mended with gold ----------
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function crack(to, fn, a, v, da, dv, steps, w, lift, fork = true) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const p = fn((a + Math.PI * 4) % (Math.PI * 2), v),
        e = 0.004,
        u = fn((a + e + Math.PI * 4) % (Math.PI * 2), v).sub(p),
        t = fn((a + Math.PI * 4) % (Math.PI * 2), v + e).sub(p);
      pts.push(p.addScaledVector(u.cross(t).normalize(), lift));
      if (fork && i === Math.floor(steps * 0.45))
        crack(to, fn, a, v, da * -0.8, dv * 0.75, Math.floor(steps * 0.5), w * 0.75, lift, false);
      a += da * (0.25 + rnd() * 1.5) * (rnd() > 0.24 ? 1 : -0.7);
      v += dv * (0.4 + rnd() * 1.2);
    }
    add(
      to,
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), steps * 5, w, 6),
      gold,
    ).castShadow = false;
  }
  crack(skull, headAt, 0.98, 0.45, -0.036, -0.021, 13, 0.0032, 0.0005);
  crack(figure, chestAt, 5.62, 0.9, 0.034, -0.04, 13, 0.0045, 0.001);
  crack(figure, foldAt, 0.25, 0.9, -0.035, -0.055, 13, 0.005, 0.002);
  crack(figure, gownAt, 5.9, 0.62, 0.02, -0.04, 14, 0.0055, 0.002);
  crack(figure, gownAt, 0.75, 0.05, -0.012, 0.035, 12, 0.005, 0.002);

  head.rotation.order = 'YXZ';
  const gaze = { on: 0, yaw: 0, pitch: 0 },
    eye = V();
  let lean = 0,
    turn = 0;
  // look: a point in the world she turns to, or null.
  function update(tilt, vel, max, time, dt, look = null) {
    const k = Math.min(1, dt * 2.2),
      q = Math.min(1, dt * 6),
      r = tilt / max;
    needle.rotation.z = THREE.MathUtils.clamp(r, -1, 1) * (Math.PI / 3);
    // She cannot see the pans, so she listens: the head inclines towards the heavier one.
    lean += (r * 0.13 - lean) * k;
    turn += (-r * 0.2 - turn) * k;
    if (look) {
      eye.subVectors(look, skull.getWorldPosition(eye));
      const yaw = Math.atan2(eye.x, eye.z),
        behind = Math.abs(yaw) > 2.3; // no owl turns
      gaze.yaw += ((behind ? 0 : THREE.MathUtils.clamp(yaw, -1.05, 1.05)) - gaze.yaw) * q;
      gaze.pitch +=
        ((behind ? 0 : THREE.MathUtils.clamp(-Math.atan2(eye.y, Math.hypot(eye.x, eye.z)), -0.42, 0.42)) -
          gaze.pitch) *
        q;
    }
    gaze.on += ((look ? 1 : 0) - gaze.on) * Math.min(1, dt * 4);
    head.rotation.set(
      mix(0.05, gaze.pitch, gaze.on) + Math.sin(time * 0.55) * 0.008,
      mix(turn, gaze.yaw, gaze.on) + Math.sin(time * 0.31) * 0.014,
      lean * (1 - 0.5 * gaze.on),
    );
    for (const t of tails) t(time, -vel * 0.5);
    return head.rotation.y + head.rotation.x;
  }
  return { root, update, liftSword, strikeAt };
}
