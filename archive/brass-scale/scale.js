// The brass balance: geometry only. Units are arbitrary; the table top is y = 0.
import * as THREE from 'three';

export const PIVOT_Y = 4.55, ARM = 2.5, DROP = 2.75, PAN_R = 1.16, PAN_D = 0.46;

// Tarnish: brown and green-black blotches with fine scratches, tiled over all the brass.
function patina(rough) {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'); let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = rough ? '#6a6a6a' : '#f2e6cf'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 420; i++) {
    const x = rnd() * N, y = rnd() * N, r = 5 + rnd() ** 2 * 62, a = 0.08 + rnd() * 0.2, tone = rough ? '225,225,225' : rnd() > 0.3 ? '74,46,18' : '46,66,48';
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); q.addColorStop(0, `rgba(${tone},${a})`); q.addColorStop(1, `rgba(${tone},0)`); g.fillStyle = q; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); }
  }
  for (let i = 0; i < 160; i++) { const x = rnd() * N, y = rnd() * N, a = rnd() * 6.3, l = 8 + rnd() * 50; g.strokeStyle = rough ? 'rgba(30,30,30,.35)' : 'rgba(255,238,190,.28)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (!rough) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const tarnish = patina(false), wear = patina(true);
const brass = new THREE.MeshStandardMaterial({ color: 0xb07f34, metalness: 1, roughness: 0.62, map: tarnish, roughnessMap: wear, bumpMap: wear, bumpScale: 0.6 });
const beamBrass = brass.clone(); beamBrass.color.set(0x93682a); beamBrass.envMapIntensity = 0.8;
const darkBrass = new THREE.MeshStandardMaterial({ color: 0x5e421c, metalness: 1, roughness: 0.5 });
const steel = new THREE.MeshStandardMaterial({ color: 0x30383a, metalness: 0.9, roughness: 0.35 });
const enamel = new THREE.MeshStandardMaterial({ color: 0xe9ecdf, roughness: 0.35 });
const glass = new THREE.MeshPhysicalMaterial({ color: 0xdff0ea, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.17, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 });

function mesh(geo, mat, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = true;
  return m;
}
const lathe = (pts, mat, seg = 72) => mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat);

function beamGeometry() {
  const up = (x) => 0.055 + 0.2 * Math.pow(1 - x / ARM, 1.7) + 0.05 * Math.sin((x / ARM) * Math.PI);
  const lo = (x) => -0.045 - 0.13 * Math.pow(1 - x / ARM, 2.2) + 0.05 * Math.sin((x / ARM) * Math.PI);
  const s = new THREE.Shape(), N = 40;
  s.moveTo(-ARM, up(ARM));
  for (let i = -N; i <= N; i++) s.lineTo((i / N) * ARM, up((Math.abs(i) / N) * ARM));
  for (let i = N; i >= -N; i--) s.lineTo((i / N) * ARM, lo((Math.abs(i) / N) * ARM));
  s.closePath();
  for (const side of [-1, 1]) for (const [a, b] of [[0.24, 0.72], [0.84, 1.36]]) {
    const h = new THREE.Path(), pad = 0.045;
    for (let i = 0; i <= 14; i++) { const x = a + ((b - a) * i) / 14; const e = Math.sin((i / 14) * Math.PI) ** 0.5; const mid = (up(x) + lo(x)) / 2; const y = mid + Math.max(0, up(x) - pad - mid) * e; i ? h.lineTo(side * x, y) : h.moveTo(side * x, y); }
    for (let i = 13; i > 0; i--) { const x = a + ((b - a) * i) / 14; const e = Math.sin((i / 14) * Math.PI) ** 0.5; const mid = (up(x) + lo(x)) / 2; h.lineTo(side * x, mid - Math.max(0, mid - lo(x) - pad) * e); }
    h.closePath(); s.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.018, bevelSegments: 3 });
  g.translate(0, 0, -0.035);
  return g;
}

function chain(from, to) {
  const len = from.distanceTo(to), n = Math.round(len / 0.062);
  const inst = new THREE.InstancedMesh(new THREE.TorusGeometry(0.026, 0.0075, 6, 12).scale(1, 1.55, 1), brass, n);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  const turn = new THREE.Quaternion(), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) {
    turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i % 2 ? Math.PI / 2 : 0);
    m.compose(from.clone().lerp(to, (i + 0.5) / n), q.clone().multiply(turn), one);
    inst.setMatrixAt(i, m);
  }
  inst.castShadow = true;
  return inst;
}

// The bowl, as used both for the glass and for the physics collider.
export function bowlProfile(n = 14) {
  return Array.from({ length: n + 1 }, (_, i) => { const r = (i / n) * PAN_R; return [r, -PAN_D * (1 - (r / PAN_R) ** 2.3)]; });
}

