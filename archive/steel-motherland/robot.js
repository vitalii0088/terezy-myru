// Blind Justice as a robot, after Kyiv's Motherland monument: welded steel sheets, a raised sword that
// carries the scale, a shield with the trident. Geometry and its small movements.
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const bell = (x, w) => Math.exp(-((x / w) ** 2));
const mix = THREE.MathUtils.lerp, step = THREE.MathUtils.smoothstep;
const signed = (a) => (a > Math.PI ? a - TAU : a); // angle measured from the front, -PI..PI

// Smooth curve through evenly spaced values, v in 0..1.
function curve(vals) {
  const n = vals.length - 1, at = (i) => vals[Math.max(0, Math.min(n, i))];
  return (v) => {
    const x = Math.min(0.99999, Math.max(0, v)) * n, i = Math.floor(x), t = x - i, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
  };
}
// Surface from fn(p, v), v running from bottom to top. Closed: p is the angle, 0 facing the viewer. Open: p runs -1..1.
function shell(fn, nu, nv, { closed = true, tile = [3, 3] } = {}) {
  const pos = [], uv = [], idx = [], w = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(closed ? ((i % nu) / nu) * TAU : (i / nu) * 2 - 1, j / nv); pos.push(p.x, p.y, p.z); uv.push((i / nu) * tile[0], (j / nv) * tile[1]); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) { const n = g.attributes.normal, p = V(), q = V(); for (let j = 0; j <= nv; j++) { const a = j * w, b = a + nu; p.fromBufferAttribute(n, a).add(q.fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, p.x, p.y, p.z); n.setXYZ(b, p.x, p.y, p.z); } }
  return g;
}

