import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { buildScale, bowlProfile, PIVOT_Y, ARM, DROP, PAN_R } from './scale.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const body = document.body, canvas = $('scene'), panel = $('panel');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => innerWidth <= 760;
const dateFmt = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long', timeZone: 'Europe/Kyiv' });
const longFmt = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Kyiv' });
const stampFmt = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Kyiv' });
const noDot = (s) => s.replace(/\s?р\.$/, ' року');
const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };
const newsCount = (n) => `${n} ${plural(n, 'новина', 'новини', 'новин')}`;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const MAX_TILT = THREE.MathUtils.degToRad(15), POUR_SECONDS = 11;

async function boot() {
  let data;
  try {
    const r = await fetch('data.json');
    if (!r.ok) throw new Error(r.status);
    data = await r.json();
    if (!data.news.length) throw new Error('empty');
  } catch {
    $('lead').textContent = 'Піщинок ще немає. Зберіть новини командою «npm run update» і оновіть сторінку.';
    return;
  }
  await RAPIER.init();
  start(data);
}

function start(data) {
  // ---------- stage ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x7c978d);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.62;

  const FOV = 28, camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 80);
  const key = new THREE.DirectionalLight(0xfff0d2, 3.1);
  key.position.set(-5.5, 9.5, 8); key.target.position.set(0, 2.4, 0); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 4; key.shadow.bias = -0.0012; key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -5, near: 1, far: 26 });
  scene.add(key, key.target);

  const wall = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), new THREE.MeshStandardMaterial({ color: 0x64877b, roughness: 0.95, map: plaster(), envMapIntensity: 0.5 }));
  wall.position.set(0, 10, -2.6); wall.receiveShadow = true; scene.add(wall);
  const table = new THREE.Mesh(new THREE.BoxGeometry(80, 1, 24), new THREE.MeshStandardMaterial({ color: 0x5b3a26, roughness: 0.6, map: wood(), envMapIntensity: 0.35 }));
  table.position.set(0, -0.5, 9.4); table.receiveShadow = true; scene.add(table);
  const { root, beam, pans } = buildScale(); scene.add(root);

  // ---------- grains ----------
  const grains = data.news.map((n) => ({ ...n, mass: n.w * (data.groups[n.group]?.trust ?? 1), pos: new THREE.Vector3(), world: new THREE.Vector3(), quat: new THREE.Quaternion(), shown: 0, veil: 1, state: 'wait' }));
  const by = { war: [], peace: [], neutral: [] };
  grains.forEach((g, i) => { g.i = i; by[g.pan].push(g); });
  const massIn = (p) => by[p].reduce((s, g) => s + g.mass, 0);
  const heavy = Math.max(massIn('war'), massIn('peace'), 1);
  const r0 = Math.min(0.085, Math.max(0.03, Math.cbrt(0.125 / heavy)));
  for (const g of grains) g.r = r0 * Math.cbrt(g.mass) * (g.pan === 'neutral' ? 0.74 : 1);

  const geo = new THREE.IcosahedronGeometry(1, 1);
  { // One rough pebble, shared by every grain; each instance is rotated and scaled differently.
    const p = geo.attributes.position, v = new THREE.Vector3(), seen = new Map();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const k = v.toArray().map((x) => x.toFixed(3)).join();
      if (!seen.has(k)) seen.set(k, 0.86 + rnd() * 0.24);
      v.multiplyScalar(seen.get(k)); p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
  }
  const sand = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.02, flatShading: true, envMapIntensity: 0.55 }), grains.length);
  sand.castShadow = sand.receiveShadow = true; sand.frustumCulled = false; scene.add(sand);
  const tones = { war: [0x641a12, 0x4c130e, 0x7a2616], peace: [0xe2ab3a, 0xd1932a, 0xecc163], neutral: [0x77796c, 0x64675c, 0x8a8a7b] };
  const col = new THREE.Color();
  for (const g of grains) { g.color = tones[g.pan][Math.floor(rnd() * 3)]; sand.setColorAt(g.i, col.setHex(g.color)); }

  for (const g of by.neutral) { // Neutral news weighs nothing here: it lies on the table.
    let x, z; do { x = (rnd() + rnd() - 1) * 4.1; z = -0.7 + rnd() * 2.7; } while (Math.hypot(x, z) < 1.36);
    g.pos.set(x, g.r * 0.85, z);
    g.quat.setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)); g.state = 'rest'; g.shown = 1;
  }

  // ---------- physics (Rust, compiled to WebAssembly) ----------
  // Sand is simulated in each pan's own frame, so the swinging beam never shakes grains out.
  const OFFSET = { war: -10, peace: 10 };
  let world = null, queue = [], clock = 0, settled = 0, pouring = false, loaded = { war: 0, peace: 0 };
  const hull = (() => { const pts = [], p = new THREE.IcosahedronGeometry(1, 0).attributes.position; for (let i = 0; i < p.count; i++) pts.push(p.getX(i), p.getY(i), p.getZ(i)); return pts; })();

  function pour() {
    world?.free();
    world = new RAPIER.World({ x: 0, y: -9.8, z: 0 }); world.timestep = 1 / 90;
    const prof = [...bowlProfile(12), [PAN_R, 0.5], [PAN_R * 1.02, 3.2]], seg = 40, verts = [], idx = [];
    for (const [r, y] of prof) for (let s = 0; s < seg; s++) { const a = (s / seg) * Math.PI * 2; verts.push(Math.cos(a) * r, y, Math.sin(a) * r); }
    for (let i = 0; i < prof.length - 1; i++) for (let s = 0; s < seg; s++) { const a = i * seg + s, b = i * seg + ((s + 1) % seg), c = a + seg, d = b + seg; if (i) idx.push(a, b, c); idx.push(b, d, c); }
    for (const p of ['war', 'peace']) world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx)).setTranslation(OFFSET[p], 0, 0).setFriction(0.9));
    queue = [...by.war, ...by.peace].sort((a, b) => a.at.localeCompare(b.at));
    for (const g of queue) { g.state = 'wait'; g.shown = 0; g.body = null; }
    loaded = { war: 0, peace: 0 }; clock = 0; settled = 0; pouring = true;
    body.classList.add('pouring');
  }
  const total = by.war.length + by.peace.length;
  function drop(g) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 0.42;
    g.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(OFFSET[g.pan] + Math.cos(a) * d, 1.35 + rnd() * 0.5, Math.sin(a) * d).setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6))).setLinvel(0, -1.5, 0).setAngularDamping(1.5).setCcdEnabled(true));
    const pts = new Float32Array(hull.map((v) => v * g.r * 0.93));
    world.createCollider((RAPIER.ColliderDesc.convexHull(pts) ?? RAPIER.ColliderDesc.ball(g.r)).setFriction(0.85).setRestitution(0.05), g.body);
    g.state = 'fall'; g.born = clock;
  }
  function physics() { // one 1/90 s step
    clock += world.timestep;
    const due = Math.min(total, Math.floor((clock / POUR_SECONDS) * total));
    while (total - queue.length < due && queue.length) drop(queue.shift());
    world.step();
    for (const p of ['war', 'peace']) for (const g of by[p]) {
      if (!g.body) continue;
      const t = g.body.translation();
      if (t.y < -1.2) { g.body.setTranslation({ x: OFFSET[p], y: 1.4, z: 0 }, true); g.body.setLinvel({ x: 0, y: -1, z: 0 }, true); }
      g.pos.set(t.x - OFFSET[p], t.y, t.z); g.quat.copy(g.body.rotation()); g.shown = 1;
      if (g.state === 'fall' && clock - g.born > 0.55) { g.state = 'rest'; loaded[p] += g.mass; }
    }
    if (!queue.length) {
      settled += world.timestep;
      if (settled > 3.2) { world.free(); world = null; for (const g of grains) g.body = null; finish(); }
    }
  }
  function currentDay() { const next = queue[0]; return next ? noDot(longFmt.format(new Date(next.at))) : ''; }

  // ---------- words ----------
  const f = data.forecast, verdict = $('verdict');
  const leadText = `Кожна піщинка — новина з офіційних джерел за останні ${data.windowDays} днів. Наблизьте, щоб прочитати.`;
  const verdictText = f ? `AI дає ${f.probability} шансів зі 100, що до ${noDot(longFmt.format(new Date(f.until + 'T12:00:00Z')))} в Україні почне діяти повне припинення вогню.` : 'Прогнозу ще немає. Терези показують лише вагу зібраних новин.';
  function finish() {
    pouring = false; body.classList.remove('pouring');
    verdict.textContent = verdictText;
  }
  $('why').hidden = !f;

  // ---------- camera ----------
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: !calm, dampingFactor: 0.09, zoomToCursor: true, zoomSpeed: 1.6, rotateSpeed: 0.55, minDistance: 0.24, minPolarAngle: 0.75, maxPolarAngle: 1.6, minAzimuthAngle: -0.95, maxAzimuthAngle: 0.95, screenSpacePanning: true });
  const home = { pos: new THREE.Vector3(), target: new THREE.Vector3(), dist: 1 };
  let W = 1, H = 1, flight = null, selected = null, shift = { x: 0, y: 0 };
  const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  function resize() {
    W = innerWidth; H = innerHeight; renderer.setSize(W, H, false); camera.aspect = W / H;
    const top = narrow() ? 118 : 26, bottom = narrow() ? 238 : Math.max(118, H * 0.17), availH = H - top - bottom, boxW = 7.7, boxH = 6.15;
    home.dist = Math.max(boxH / ((2 * tan * availH) / H), boxW / (2 * tan * camera.aspect)) + 1.2;
    const perPx = (2 * tan * home.dist) / H;
    const slack = Math.max(0, availH - boxH / perPx); // spare height on tall screens goes above the scale
    home.target.set(0, 3.0 - ((bottom - top) / 2 - slack * 0.3) * perPx, 0);
    home.pos.copy(home.target).add(new THREE.Vector3(0, Math.sin(0.13), Math.cos(0.13)).multiplyScalar(home.dist));
    controls.maxDistance = home.dist * 1.15;
    if (!selected && !body.classList.contains('near')) { camera.position.copy(home.pos); controls.target.copy(home.target); }
  }
  addEventListener('resize', resize);
  function fly(pos, target, seconds = 1.25) {
    if (calm) { camera.position.copy(pos); controls.target.copy(target); flight = null; return; }
    controls.enabled = false;
    flight = { t: 0, s: seconds, p0: camera.position.clone(), t0: controls.target.clone(), p1: pos.clone(), t1: target.clone() };
  }
  function goHome() { closePanel(); fly(home.pos, home.target); }
  function lookAt(g) {
    place();
    const want = g.r / ((narrow() ? 0.13 : 0.19) * 2 * tan);
    const dir = camera.position.clone().sub(controls.target).normalize(); dir.y = Math.max(0.45, dir.y); dir.normalize();
    fly(g.world.clone().addScaledVector(dir, want), g.world);
  }

  // ---------- panel ----------
  let returnFocus = null;
  function openPanel(nodes) {
    if (panel.hidden) returnFocus = document.activeElement;
    panel.replaceChildren(...nodes); panel.hidden = false; body.classList.add('reading'); panel.scrollTop = 0; tip.className = '';
  }
  function closePanel() {
    if (panel.hidden) return;
    panel.hidden = true; selected = null; body.classList.remove('reading');
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  }
  const btn = (text, fn, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const block = (title, text) => { const d = el('div'); d.append(el('h3', '', title), el('p', '', text)); return d; };
  const placeName = { war: 'На шальці війни', peace: 'На шальці миру', neutral: 'Нейтральна, лежить на столі' };
  function openGrain(g, focus = true) {
    selected = g;
    const list = by[g.pan], k = list.indexOf(g);
    const side = el('p', `side ${g.pan}`, g.pan === 'neutral' ? placeName.neutral : `${placeName[g.pan]}, вага ${g.w} із 5`);
    const out = [side, el('h2', '', g.title), el('p', '', g.summary), block('Чому вона тут', g.why)];
    if (g.group === 'russia') out.push(el('p', 'dim', 'Це заява сторони, яка веде війну проти України, тому вона важить удвічі менше.'));
    out.push(el('p', 'dim', `${g.source}, ${stampFmt.format(new Date(g.at))}`));
    const row = el('div', 'row');
    if (/^https?:\/\//.test(g.url)) { const a = el('a', 'out', 'Відкрити джерело'); a.href = g.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; row.append(a); }
    const step = (d) => { const n = list[k + d]; if (n) openGrain(n); };
    const prev = btn('Попередня', () => step(-1)), next = btn('Наступна', () => step(1)); prev.disabled = !list[k - 1]; next.disabled = !list[k + 1];
    const foot = el('div', 'row foot'); foot.append(prev, next, btn('Закрити', closePanel));
    out.push(row, foot); openPanel(out);
    if (focus) panel.focus({ preventScroll: true });
    lookAt(g);
  }
  function openForecast() {
    selected = null;
    const ol = el('ol');
    for (const r of f.reasons) {
      const li = el('li'); li.append(el('p', '', r.text));
      for (const id of r.ids) { const g = grains.find((x) => x.id === id); if (g) li.append(btn(g.title, () => openGrain(g), `ref ${g.pan}`)); }
      ol.append(li);
    }
    const warM = massIn('war'), peaceM = massIn('peace');
    const foot = el('div', 'row foot'); foot.append(btn('Закрити', closePanel));
    openPanel([
      el('h2', '', `${f.probability} зі 100 за припинення вогню`),
      el('p', '', `AI оцінив, чи почне до ${noDot(longFmt.format(new Date(f.until + 'T12:00:00Z')))} діяти повне припинення вогню, яке протримається щонайменше 30 днів.`),
      ol, block('Що схилило б до миру', f.to_peace), block('Що схилило б до війни', f.to_war),
      block('Як працюють терези', `Нахил рахується просто: сума ваги новин на кожній шальці. Зараз війна важить ${Math.round(warM)}, мир ${Math.round(peaceM)}. Прогноз AI робить окремо, прочитавши ці новини.`),
      el('p', 'dim', `Це оцінка моделі, а не знання майбутнього. AI може помилятися і в прогнозі, і в розкладанні новин. Прогноз від ${stampFmt.format(new Date(f.created))}.`), foot,
    ]);
    panel.focus({ preventScroll: true });
  }
  $('why').onclick = openForecast;
  $('read').onclick = () => { const all = [...by.war, ...by.peace].sort((a, b) => b.at.localeCompare(a.at)); openGrain(all[0]); };
  $('replay').onclick = () => { closePanel(); pour(); };
  $('home').onclick = goHome;
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!panel.hidden) closePanel(); else goHome(); }
    if (selected && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { const n = by[selected.pan][by[selected.pan].indexOf(selected) + (e.key === 'ArrowRight' ? 1 : -1)]; if (n) openGrain(n); e.preventDefault(); }
  });

  // ---------- picking ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), oc = new THREE.Vector3(), tip = $('tip');
  function hitTest(o, d, max = Infinity, skip = null, slack = 1) {
    let best = null, bt = max;
    for (const g of grains) {
      if (g === skip || g.shown < 0.5 || g.veil < 0.5) continue;
      oc.subVectors(g.world, o); const b = oc.dot(d); if (b < 0 || b > bt + g.r) continue;
      const m = oc.lengthSq() - b * b, rr = (g.r * slack) ** 2; if (m > rr) continue;
      const t = b - Math.sqrt(rr - m); if (t < bt) { bt = t; best = g; }
    }
    return best;
  }
  const grainAt = (x, y) => { ndc.set((x / W) * 2 - 1, 1 - (y / H) * 2); ray.setFromCamera(ndc, camera); return hitTest(ray.ray.origin, ray.ray.direction, Infinity, null, 1.1); };
  let hover = null, down = null, fingers = 0;
  canvas.addEventListener('pointerdown', (e) => { fingers++; down = fingers === 1 ? { x: e.clientX, y: e.clientY } : null; tip.className = ''; hover = null; canvas.className = 'drag'; if (flight) { flight = null; controls.enabled = true; } });
  addEventListener('pointerup', (e) => {
    fingers = Math.max(0, fingers - 1); canvas.className = '';
    if (down && e.target === canvas && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && !pouring) { const g = grainAt(e.clientX, e.clientY); if (g) openGrain(g); }
    down = null;
  });
  addEventListener('pointercancel', () => { fingers = 0; down = null; canvas.className = ''; });
  canvas.addEventListener('wheel', () => { if (flight) { flight = null; controls.enabled = true; } }, { passive: true, capture: true });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || e.buttons || flight) return;
    hover = grainAt(e.clientX, e.clientY); canvas.className = hover ? 'hit' : '';
    if (hover && !labelled.has(hover) && hover !== selected) { tip.textContent = hover.title; tip.style.transform = `translate(${Math.min(e.clientX + 16, W - 290)}px, ${Math.min(e.clientY + 18, H - 110)}px)`; tip.className = 'on'; } else tip.className = '';
  });
  canvas.addEventListener('pointerleave', () => { tip.className = ''; hover = null; });

  // ---------- labels written on grains ----------
  const pool = Array.from({ length: 16 }, () => { const d = el('div'); d.hidden = true; d.style.display = 'none'; $('labels').append(d); return d; });
  const labelled = new Set(), pv = new THREE.Vector3(), dirV = new THREE.Vector3(), camRight = new THREE.Vector3(), camUp = new THREE.Vector3();
  function drawLabels() {
    labelled.clear(); const cand = []; camRight.setFromMatrixColumn(camera.matrixWorld, 0); camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    for (const g of grains) {
      if (g.shown < 0.5 || g.veil < 0.6) continue;
      const dist = camera.position.distanceTo(g.world), pr = (g.r / dist / (2 * tan)) * H; if (pr < 50) continue;
      pv.copy(g.world).project(camera); if (pv.z > 1 || Math.abs(pv.x) > 1.15 || Math.abs(pv.y) > 1.15) continue;
      cand.push({ g, pr, dist, x: ((pv.x + 1) / 2) * W, y: ((1 - pv.y) / 2) * H, c: Math.hypot(pv.x, pv.y) });
    }
    cand.sort((a, b) => a.c - b.c); let k = 0;
    for (const c of cand.slice(0, 44)) {
      if (k >= pool.length) break;
      // Write only where the whole face of the grain is visible, so titles never overlap.
      const wide = c.g.r * 0.62, tall = c.g.r * 0.4;
      if ([[0, 0], [-wide, tall], [wide, tall], [-wide, -tall], [wide, -tall]].some(([a, b]) => {
        dirV.copy(c.g.world).addScaledVector(camRight, a).addScaledVector(camUp, b).sub(camera.position); const l = dirV.length();
        return hitTest(camera.position, dirV.divideScalar(l), l - c.g.r * 0.6, c.g);
      })) continue;
      const d = pool[k++], w = c.pr * 1.5, fs = Math.min(c.pr * 0.19, 26) * (c.g.title.length > 70 ? 0.84 : 1);
      if (d.dataset.id !== c.g.id) { d.dataset.id = c.g.id; d.textContent = c.g.title; d.className = c.g.pan; }
      d.style.cssText = `width:${w.toFixed(1)}px;height:${w.toFixed(1)}px;font-size:${fs.toFixed(1)}px;opacity:${Math.min(1, (c.pr - 50) / 14).toFixed(2)};transform:translate(${(c.x - w / 2).toFixed(1)}px,${(c.y - w / 2).toFixed(1)}px)`;
      labelled.add(c.g);
    }
    for (; k < pool.length; k++) if (pool[k].style.display !== 'none') pool[k].style.cssText = 'display:none';
  }

  // ---------- motion ----------
  let tilt = 0, vel = 0, time = 0;
  const swing = { war: 0, peace: 0 };
  function place() {
    beam.rotation.z = tilt;
    for (const [p, s] of [['war', -1], ['peace', 1]]) {
      const pan = pans[p];
      pan.position.set(s * ARM * Math.cos(tilt), PIVOT_Y + s * ARM * Math.sin(tilt), 0); pan.rotation.z = swing[p]; pan.updateMatrixWorld(true);
      const m = pan.userData.dish.matrixWorld; for (const g of by[p]) g.world.copy(g.pos).applyMatrix4(m);
    }
    for (const g of by.neutral) g.world.copy(g.pos);
  }
  const M = new THREE.Matrix4(), S = new THREE.Vector3(), names = { war: $('name-war'), peace: $('name-peace') }, seg = new THREE.Vector3(), prevSel = new THREE.Vector3();
  function beamStep(dt) {
    const sum = loaded.war + loaded.peace, all = massIn('war') + massIn('peace');
    // Early grains move the beam gently: the ratio counts fully only once the pans are filled.
    const target = sum ? MAX_TILT * ((loaded.war - loaded.peace) / sum) * Math.min(1, sum / all + 0.35) : 0;
    vel += ((target - tilt) * 7.5 - vel * 1.5) * dt; tilt += vel * dt;
    for (const p of ['war', 'peace']) swing[p] += (-vel * 0.35 - swing[p]) * Math.min(1, dt * 5);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000); frame.last = now; time += dt;
    if (world) { frame.acc = Math.min(0.045, (frame.acc ?? 0) + dt); while (world && frame.acc >= 1 / 90) { physics(); frame.acc -= 1 / 90; } }
    if (pouring && queue.length) { const d = currentDay(); if (d !== frame.day) verdict.textContent = frame.day = d; }
    if (selected) prevSel.copy(selected.world);
    beamStep(dt);
    const near = camera.position.distanceTo(controls.target) < home.dist * 0.62;
    if (!calm && !near && !pouring && !selected) vel += Math.sin(time * 0.9) * 0.0028 * dt * 60 * 0.12;
    place();
    if (selected && !flight) { seg.subVectors(selected.world, prevSel); camera.position.add(seg); controls.target.add(seg); }

    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.s); const k = 1 - (1 - flight.t) ** 4;
      if (selected) { seg.subVectors(selected.world, flight.t1); flight.p1.add(seg); flight.t1.copy(selected.world); }
      controls.target.lerpVectors(flight.t0, flight.t1, k); camera.position.lerpVectors(flight.p0, flight.p1, k); camera.lookAt(controls.target);
      if (flight.t >= 1) { flight = null; controls.enabled = true; }
    } else {
      const d = camera.position.distanceTo(controls.target);
      if (!selected && d > home.dist * 0.8) { seg.subVectors(home.target, controls.target).multiplyScalar(Math.min(1, dt * 3)); controls.target.add(seg); camera.position.add(seg); }
      controls.update();
      if (camera.position.y < 0.12) camera.position.y = 0.12;
    }
    body.classList.toggle('near', near || !!selected);

    // Keep the subject centred in the space the panel leaves free.
    const sx = !panel.hidden && !narrow() ? panel.offsetWidth / 2 : 0, sy = !panel.hidden && narrow() ? panel.offsetHeight / 2 : 0, e = calm ? 1 : Math.min(1, dt * 6);
    shift.x += (sx - shift.x) * e; shift.y += (sy - shift.y) * e;
    if (shift.x + shift.y > 0.5) camera.setViewOffset(W, H, shift.x, shift.y, W, H); else if (camera.view) camera.clearViewOffset();
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();

    // Grains in front of the chosen one shrink away so a buried grain can be read.
    const len = selected ? seg.subVectors(selected.world, camera.position).length() : 0; if (selected) seg.divideScalar(len);
    for (const g of grains) {
      let want = 1;
      if (selected && g !== selected && g.pan === selected.pan) { oc.subVectors(g.world, camera.position); const b = oc.dot(seg); if (b < len && b > -0.5 && oc.lengthSq() - b * b < (g.r + selected.r * 1.02) ** 2) want = 0; }
      g.veil += (want - g.veil) * (calm ? 1 : Math.min(1, dt * 7));
      M.compose(g.world, g.quat, S.setScalar(Math.max(0.0001, g.r * g.shown * g.veil))); sand.setMatrixAt(g.i, M);
      const lit = g === hover || g === selected; if (lit !== g.lit) { g.lit = lit; col.setHex(g.color); if (lit) col.multiplyScalar(1.7); sand.setColorAt(g.i, col); sand.instanceColor.needsUpdate = true; }
    }
    sand.instanceMatrix.needsUpdate = true;

    for (const p of ['war', 'peace']) {
      pv.set(0, -DROP - 0.72, 0).applyMatrix4(pans[p].matrixWorld).project(camera);
      names[p].style.transform = `translate(${(((pv.x + 1) / 2) * W).toFixed(1)}px,${(((1 - pv.y) / 2) * H).toFixed(1)}px) translateX(-50%)`;
      const n = by[p].reduce((s, g) => s + (g.state === 'rest' ? 1 : 0), 0); if (names[p].n !== n) { names[p].n = n; names[p].lastChild.textContent = newsCount(n); }
    }
    drawLabels();
    renderer.render(scene, camera);
  }

  resize(); $('lead').textContent = leadText; body.classList.remove('loading'); pour();
  if (calm || new URLSearchParams(location.search).has('still')) { while (world) physics(); for (let i = 0; i < 900; i++) beamStep(1 / 60); vel = 0; }
  requestAnimationFrame(frame);
}