function pan() {
  const g = new THREE.Group(); // origin: the hook at the beam's end
  const hook = mesh(new THREE.TorusGeometry(0.07, 0.016, 10, 24, Math.PI * 1.6), steel); hook.position.y = -0.06; g.add(hook);
  const cap = lathe([[0, 0.05], [0.03, 0.05], [0.05, 0], [0.1, -0.03], [0.1, -0.05], [0, -0.05]], brass, 32); cap.position.y = -0.2; g.add(cap);
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i * Math.PI * 2) / 3 + Math.PI; // one chain behind, two at the front sides
    g.add(chain(new THREE.Vector3(Math.cos(a) * 0.07, -0.24, Math.sin(a) * 0.07), new THREE.Vector3(Math.cos(a) * PAN_R, -DROP, Math.sin(a) * PAN_R)));
    const knob = mesh(new THREE.SphereGeometry(0.035, 16, 12), brass); knob.position.set(Math.cos(a) * PAN_R, -DROP, Math.sin(a) * PAN_R); g.add(knob);
  }
  const dish = new THREE.Group(); dish.position.y = -DROP; g.add(dish);
  const rim = mesh(new THREE.TorusGeometry(PAN_R, 0.026, 14, 96), brass); rim.rotation.x = Math.PI / 2; dish.add(rim);
  const bowl = lathe(bowlProfile(28).map(([r, y]) => [r, y - 0.012]), glass, 96); bowl.castShadow = false; bowl.renderOrder = 3; dish.add(bowl);
  const stud = lathe([[0, 0.02], [0.13, 0.03], [0.14, 0], [0.05, -0.05], [0.06, -0.09], [0, -0.13]], brass, 32); stud.position.y = -PAN_D - 0.03; dish.add(stud);
  g.userData.dish = dish;
  return g;
}

function dial() {
  const g = new THREE.Group(), half = THREE.MathUtils.degToRad(21), mid = Math.PI / 2;
  const plate = (r0, r1, a, d, mat) => {
    const s = new THREE.Shape(); s.absarc(0, 0, r1, mid - a, mid + a, false); s.absarc(0, 0, r0, mid + a, mid - a, true); s.closePath();
    return mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 48 }), mat);
  };
  const back = plate(0.93, 1.33, half + 0.03, 0.03, brass); back.position.z = -0.2; g.add(back);
  const face = plate(0.97, 1.29, half, 0.012, enamel); face.position.z = -0.158; g.add(face);
  for (let deg = -18; deg <= 18; deg += 2) {
    const long = deg % 6 === 0, h = deg === 0 ? 0.17 : long ? 0.12 : 0.065;
    const t = mesh(new THREE.BoxGeometry(long ? 0.013 : 0.008, h, 0.004), steel, false);
    const a = mid + THREE.MathUtils.degToRad(deg), r = 1.27 - h / 2;
    t.position.set(Math.cos(a) * r, Math.sin(a) * r, -0.133); t.rotation.z = a - mid; g.add(t);
  }
  const stem = mesh(new THREE.BoxGeometry(0.09, 0.98, 0.03), darkBrass); stem.position.set(0, 0.47, -0.19); g.add(stem);
  return g;
}

export function buildScale() {
  const root = new THREE.Group();
  root.add(lathe([[0, 0], [1.2, 0], [1.24, 0.03], [1.24, 0.1], [1.17, 0.14], [1.08, 0.15], [1.04, 0.22], [0.8, 0.28], [0.5, 0.33], [0.3, 0.42], [0.2, 0.56], [0.17, 0.66], [0.25, 0.7], [0.25, 0.76], [0.16, 0.8], [0.13, 0.95], [0.19, 1.2], [0.215, 1.45], [0.18, 1.75], [0.115, 2.05], [0.1, 2.2], [0.17, 2.25], [0.17, 2.31], [0.1, 2.36], [0.085, 2.6], [0.075, 3.5], [0.085, 3.85], [0.15, 3.92], [0.15, 3.98], [0.09, 4.05], [0.08, 4.2], [0, 4.22]], brass));
  for (const z of [-0.13, 0.13]) { const f = mesh(new THREE.BoxGeometry(0.1, 0.5, 0.035), brass); f.position.set(0, 4.38, z); root.add(f); }
  const yoke = mesh(new THREE.BoxGeometry(0.12, 0.06, 0.3), brass); yoke.position.set(0, 4.17, 0); root.add(yoke);
  const d = dial(); d.position.y = PIVOT_Y; root.add(d);

  const beam = new THREE.Group(); beam.position.y = PIVOT_Y; root.add(beam);
  beam.add(mesh(beamGeometry(), beamBrass));
  for (const s of [-1, 1]) for (const x of [0.78, 1.45, 1.62]) { const r = mesh(new THREE.SphereGeometry(x === 0.78 ? 0.028 : 0.018, 16, 12), darkBrass, false); r.position.set(s * x, 0.055, 0.052); beam.add(r); }
  const knife = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.36, 24), steel); knife.rotation.x = Math.PI / 2; beam.add(knife);
  for (const z of [-0.06, 0.06]) { const boss = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 40), darkBrass); boss.rotation.x = Math.PI / 2; boss.position.z = z; beam.add(boss); }
  const needle = mesh(new THREE.ConeGeometry(0.028, 1.2, 12), steel); needle.scale.z = 0.4; needle.position.set(0, 0.6, -0.09); beam.add(needle);
  for (const s of [-1, 1]) { const b = mesh(new THREE.SphereGeometry(0.075, 24, 18), brass); b.position.set(s * ARM, 0.03, 0); beam.add(b); }

  const war = pan(), peace = pan(); root.add(war, peace);
  return { root, beam, pans: { war, peace } };
}
