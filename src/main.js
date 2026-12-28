// The page: loads the data, puts the scene together and moves it.
import * as THREE from 'three';
import { loadIndex, loadPhotos, loadView } from './data.js';
import { $, button, el } from './dom.js';
import { filesOf } from './grains.js';
import { dates, lang, t, war } from './i18n.js';
import { Labels } from './labels.js';
import { Panels } from './panels.js';
import { ARM, DROP, PIVOT_Y, buildScale } from './scale.js';
import { Sand } from './sand.js';
import { buildSphere } from './sphere.js';
import { buildStage, keepSmooth } from './stage.js';
import { Strike } from './strike.js';
import { View } from './view.js';

const MAX_TILT = THREE.MathUtils.degToRad(15);
const PANS = ['war', 'peace'];
const canvas = $('scene');
const query = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const still = calm || query.has('still'); // no strike and no pouring: everything is in place at once

let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // the same scene on every visit

/** The loader is a sword whose blade fills with what has really arrived. */
function progress(share, stage) {
  $('blade').style.transform = `scaleY(${share})`;
  $('loader').setAttribute('aria-valuenow', Math.round(share * 100));
  if (stage) $('stage').textContent = stage;
}

function fail(message, error) {
  console.error(error);
  document.body.classList.add('failed');
  $('lead').textContent = message;
}

/** Lets the browser show what has changed; in a hidden tab there are no frames to wait for. */
const nextPaint = () =>
  new Promise((done) => {
    setTimeout(done, 200);
    requestAnimationFrame(() => requestAnimationFrame(done));
  });

async function boot() {
  let data, content;
  const photos = loadPhotos();
  try {
    progress(0.1, t.collecting);
    data = await loadIndex();
    const wanted = query.get('view');
    const view = wanted === 'now' || data.years.includes(wanted) ? wanted : 'all';
    const files = filesOf(view, data.years).length;
    let arrived = 0;
    progress(0.25);
    content = await loadView(view, data.years, (year) => {
      arrived++;
      progress(0.25 + (0.6 * arrived) / files, t.yearLoaded(year));
    });
    if (!content.news.length) throw new Error('No news in this view');
  } catch (e) {
    fail(t.noData, e);
    return;
  }
  progress(0.95, t.sword);
  await nextPaint();
  try {
    start(data, content, await photos);
  } catch (e) {
    fail(t.noScene, e);
  }
}