// Steel sheets of slightly different tone, welded in staggered rows.
function sheets(kind) {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); let s = 23; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const rows = 8, h = N / rows;
  for (let r = 0; r < rows; r++) {
    let x = 0; const cuts = []; while (x < N) { cuts.push(x); x += h * (0.75 + rnd() * 0.9); } if (N - cuts.at(-1) < h * 0.5) cuts.pop(); cuts.push(N);
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], w = cuts[i + 1] - a, tone = kind === 'map' ? 216 + rnd() * 36 : 104 + rnd() * 44;
      g.fillStyle = `rgb(${tone},${tone},${tone})`; g.fillRect(a, r * h, w, h);
      for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},.028)`; g.fillRect(a, r * h + rnd() * h, w, 1 + rnd() * 3); } // brushing
      g.strokeStyle = kind === 'map' ? 'rgba(70,78,86,.6)' : 'rgba(215,215,215,.7)'; g.lineWidth = 2; g.strokeRect(a, r * h, w, h);
      g.fillStyle = kind === 'map' ? 'rgba(60,66,72,.7)' : 'rgba(210,210,210,.8)'; for (const [u, v] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]]) { g.beginPath(); g.arc(a + u, r * h + v, 2.3, 0, TAU); g.fill(); }
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (kind === 'map') t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- head ----------
const RX = 0.236, RY = 0.33, RZ = 0.275;
function headAt(a, v, face = 1) {
  const el = (v - 0.5) * Math.PI, y = Math.sin(el), c = Math.cos(el), t = Math.max(0, -y);
  const jaw = 1 - 0.27 * t ** 2.1, s = signed(a), front = Math.max(0, Math.cos(a));
  const p = V(Math.sin(a) * c * RX * jaw, y * RY, Math.cos(a) * c * RZ * (1 - 0.06 * t));
  if (!face) return p;
  const bridge = y > 0.2 || y < -0.34 ? 0 : y > -0.22 ? (0.2 - y) / 0.42 : (y + 0.34) / 0.12;
  let d = 0.064 * bridge * bell(s, 0.09 + 0.1 * Math.max(0, bridge)) - 0.028 * (bell(s - 0.42, 0.24) + bell(s + 0.42, 0.24)) * bell(y - 0.09, 0.13);
  d += 0.023 * bell(s, 0.3) * (bell(y + 0.5, 0.045) + 1.15 * bell(y + 0.625, 0.055)) - 0.015 * bell(s, 0.34) * bell(y + 0.557, 0.02) - 0.012 * bell(s, 0.3) * bell(y + 0.73, 0.05);
  d += 0.034 * bell(s, 0.34) * bell(y + 0.87, 0.12) + 0.02 * (bell(s - 0.74, 0.28) + bell(s + 0.74, 0.28)) * bell(y + 0.16, 0.17);
  p.z += d * front; return p;
}

// ---------- robe ----------
// Deep vertical folds of uneven width, as on the monument: broad ridges, narrow dark valleys.
const fold = (a) => 0.52 * Math.cos(9 * a + 1.5 * Math.sin(2 * a)) + 0.33 * Math.cos(16 * a + 0.8 + Math.sin(3 * a)) + 0.15 * Math.cos(29 * a);
const ridge = (a) => { const f = fold(a); return f > 0 ? f ** 0.8 * 0.7 : f; };
const gownR = curve([0.84, 0.75, 0.66, 0.585, 0.53, 0.49, 0.455, 0.4, 0.3]);
function gownAt(a, v) {
  const s = signed(a), low = 1 - v, knee = bell(s - 0.46, 0.36) * bell(v - 0.5, 0.24), leg = bell(s - 0.42, 0.3) * step(v, 0.02, 0.4) * step(1 - v, 0.05, 0.4);
  const r = gownR(v) * (1 + ridge(a + low * 0.22) * (0.035 + 0.15 * low ** 0.8) * (1 - 0.72 * leg));
  const wind = low ** 2 * 0.17 * (1 + 0.5 * Math.max(0, Math.sin(a)));
  return V(Math.sin(a) * r + wind, 0.31 + 1.97 * v + 0.05 * low * Math.max(0, Math.sin(a)), Math.cos(a) * r * 0.8 + 0.13 * knee);
}
const foldR = curve([0.57, 0.53, 0.49, 0.43, 0.3]);
function overAt(a, v) { // hip-length overfold with a hanging, uneven hem
  const s = signed(a), r = foldR(v) * (1 + ridge(a * 1 + 0.5 + (1 - v) * 0.15) * 0.15 * (1 - v) ** 0.7), hem = 1.64 + 0.07 * fold(a + 0.5) - 0.2 * bell(s - 1.35, 0.5) - 0.16 * bell(s + 1.5, 0.45) + 0.07 * bell(s, 0.6);
  return V(Math.sin(a) * r + 0.05 * (1 - v) ** 2, mix(hem, 2.28, v), Math.cos(a) * r * 0.82);
}
const chestX = curve([0.285, 0.295, 0.335, 0.385, 0.42, 0.435, 0.4, 0.28, 0.12]), chestZ = curve([0.215, 0.215, 0.225, 0.24, 0.24, 0.225, 0.19, 0.145, 0.095]);
function chestAt(a, v) { // draped cloth: folds fall from both shoulders to the belt
  const s = signed(a), y = 2.26 + 1.02 * v, f = Math.max(0, Math.cos(a)), bust = (bell(s - 0.62, 0.42) + bell(s + 0.62, 0.42)) * bell(v - 0.52, 0.16);
  const drape = Math.sin(46 * (v - 0.2 * Math.abs(s)) + 1.2 * Math.sin(3 * s)) * 0.0085 * step(v, 0.12, 0.4) * (1 - step(v, 0.86, 0.97)) + 0.012 * fold(a) * (1 - step(v, 0.1, 0.5));
  const k = 1 + (drape + 0.012 * bell(v - 0.52, 0.2)) / 0.3;
  return V(Math.sin(a) * chestX(v) * k, y, Math.cos(a) * chestZ(v) * k + 0.066 * bust * f);
}
function mantleAt(p, v) { // cloak behind the figure, caught by the wind
  const low = 1 - v, w = mix(0.72, 0.36, v ** 0.7), wave = Math.cos(p * 11 + low * 1.6) * 0.075 * low ** 0.6 + Math.cos(p * 23) * 0.02 * low;
  return V(p * w + 0.36 * low ** 1.8 + 0.05 * low * Math.sin(p * 5), mix(0.78 + 0.16 * p * p + 0.05 * Math.cos(p * 11), 3.2, v), -0.17 - 0.33 * low ** 0.7 + wave + 0.1 * p * p * v);
}

const TRIDENT = ['M5.985561 78.82382a104.079383 104.079383 0 0 0 14.053598 56.017033 55 55 0 0 1-13.218774 70.637179A20 20 0 0 0 0 212.5a20 20 0 0 0-6.820384-7.021968 55 55 0 0 1-13.218774-70.637179A104.079383 104.079383 0 0 0-5.98556 78.82382l-1.599642-45.260519A30.103986 30.103986 0 0 1 0 12.5a30.103986 30.103986 0 0 1 7.585202 21.063301zM5 193.624749a45 45 0 0 0 6.395675-53.75496A114.079383 114.079383 0 0 1 0 112.734179a114.079383 114.079383 0 0 1-11.395675 27.13561A45 45 0 0 0-5 193.624749V162.5H5z',
  'M27.779818 75.17546A62.64982 62.64982 0 0 1 60 27.5v145H0l-5-10a22.5 22.5 0 0 1 17.560976-21.95122l14.634147-3.292683a10 10 0 1 0-4.427443-19.503751zm5.998315 34.353887a20 20 0 0 1-4.387889 37.482848l-14.634146 3.292683A12.5 12.5 0 0 0 5 162.5h45V48.265462a52.64982 52.64982 0 0 0-12.283879 28.037802zM42 122.5h10v10H42z'];

export function buildRobot({ brass, darkBrass, steel, enamel }) {
  const map = sheets('map'), rough = sheets('rough');
  const plate = new THREE.MeshStandardMaterial({ color: 0xb4bcc2, metalness: 0.92, roughness: 0.62, map, roughnessMap: rough, bumpMap: map, bumpScale: 0.6, envMapIntensity: 1.75, side: THREE.DoubleSide });
  const face = new THREE.MeshStandardMaterial({ color: 0xc6cdd2, metalness: 0.88, roughness: 0.36, envMapIntensity: 1.7 });
  const cloak = plate.clone(); cloak.color.set(0x828b93); cloak.envMapIntensity = 1.3;
  const joint = new THREE.MeshStandardMaterial({ color: 0x22262a, metalness: 0.95, roughness: 0.36, envMapIntensity: 1.3 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe0a63c, metalness: 1, roughness: 0.28, emissive: 0x3a2204 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x1d4f9e, roughness: 0.82, side: THREE.DoubleSide });
  const blade = new THREE.MeshStandardMaterial({ color: 0xd4dce1, metalness: 1, roughness: 0.2, envMapIntensity: 1.8, flatShading: true });
  const stone = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.42, metalness: 0.1 });
  const add = (to, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const ring = (to, mat, rx, rz, tube, y) => { const m = add(to, new THREE.TorusGeometry(1, tube / rx, 12, 72), mat, 0, y, 0); m.rotation.x = Math.PI / 2; m.scale.set(rx, rz, rx); return m; };

  const root = new THREE.Group(), figure = new THREE.Group(); figure.position.z = -0.45; root.add(figure);
  add(root, lathe([[0, 0], [1.16, 0], [1.16, 0.06], [1.1, 0.09], [1.1, 0.23], [1.14, 0.26], [1.14, 0.31], [0, 0.31]], 96), stone, 0, 0, -0.3);
  { const r = add(root, new THREE.TorusGeometry(1.105, 0.012, 10, 120), brass, 0, 0.16, -0.3); r.rotation.x = Math.PI / 2; }

  // robe
  add(figure, shell(mantleAt, 120, 60, { closed: false, tile: [2, 3] }), cloak);
  add(figure, shell(gownAt, 420, 70, { tile: [3, 2] }), plate);
  add(figure, shell(overAt, 320, 30, { tile: [3, 0.7] }), plate);
  add(figure, shell(chestAt, 220, 110, { tile: [2, 0.9] }), plate);
  for (const [i, m] of [darkBrass, brass, joint, brass, darkBrass].entries()) ring(figure, m, 0.302 - Math.abs(i - 2) * 0.003, 0.23, i === 2 ? 0.02 : 0.015, 2.245 + i * 0.027);

  // the scale's dial, worn on the breast
  const dial = new THREE.Group(); dial.position.set(0, 2.93, 0.262); dial.rotation.x = -0.12; dial.scale.setScalar(0.8); figure.add(dial);
  { const b = add(dial, new THREE.CylinderGeometry(0.178, 0.19, 0.07, 56), brass, 0, 0, -0.03); b.rotation.x = Math.PI / 2; const f = add(dial, new THREE.CircleGeometry(0.158, 56), enamel, 0, 0, 0.0065); f.castShadow = false; }
  for (let i = -6; i <= 6; i++) { const a = (i * Math.PI) / 18, h = i === 0 ? 0.045 : i % 3 ? 0.02 : 0.034, r = 0.146 - h / 2; const t = add(dial, new THREE.BoxGeometry(i % 3 ? 0.004 : 0.007, h, 0.002), steel, Math.sin(a) * r, Math.cos(a) * r, 0.008); t.rotation.z = -a; t.castShadow = false; }
  const needle = new THREE.Group(); needle.position.z = 0.013; dial.add(needle);
  add(needle, new THREE.ConeGeometry(0.0085, 0.15, 8), steel, 0, 0.055, 0).castShadow = false; { const h = add(needle, new THREE.CylinderGeometry(0.018, 0.018, 0.01, 24), brass); h.rotation.x = Math.PI / 2; }

  // ---------- arms ----------
  const UP = V(0, 1, 0);
  const along = (a, b) => { const g = new THREE.Group(); g.position.copy(a); g.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); figure.add(g); return [g, a.distanceTo(b)]; };
  function limb(a, b, r0, r1, belly = 1.1) { // two steel sleeves over a dark rod, with a muscle's swell
    const [g, L] = along(a, b), radius = curve([r0 * 0.9, r0 * belly, r0 * belly * 0.98, mix(r0, r1, 0.62), r1 * 1.04, r1]);
    add(g, new THREE.CylinderGeometry(r1 * 0.55, r0 * 0.55, L, 20), joint, 0, L / 2, 0);
    for (const [s, e] of [[0.08, 0.66], [0.685, 0.93]]) { const pts = [[radius(s) * 0.6, s * L]]; for (let i = 0; i <= 14; i++) { const t = mix(s, e, i / 14); pts.push([radius(t), t * L + (i === 0 ? 0.008 : i === 14 ? -0.008 : 0)]); } pts.push([radius(e) * 0.6, e * L]); add(g, lathe(pts, 48), face); }
    const c = add(g, new THREE.TorusGeometry(radius(0.67) * 0.82, 0.011, 10, 40), brass, 0, 0.672 * L, 0); c.rotation.x = Math.PI / 2;
  }
  function sleeve(a, b, r0, r1, part) { // short cloth sleeve, pleated along the arm
    const [g, L] = along(a, b);
    const pleat = (t) => 0.6 * Math.cos(7 * t + Math.sin(2 * t)) + 0.4 * Math.cos(12 * t + 1);
    add(g, shell((t, v) => { const k = 1 - v, dome = Math.sqrt(1 - (1 - Math.min(1, k / 0.3)) ** 2), r = mix(r0, r1, k) * dome * (1 + 0.075 * k * pleat(t)); return V(Math.sin(t) * r, L * part * k + 0.012 * k * pleat(t), Math.cos(t) * r); }, 160, 40, { tile: [1, 0.4] }), plate);
  }
  function hinge(p, r) { add(figure, new THREE.SphereGeometry(r, 32, 24), joint, p.x, p.y, p.z); const c = add(figure, new THREE.CylinderGeometry(r * 0.62, r * 0.62, r * 2.12, 32), brass, p.x, p.y, p.z); c.rotation.x = Math.PI / 2; }
  function fist(p, from, side) { // closed around a vertical rod at p
    const g = new THREE.Group(); g.position.copy(p); figure.add(g);
    for (let i = 0; i < 4; i++) { const y = 0.075 - i * 0.05, k = 1 - Math.abs(i - 1.2) * 0.04;
      for (const [s, len] of [[-0.55, 1.5], [1.12, 1.3]]) { const f = add(g, new THREE.TorusGeometry(0.064 * k, 0.0245, 10, 18, len), face, 0, y, 0); f.rotation.set(Math.PI / 2, 0, side > 0 ? Math.PI - s - len : s); }
      add(g, new THREE.SphereGeometry(0.0235, 14, 10), joint, Math.cos(1.03) * 0.064 * -side, y, Math.sin(1.03) * 0.064); }
    const thumb = add(g, new THREE.CapsuleGeometry(0.026, 0.085, 6, 14), face, side * 0.035, 0.118, 0.05); thumb.rotation.set(0, 0, side * 1.15);
    const palm = add(g, new THREE.SphereGeometry(0.1, 28, 20), face, side * 0.075, -0.005, -0.035); palm.scale.set(0.62, 1.1, 0.8);
    const w = from.clone().sub(p).normalize().multiplyScalar(0.15); w.x += side * 0.03; add(g, new THREE.SphereGeometry(0.06, 24, 18), joint, w.x, w.y, w.z);
    return p.clone().add(w);
  }
  const z = 0.45; // the scale hangs this far in front of the figure
  const sword = { S: V(-0.4, 3.08, 0), E: V(-0.73, 3.92, 0.02), H: V(0, 4.9, z) }, guard = { S: V(0.4, 3.08, 0), E: V(0.97, 2.92, 0.02), H: V(1.14, 3.58, 0.17) };
  for (const [{ S, E, H }, side] of [[sword, -1], [guard, 1]]) {
    const W = fist(H, E, side); limb(S, E, 0.13, 0.098); limb(E, W, 0.108, 0.066, 1.12); hinge(E, 0.095);
    sleeve(S.clone().lerp(E, -0.2), E, 0.172, 0.196, side < 0 ? 0.56 : 0.64);
  }

  // the raised sword: its hilt carries the beam, its blade points at the sky
  { const g = new THREE.Group(); g.position.set(0, 0, z); figure.add(g);
    const q = add(g, new THREE.CapsuleGeometry(0.022, 0.42, 6, 16), brass, 0, 5.065, 0); q.rotation.z = Math.PI / 2; for (const s of [-1, 1]) add(g, new THREE.SphereGeometry(0.034, 18, 14), brass, s * 0.225, 5.065, 0);
    const b = add(g, new THREE.CylinderGeometry(0.05, 0.066, 0.74, 4, 1), blade, 0, 5.455, 0), t = add(g, new THREE.CylinderGeometry(0.0005, 0.05, 0.17, 4, 1), blade, 0, 5.91, 0); b.scale.z = t.scale.z = 0.24; }

  // shield with the trident
  { const g = new THREE.Group(); g.position.set(1.17, 3.62, 0.235); g.rotation.set(-0.06, 0.16, -0.05); figure.add(g);
    const W = 0.4, top = 0.5, bottom = 0.62, bulge = (x, y) => 0.1 * (1 - (x / W) ** 2 * 0.75 - (y / bottom) ** 2 * 0.35);
    const half = (y) => (y > -0.12 ? W : W * Math.sqrt(Math.max(0, 1 - ((-0.12 - y) / (bottom - 0.12)) ** 1.9)));
    const at = (p, v, out = 0) => { const y = mix(-bottom, top + 0.045 * (1 - p * p), v), x = p * half(y); return V(x, y, bulge(x, y) + out); };
    add(g, shell((p, v) => at(p, v), 60, 80, { closed: false, tile: [0.7, 0.85] }), plate);
    const edge = []; for (let i = 0; i <= 40; i++) edge.push(at(-1, 1 - i / 40)); for (let i = 1; i <= 40; i++) edge.push(at(1, i / 40)); for (let i = 1; i < 14; i++) edge.push(at(1 - (i / 14) * 2, 1));
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true, 'catmullrom', 0.2), 260, 0.022, 10, true), brass);
    add(g, new THREE.CylinderGeometry(0.03, 0.03, 0.36, 18), joint, -0.03, -0.04, -0.065); for (const y of [-0.21, 0.13]) { const b = add(g, new THREE.CylinderGeometry(0.022, 0.022, 0.16, 14), joint, -0.03, y, 0.005); b.rotation.x = Math.PI / 2; }
    const k = 0.72 / 200, bent = (geo) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * k, y = (112 - p.getY(i)) * k - 0.03; p.setXYZ(i, x, y, bulge(x, y) + 0.012 + p.getZ(i) * k); } geo.computeVertexNormals(); return geo; };
    const parsed = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${TRIDENT[0]}"/><path d="${TRIDENT[1]}"/></svg>`);
    const goldFlat = gold.clone(); goldFlat.side = THREE.DoubleSide;
    parsed.paths.forEach((path, i) => { for (const s of path.toShapes()) for (const m of i ? [1, -1] : [1]) { const e = new THREE.ExtrudeGeometry(s, { depth: 6, bevelEnabled: false, curveSegments: 14 }); if (m < 0) e.scale(-1, 1, 1); add(g, bent(e), goldFlat); } });
  }

  // ---------- head ----------
  add(figure, lathe([[0.135, 3.2], [0.118, 3.25], [0.1, 3.31], [0.094, 3.4], [0.1, 3.47]], 40), joint).scale.z = 0.95;
  for (let i = 0; i < 3; i++) ring(figure, i === 1 ? brass : face, 0.112 - i * 0.005, 0.106 - i * 0.004, 0.02, 3.3 + i * 0.043);
  ring(figure, brass, 0.165, 0.135, 0.017, 3.235);
  const head = new THREE.Group(); head.position.set(0, 3.42, 0); figure.add(head);
  const skull = new THREE.Group(); skull.position.set(0, 0.3, 0.025); head.add(skull);
  add(head, new THREE.CylinderGeometry(0.075, 0.09, 0.24, 28), joint, 0, 0.02, -0.02);
  add(skull, shell((a, v) => headAt(a, v), 220, 150), face);
  // Hair: steel strands swept back from a centre parting, held by a plaited wreath.
  for (const side of [-1, 1]) for (let i = 0; i < 10; i++) {
    const pts = []; for (let k = 0; k <= 20; k++) { const t = k / 20, th = mix(Math.max(0.02, (i - 3) * 0.13), 2.5 - i * 0.09, t), el = mix(1.02 - i * 0.088, 0.28 - i * 0.075, t ** 0.9) + 0.03 * Math.sin(t * 9 + i), r = 0.9 + 0.145 * step(t, 0, 0.12) * step(1 - t, 0, 0.12) + 0.018 * Math.sin(t * 11 + i * 1.7); pts.push(V(side * Math.sin(th) * Math.cos(el) * RX * r, Math.sin(el) * RY * r, Math.cos(th) * Math.cos(el) * RZ * r)); }
    add(skull, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, 0.024, 8), i % 3 === 1 ? darkBrass : cloak);
  }
  add(skull, shell((a, v) => { const p = headAt(a, mix(0.62, 1, v), 0); return p.multiplyScalar(1.02).add(V(0, 0, -0.02)); }, 80, 20), cloak);
  for (let k = 0; k < 3; k++) { const pts = []; for (let i = 0; i < 110; i++) { const t = (i / 110) * TAU, q = t * 13 + (k * TAU) / 3, out = 0.03 + 0.022 * Math.cos(q), c = Math.cos(0.62 - 0.2 * Math.cos(t)); pts.push(V(Math.sin(t) * (RX * 0.93 * c * 1.12 + out), 0.19 + 0.045 * Math.cos(t) + 0.024 * Math.sin(q * 2), Math.cos(t) * (RZ * 0.93 * c * 1.12 + out) - 0.015)); } add(skull, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 440, 0.0195, 8, true), k === 1 ? gold : brass); }
  { const bun = add(skull, new THREE.SphereGeometry(0.125, 28, 20), cloak, 0, 0.0, -0.3); bun.scale.set(1, 0.9, 0.8); }
  // blindfold
  const band = (out) => (a, v) => { const p = headAt(a, mix(0.468, 0.6, v) + 0.012 * Math.cos(a) + 0.004 * Math.sin(a * 5), 0), k = out + 0.007 * Math.sin(v * 15 + Math.sin(a * 2) * 1.6) - 0.012 * (2 * v - 1) ** 6; p.x += Math.sin(a) * k; p.z += Math.cos(a) * (k + 0.012 * bell(signed(a), 0.2)); return p; };
  add(skull, shell(band(0.032), 200, 26), cloth);
  for (const s of [-1, 1]) { const d = add(skull, new THREE.CylinderGeometry(0.052, 0.06, 0.03, 36), brass, s * 0.26, -0.07, -0.02); d.rotation.z = Math.PI / 2; const e = add(skull, new THREE.CylinderGeometry(0.028, 0.028, 0.045, 28), joint, s * 0.264, -0.07, -0.02); e.rotation.z = Math.PI / 2; }
  add(skull, new THREE.SphereGeometry(0.045, 20, 16), cloth, 0.2, 0.02, -0.2);
  const tails = [[0.44, -0.13, 0.07], [0.4, -0.34, 0.062]].map(([dx, dy, w], n) => {
    const N = 26, g = new THREE.BufferGeometry(), arr = new Float32Array((N + 1) * 6), idx = []; for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); g.setIndex(idx); const m = add(skull, g, cloth); m.frustumCulled = false;
    return (time, sway) => {
      for (let i = 0; i <= N; i++) { const t = i / N, wv = Math.sin(t * 6.5 - time * 1.5 + n * 1.9) * 0.05 * t, x = 0.2 + dx * t ** 0.85 + sway * t * 0.6, y = 0.02 + dy * t ** 1.5 + wv, zz = -0.2 - 0.12 * t + 0.1 * Math.sin(t * 5 - time * 1.1 + n) * t, h = w * (0.35 + 0.65 * Math.min(1, t * 3)); arr.set([x + h * 0.35, y + h * 0.8, zz + 0.02, x - h * 0.35, y - h * 0.8, zz - 0.02], i * 6); }
      g.attributes.position.needsUpdate = true; g.computeVertexNormals();
    };
  });

  // ---------- cracks mended with gold ----------
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function crack(to, fn, a, v, da, dv, steps, w, lift, fork = true) {
    const pts = [], A = (x) => (x + TAU * 2) % TAU;
    for (let i = 0; i <= steps; i++) { const p = fn(A(a), v), e = 0.004, u = fn(A(a + e), v).sub(p), t = fn(A(a), v + e).sub(p); pts.push(p.addScaledVector(u.cross(t).normalize(), lift)); if (fork && i === Math.floor(steps * 0.45)) crack(to, fn, a, v, da * -0.8, dv * 0.75, Math.floor(steps * 0.5), w * 0.75, lift, false); a += da * (0.25 + rnd() * 1.5) * (rnd() > 0.24 ? 1 : -0.7); v += dv * (0.4 + rnd() * 1.2); }
    add(to, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), steps * 5, w, 6), gold).castShadow = false;
  }
  crack(skull, headAt, 0.98, 0.44, -0.036, -0.021, 13, 0.0034, 0.0005);
  crack(figure, gownAt, 5.9, 0.6, 0.016, -0.036, 16, 0.006, 0.004);

  let lean = 0, turn = 0;
  function update(tilt, vel, max, time, dt) {
    const k = Math.min(1, dt * 2.2), r = tilt / max;
    needle.rotation.z = THREE.MathUtils.clamp(r, -1, 1) * (Math.PI / 3);
    // She cannot see the pans, so she listens: the head inclines towards the heavier one.
    lean += (r * 0.12 - lean) * k; turn += (-r * 0.2 - turn) * k;
    head.rotation.set(0.02 + Math.sin(time * 0.55) * 0.008, turn + Math.sin(time * 0.31) * 0.014, lean);
    for (const t of tails) t(time, -vel * 0.5);
  }
  return { root, update };
}