function paint(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
function plaster() {
  const t = paint(1024, 1024, (g, w, h) => {
    g.fillStyle = '#f1f1ee'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1100; i++) { const x = rnd() * w, y = rnd() * h, r = 6 + rnd() ** 2 * 110, c = rnd() > 0.5 ? '255,255,255' : '125,135,125'; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { const s = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); s.addColorStop(0, `rgba(${c},.045)`); s.addColorStop(1, `rgba(${c},0)`); g.fillStyle = s; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); } }
  });
  t.repeat.set(9.3, 4.65); t.offset.set(0.31, 0.17); return t;
}
function wood() {
  const t = paint(1024, 512, (g, w, h) => {
    g.fillStyle = '#c9c0b8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { const y = rnd() * h, a = 2 + rnd() * 5; g.strokeStyle = `rgba(${rnd() > 0.45 ? '50,30,20' : '255,240,220'},${0.03 + rnd() * 0.09})`; g.lineWidth = 0.5 + rnd() * 2; g.beginPath(); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin((x / w) * Math.PI * 2) * a); g.stroke(); }
  });
  t.repeat.set(8, 3); return t;
}

boot().catch((e) => { console.error(e); $('lead').textContent = 'Сцена не запустилася. Перевірте, чи ввімкнене апаратне прискорення (WebGL) у браузері.'; });