function start(data, content, photos) {
  // ---------- the scene ----------
  const { renderer, scene, camera } = buildStage(canvas);
  const sphere = buildSphere(photos, renderer);
  const { root, beam, pans, robot } = buildScale();
  scene.add(sphere.group, root);
  const holders = { war: pans.war.userData.dish, peace: pans.peace.userData.dish, neutral: scene };
  const sand = new Sand({ holders, groups: data.groups, random });
  const view = new View({ camera, renderer, canvas, calm });
  const labels = new Labels({ sand, view });
  const strike = new Strike({
    scene,
    robot,
    random,
    onHit: () => (swing.speed += 0.55),
    onEnd: () => sand.pour(),
  });
  const panels = new Panels({
    data,
    photos,
    sand,
    now: () => ({ view: shown, forecast }),
    onGrain(g) {
      hideTip();
      placePans();
      sand.locateAll();
      view.flyTo(g);
    },
    onLeaveGrain: () => view.flyHome(),
  });

  // ---------- the period and its words ----------
  const verdict = $('verdict');
  const currentYear = data.years.at(-1);
  let shown = content.view;
  let wanted = shown;
  let forecast = null;

  function describePeriod() {
    const isCurrent = ['now', 'all', currentYear].includes(shown);
    forecast = data.past[shown] ?? (isCurrent ? data.forecast : null);
    $('lead').textContent = t.lead(shown, data.windowDays);
    $('why').hidden = !forecast;
    $('why').textContent = forecast?.retro ? t.whyPast : t.whyNow;
    const list = $('years');
    for (const b of list.children) {
      const pressed = b.dataset.view === shown;
      b.setAttribute('aria-pressed', pressed);
      if (pressed) list.scrollLeft = b.offsetLeft - (list.clientWidth - b.offsetWidth) / 2;
    }
    const other = new URL(location.href); // the other language keeps the chosen period
    other.searchParams.set('lang', lang === 'en' ? 'uk' : 'en');
    $('lang').href = other.search;
  }

  function sayVerdict() {
    const chances = forecast && t.chances(forecast.probability);
    if (!forecast) verdict.textContent = t.noForecast;
    else if (forecast.retro) verdict.textContent = t.verdictPast(shown, chances, forecast.happened === false);
    else verdict.textContent = t.verdict(chances, dates.long(`${forecast.until}T12:00:00Z`));
    measureVerdict();
  }

  function sayDate() {
    if (!sand.current) return;
    const date = (shown === 'now' ? dates.long : dates.month)(sand.current.at);
    const words = date[0].toUpperCase() + date.slice(1);
    if (verdict.textContent !== words) verdict.textContent = words;
  }

  function setPouring(on) {
    document.body.classList.toggle('pouring', on);
    if (!on) sayVerdict();
  }

  function weigh() {
    if (still) {
      sand.finish();
      for (let i = 0; i < 900; i++) moveBeam(1 / 60);
      swing.speed = 0;
      setPouring(false);
      return;
    }
    sand.empty();
    setPouring(true);
    verdict.textContent = t.begins;
    strike.begin();
  }

  async function showPeriod(period) {
    if (period === shown && wanted === shown) return;
    wanted = period;
    let next;
    try {
      next = await loadView(period, data.years);
    } catch (e) {
      console.error(e);
      if (wanted !== period) return;
      wanted = shown;
      verdict.textContent = t.noPeriod;
      return;
    }
    if (wanted !== period) return; // another period was chosen while this one was loading
    shown = period;
    panels.close();
    hover = null;
    hideTip();
    sand.fill(next.news, next.pile);
    const address = new URL(location.href);
    address.searchParams.set('view', period);
    history.replaceState(null, '', address);
    describePeriod();
    weigh();
  }

  function addPeriod(period, name) {
    const b = button('', () => showPeriod(period));
    b.dataset.view = period;
    b.append(el('span', '', name));
    const estimate = data.past[period] ?? (period === (oneYear ? 'all' : currentYear) ? data.forecast : null);
    if (estimate) {
      b.append(el('span', 'chance', String(estimate.probability)));
      b.setAttribute('aria-label', `${name}, ${t.chances(estimate.probability)}`);
    }
    $('years').append(b);
  }
  // A conflict within one year needs no list of years: the whole of it and that year are the same.
  const oneYear = data.years.length === 1;
  addPeriod('all', t.all);
  if (!oneYear) for (const year of data.years) addPeriod(year, year);
  addPeriod('now', t.days(data.windowDays));

  // ---------- pointer and keys ----------
  const tip = $('tip');
  const caster = new THREE.Raycaster();
  const onScreen = new THREE.Vector2();
  const gaze = new THREE.Vector3();
  const HEAD = new THREE.Vector3(0, 3.7, -0.45);
  const pointer = { x: 0, y: 0, here: false };
  let hover = null;
  let pressed = null;
  let fingers = 0;

  function aim(x, y) {
    onScreen.set((x / view.width) * 2 - 1, 1 - (y / view.height) * 2);
    caster.setFromCamera(onScreen, camera);
    return caster.ray;
  }
  function grainAt(x, y) {
    const { origin, direction } = aim(x, y);
    return sand.hit(origin, direction, { slack: 1.1 });
  }
  function hideTip() {
    tip.className = '';
  }
  function showTip(g, x, y) {
    tip.textContent = g.title;
    tip.style.transform = `translate(${Math.min(x + 16, view.width - 290)}px, ${Math.min(y + 18, view.height - 110)}px)`;
    tip.className = 'on';
  }
  function takeOver() {
    hover = null;
    hideTip();
    if (view.flight) view.stopFlight();
  }

  canvas.addEventListener('pointerdown', (e) => {
    fingers++;
    pressed = fingers === 1 ? { x: e.clientX, y: e.clientY } : null;
    canvas.className = 'drag';
    takeOver();
  });
  addEventListener('pointerup', (e) => {
    fingers = Math.max(0, fingers - 1);
    canvas.className = '';
    if (e.pointerType !== 'mouse') pointer.here = false;
    const tapped = pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 6;
    pressed = null;
    if (!tapped || e.target !== canvas || sand.pouring || strike.active) return;
    const g = grainAt(e.clientX, e.clientY);
    if (g) panels.openGrain(g);
  });
  addEventListener('pointercancel', () => {
    fingers = 0;
    pressed = null;
    canvas.className = '';
  });
  canvas.addEventListener('wheel', takeOver, { passive: true, capture: true });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || e.buttons || view.flight) return;
    hover = grainAt(e.clientX, e.clientY);
    canvas.className = hover ? 'hit' : '';
    if (hover && !labels.has(hover) && hover !== panels.grain) showTip(hover, e.clientX, e.clientY);
    else hideTip();
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    hideTip();
  });
  addEventListener('pointermove', (e) => Object.assign(pointer, { x: e.clientX, y: e.clientY, here: !calm }));
  document.documentElement.addEventListener('pointerleave', () => (pointer.here = false));

  /** She turns her head after the pointer, blindfold and all; during the strike she looks at the sword. */
  function gazePoint() {
    if (strike.time !== null) return robot.strikeAt;
    if (!pointer.here) return null;
    const { origin, direction } = aim(pointer.x, pointer.y);
    return gaze.copy(origin).addScaledVector(direction, camera.position.distanceTo(HEAD) * 0.72);
  }

  $('chances').firstElementChild.textContent = t.chanceOf;
  for (const [i, e] of [...$('data').children].entries()) e.textContent = t.dataName[i];
  $('models').hidden = war !== 'ukraine'; // the benchmark is about Ukraine

  $('about').onclick = () => panels.openAbout();
  $('data').onclick = () => panels.openData();
  $('models').onclick = () => panels.openModels();
  $('why').onclick = () => panels.openForecast();
  $('read').onclick = () => panels.openGrain(sand.order.at(-1) ?? sand.grains.at(-1));
  $('replay').onclick = () => {
    panels.close();
    weigh();
  };
  function goHome() {
    panels.close();
    view.flyHome();
  }
  $('home').onclick = goHome;
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (panels.isOpen) panels.close();
      else goHome();
    }
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step || !panels.grain || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    e.preventDefault();
    const other = panels.neighbour(step);
    if (other) panels.openGrain(other);
  });

  // ---------- the names of the pans ----------
  const names = { war: $('name-war'), peace: $('name-peace') };
  const point = new THREE.Vector3();
  let verdictBox = { right: 0, top: 0 };
  let nameHeight = 0;

  /** The names stay above the words. The forecast is the widest text, so it is measured when it appears. */
  function measureVerdict() {
    const range = document.createRange();
    range.selectNodeContents(verdict);
    verdictBox = range.getBoundingClientRect();
    nameHeight = names.war.offsetHeight;
  }

  function drawNames() {
    for (const pan of PANS) {
      point
        .set(0, -DROP - 0.72, 0)
        .applyMatrix4(pans[pan].matrixWorld)
        .project(camera);
      const x = ((point.x + 1) / 2) * view.width;
      const y = ((1 - point.y) / 2) * view.height;
      const floor = x < verdictBox.right + 40 ? Math.min(view.wordsTop, verdictBox.top) : view.wordsTop;
      const top = Math.min(y, floor - nameHeight - 6);
      names[pan].style.transform = `translate(${x.toFixed(1)}px,${top.toFixed(1)}px) translateX(-50%)`;
      const count = t.news(sand.landed[pan]);
      if (names[pan].lastChild.textContent !== count) names[pan].lastChild.textContent = count;
    }
  }

  // ---------- motion ----------
  const swing = { tilt: 0, speed: 0, war: 0, peace: 0 };
  const before = new THREE.Vector3();
  const smooth = keepSmooth(renderer, () => view.resize(true));
  let time = 0;
  let last = null;
  let hiding = false;
  let shadow = { tilt: 9, face: 9 };

  function moveBeam(dt) {
    const { war, peace } = sand.landedMass;
    const all = sand.mass.war + sand.mass.peace;
    // Early grains move the beam gently: the ratio counts fully only once the pans are filled.
    const share = war + peace ? ((war - peace) / (war + peace)) * Math.min(1, (war + peace) / all + 0.35) : 0;
    swing.speed += ((MAX_TILT * share - swing.tilt) * 7.5 - swing.speed * 1.5) * dt;
    swing.tilt += swing.speed * dt;
    for (const pan of PANS) swing[pan] += (-swing.speed * 0.35 - swing[pan]) * Math.min(1, dt * 5);
  }

  function placePans() {
    beam.rotation.z = swing.tilt;
    for (const [pan, side] of [
      ['war', -1],
      ['peace', 1],
    ]) {
      // prettier-ignore
      const x = side * ARM * Math.cos(swing.tilt);
      pans[pan].position.set(x, PIVOT_Y + side * ARM * Math.sin(swing.tilt), 0);
      pans[pan].rotation.z = swing[pan];
      pans[pan].updateMatrixWorld(true);
    }
    sand.placesStale = true;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const passed = Math.max(0, now - (last ?? now)) / 1000;
    const dt = Math.min(0.05, passed);
    last = now;
    time += dt;
    smooth(passed);

    // the sand and the scales
    const chosen = panels.grain;
    if (chosen) before.copy(sand.locate(chosen));
    if (sand.pouring) sayDate();
    if (sand.update(dt)) setPouring(false);
    moveBeam(dt);
    if (!calm && !view.isNear && !sand.pouring && !chosen) swing.speed += Math.sin(time * 0.9) * 0.02 * dt;
    strike.update(dt);
    if (strike.wave !== null) sand.tossNeutral((x, z) => strike.toss(x, z));
    const facing = robot.update(swing.tilt, swing.speed, MAX_TILT, calm ? 0 : time, dt, gazePoint());
    placePans();

    // the camera
    if (chosen) view.follow(before.subVectors(sand.locate(chosen), before));
    view.update(dt, !!chosen);
    const near = view.isNear || !!chosen;
    document.body.classList.toggle('near', near);
    view.makeRoom(panels.node, dt);
    const jolt = near ? 0 : Math.sin(time * 70) * 0.05 * strike.shake ** 2;
    camera.position.y += jolt;
    camera.updateMatrixWorld();

    // Photographs brighten while the sphere is being turned and sink back into the dark afterwards.
    const turning = canvas.className === 'drag';
    sphere.update({
      light: near ? 0.13 : turning ? 0.85 : 0.38,
      day: near ? 0.3 : 0.8,
      spin: calm || near || turning ? 0 : 0.012,
      dt,
    });

    if (chosen || hiding) hiding = sand.clearSight(camera.position, chosen, calm ? 1 : Math.min(1, dt * 7));
    sand.highlight(hover, chosen);
    if (near) labels.draw();
    else labels.clear();
    drawNames();

    const turned = Math.abs(swing.tilt - shadow.tilt) > 0.0008 || Math.abs(facing - shadow.face) > 0.03;
    if (sand.pouring || strike.active || hiding || turned) {
      renderer.shadowMap.needsUpdate = true;
      shadow = { tilt: swing.tilt, face: facing };
    }
    renderer.render(scene, camera);
    camera.position.y -= jolt;
  }

  // ---------- begin ----------
  const refit = () => {
    view.resize(panels.grain || document.body.classList.contains('near'));
    measureVerdict();
  };
  addEventListener('resize', refit);
  robot.update(0, 0, MAX_TILT, 0, 1);
  sand.fill(content.news, content.pile);
  describePeriod();
  refit();
  document.fonts.ready.then(refit);
  renderer.compile(scene, camera);
  weigh();
  frame(performance.now()); // everything is in its place before the loader goes away
  progress(1);
  document.body.classList.remove('loading');
  sphere.loadPhotos();
}

boot();
