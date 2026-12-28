// The page: loads the data, puts the scene together and moves it.
import * as THREE from 'three';
import { addressOf, readAddress } from './address.js';
import { loadIndex, loadPhotos, loadView } from './data.js';
import { $, button, el } from './dom.js';
import { filesOf } from './grains.js';
import { dates, lang, offersOther, setWar, t, war } from './i18n.js';
import { Labels } from './labels.js';
import { Panels } from './panels.js';
import { ARM, DROP, PIVOT_Y, buildScale } from './scale.js';
import { MELT_SECONDS, Sand } from './sand.js';
import { buildSphere } from './sphere.js';
import { buildStage, drawsWithoutCard, keepSmooth } from './stage.js';
import { Strike } from './strike.js';
import { View } from './view.js';

const MAX_TILT = THREE.MathUtils.degToRad(15);
const PANS = ['war', 'peace'];
const canvas = $('scene');
const query = new URLSearchParams(location.search);
// Without a graphics card one picture takes about a second: nothing moves by itself, and it is drawn only after a change.
const light = drawsWithoutCard();
const calm = light || matchMedia('(prefers-reduced-motion: reduce)').matches;
const still = calm || query.has('still'); // no strike and no pouring: everything is in place at once

let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // the same scene on every visit

/** The loader is a sword whose blade fills with what has really arrived. */
function progress(share, stage) {
  $('blade').style.transform = `scaleY(${share})`;
  $('loader').setAttribute('aria-valuenow', Math.round(share * 100));
  if (stage) $('stage').textContent = stage;
}

/** Without the scene the page still says what matters: the answer and its reasons are written in it from the start. */
function fail(message, error) {
  console.error(error);
  document.body.classList.add('failed');
  $('why').before(el('p', 'broken', message));
  $('panel').hidden = !$('panel').childElementCount;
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
    content = await loadView(view, data.years, {
      onFile(year) {
        arrived++;
        progress(0.25 + (0.6 * arrived) / files, t.yearLoaded(year));
      },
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
  const { renderer, scene, camera } = buildStage(canvas, { light });
  const sphere = buildSphere({ renderer, camera, calm });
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
  const moment = $('moment'); // the date of the news that is falling
  let currentYear = data.years.at(-1);
  let shown = content.view;
  let wanted = shown;
  let wantedWar = war;
  let request = 0; // the number of the last period or conflict asked for
  let forecast = null;

  function describePeriod() {
    const isCurrent = ['now', 'all', currentYear].includes(shown);
    forecast = data.past[shown] ?? (isCurrent ? data.forecast : null);
    $('lead').textContent = t.lead(shown, data.windowDays);
    sayVerdict();
    $('why').hidden = !forecast;
    $('why').textContent = forecast?.retro ? t.whyPast : t.whyNow;
    const list = $('years');
    for (const b of list.children) {
      const pressed = b.dataset.view === shown;
      b.setAttribute('aria-pressed', pressed);
      if (pressed) list.scrollLeft = b.offsetLeft - (list.clientWidth - b.offsetWidth) / 2;
    }
    $('lang').href = addressOf({ lang: lang === 'en' ? 'uk' : 'en', war, view: shown }); // keeps the chosen period
  }

  /** Offers the other language to a reader whose browser prefers it, until they choose once. */
  function askLanguage() {
    const CHOSEN = 'terezy-lang-chosen';
    const ask = (on) => {
      document.body.classList.toggle('offer', on);
      $('stay').hidden = !on;
    };
    const choose = () => {
      try {
        localStorage.setItem(CHOSEN, '1');
      } catch {
        // Without storage it asks again next time.
      }
    };
    let chosen = null;
    try {
      chosen = localStorage.getItem(CHOSEN);
    } catch {
      // The same.
    }
    $('lang').addEventListener('click', choose);
    $('stay').onclick = () => {
      choose();
      ask(false);
      $('lang').focus();
    };
    ask(!chosen && offersOther(lang, navigator.languages ?? [navigator.language]));
  }

  /** The answer of the page, there from the start: the sand only shows what it rests on. */
  function sayVerdict() {
    $('ruler').hidden = !forecast;
    if (!forecast) {
      verdict.textContent = t.noForecast;
      return;
    }
    const chances = t.chances(forecast.probability);
    const [before, number, after] = forecast.retro
      ? t.verdictPast(shown, chances, forecast.happened === false)
      : t.verdict(chances, dates.long(`${forecast.until}T12:00:00Z`));
    verdict.replaceChildren(before, ' ', el('strong', '', number), ' ', after);
    $('ruler').style.setProperty('--at', forecast.probability / 100);
  }

  function sayDate() {
    if (!sand.current) return;
    const date = (shown === 'now' ? dates.long : dates.month)(sand.current.at);
    const words = date[0].toUpperCase() + date.slice(1);
    if (moment.textContent !== words) moment.textContent = words;
  }

  function setPouring(on) {
    document.body.classList.toggle('pouring', on);
    document.body.classList.remove('trouble');
    wake();
  }

  /** Hangs the photographs; in the light mode they need a dozen pictures to come out of the dark. */
  const hang = (list) => sphere.show(list).then(() => wake(12));

  /** Something did not load: these words replace the hint until another period is shown. */
  function complain(words) {
    $('lead').textContent = words;
    document.body.classList.add('trouble');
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
    moment.textContent = t.begins;
    strike.begin();
  }

  async function showPeriod(period) {
    if (period === wanted) return;
    wanted = period;
    const mine = ++request;
    let next;
    try {
      next = await loadView(period, data.years);
    } catch (e) {
      console.error(e);
      if (request !== mine) return;
      wanted = shown;
      complain(t.noPeriod);
      return;
    }
    if (request !== mine) return; // something else was chosen while this was loading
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

  /** The other conflict takes the scales: the old sand melts, the photographs turn over, the new sand pours. */
  async function showWar(next, { period = 'all', address } = {}) {
    if (next === wantedWar) return;
    wantedWar = next;
    const mine = ++request;
    markWar(next);
    panels.close();
    takeOver();
    document.body.classList.add('switching');
    sand.melt(true, still);
    let index, list, content;
    try {
      const melted = new Promise((done) => setTimeout(done, still ? 0 : MELT_SECONDS * 1000 + 50));
      const pictures = loadPhotos(next);
      index = await loadIndex(next);
      if (period !== 'now' && !index.years.includes(period)) period = 'all';
      content = await loadView(period, index.years, { conflict: next });
      if (!content.news.length) throw new Error('No news in this view');
      list = await pictures;
      await melted;
    } catch (e) {
      console.error(e);
      if (request !== mine) return;
      wantedWar = war;
      wanted = shown;
      markWar(war);
      sand.melt(false, still);
      document.body.classList.remove('switching');
      complain(t.noPeriod);
      return;
    }
    if (request !== mine) return;
    setWar(next);
    data = index;
    currentYear = data.years.at(-1);
    shown = wanted = content.view;
    Object.assign(panels, { data, photos: list });
    sand.groups = data.groups;
    hover = null;
    if (address) history.pushState(null, '', address);
    sand.fill(content.news, content.pile);
    sand.melt(false, still);
    hang(list);
    nameThings();
    describePeriod();
    weigh();
    view.resize(true);
    view.flyHome();
    document.body.classList.remove('switching');
  }

  function markWar(name) {
    const wars = $('wars');
    for (const a of wars.children) {
      if (a.dataset.war !== name) {
        a.removeAttribute('aria-current');
        continue;
      }
      a.setAttribute('aria-current', 'page');
      wars.style.setProperty('--left', `${a.offsetLeft}px`);
      wars.style.setProperty('--wide', `${a.offsetWidth}px`);
    }
    wars.classList.add('slides');
  }

  for (const a of $('wars').children)
    a.addEventListener('click', (e) => {
      if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // a new tab, as with any link
      e.preventDefault();
      const address = addressOf({ lang, war: a.dataset.war });
      showWar(a.dataset.war, { address });
    });
  addEventListener('popstate', () => {
    const { war: next, view: period } = readAddress();
    if (next !== wantedWar) showWar(next, { period });
    else showPeriod(period);
  });

  // A conflict within one year needs no list of years: the whole of it and that year are the same.
  const oneYear = () => data.years.length === 1;

  function addPeriod(period, name) {
    const b = button('', () => showPeriod(period));
    b.dataset.view = period;
    b.append(el('span', '', name));
    const estimate =
      data.past[period] ?? (period === (oneYear() ? 'all' : currentYear) ? data.forecast : null);
    const note = estimate ? t.score(estimate.probability) : period === 'now' ? t.latest : t.allNews;
    b.append(' ', el('span', 'note', note));
    $('years').append(b);
  }

  /** Everything on the page that depends on the conflict but not on the period. */
  function nameThings() {
    $('years').replaceChildren();
    addPeriod('all', t.all);
    if (!oneYear()) for (const year of data.years) addPeriod(year, year);
    addPeriod('now', t.days(data.windowDays));
    for (const [i, e] of [...$('data').children].entries()) e.textContent = t.dataName[i];
    $('models').hidden = war !== 'ukraine'; // the benchmark is about Ukraine
    document.title = t.title;
  }

  // ---------- pointer and keys ----------
  const names = { war: $('name-war'), peace: $('name-peace'), neutral: $('name-neutral') };
  const tip = $('tip');
  const caster = new THREE.Raycaster();
  const onScreen = new THREE.Vector2();
  const gaze = new THREE.Vector3();
  const HEAD = new THREE.Vector3(0, 3.7, -0.45);
  const dish = new THREE.Sphere(new THREE.Vector3(), 1.12);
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
  /** The pan under the pointer: from afar grains are too small to aim at. */
  function panAt(x, y) {
    if (view.isNear) return null;
    const ray = aim(x, y);
    const isHit = (pan) => {
      dish.center.set(0, -DROP - 0.1, 0).applyMatrix4(pans[pan].matrixWorld);
      return ray.intersectsSphere(dish);
    };
    return PANS.find(isHit) ?? null;
  }
  function openAt(x, y, byFinger) {
    const g = grainAt(x, y);
    const tiny = g && view.pixels(g.r, camera.position.distanceTo(g.world)) < 10;
    const pan = panAt(x, y) ?? (tiny ? g.pan : null);
    if (g && !(byFinger && tiny)) panels.openGrain(g);
    else if (pan) panels.openPan(pan);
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
    openAt(e.clientX, e.clientY, e.pointerType !== 'mouse');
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
    const pan = panAt(e.clientX, e.clientY);
    canvas.className = hover || pan ? 'hit' : '';
    for (const name of PANS) names[name].classList.toggle('over', name === pan);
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

  $('about').onclick = () => panels.openAbout();
  askLanguage();
  $('data').onclick = () => panels.openData();
  $('models').onclick = () => panels.openModels();
  $('why').onclick = () => panels.openForecast();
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
  const point = new THREE.Vector3();
  let nameHeight = 0;
  for (const [pan, name] of Object.entries(names)) name.onclick = () => panels.openPan(pan);

  /** Puts a name where the point is on the screen, but never over the words at the bottom. */
  function place(name, words) {
    point.project(camera);
    const x = ((point.x + 1) / 2) * view.width;
    const y = Math.min(((1 - point.y) / 2) * view.height, view.wordsTop - nameHeight - 6);
    name.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translateX(-50%)`;
    if (name.lastElementChild.textContent !== words) name.lastElementChild.textContent = words;
  }

  function drawNames() {
    for (const pan of PANS) {
      point.set(0, -DROP - 0.72, 0).applyMatrix4(pans[pan].matrixWorld);
      place(names[pan], t.news(sand.landed[pan]));
    }
    point.set(3.9, 0, 0.6); // farther out than the pan, so that the two names never meet
    place(names.neutral, t.news(data.neutral[shown] ?? sand.by.neutral.length));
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

  /** In the light mode: a few more pictures, enough for the scene to settle after a change. */
  let toDraw = 1;
  const wake = (pictures = 6) => (toDraw = Math.max(toDraw, pictures));
  if (light) {
    for (const event of ['pointerdown', 'pointerup', 'wheel', 'click', 'keydown', 'resize', 'popstate'])
      addEventListener(event, () => wake(), { capture: true, passive: true });
    addEventListener('pointermove', (e) => e.buttons && wake(), { passive: true });
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const passed = Math.max(0, now - (last ?? now)) / 1000;
    last = now;
    if (light && toDraw-- <= 0) return;
    const dt = light ? 0.25 : Math.min(0.05, passed);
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
      change: !(still || near || turning || panels.isOpen || sand.pouring || strike.active),
      dt,
    });

    if (chosen || hiding) hiding = sand.clearSight(camera.position, chosen, calm ? 1 : Math.min(1, dt * 7));
    sand.highlight(hover, chosen);
    if (near) labels.draw();
    else labels.clear();
    drawNames();

    const turned = Math.abs(swing.tilt - shadow.tilt) > 0.0008 || Math.abs(facing - shadow.face) > 0.03;
    if (sand.pouring || sand.melting || strike.active || hiding || turned) {
      renderer.shadowMap.needsUpdate = true;
      shadow = { tilt: swing.tilt, face: facing };
    }
    renderer.render(scene, camera);
    camera.position.y -= jolt;
  }

  // ---------- begin ----------
  const refit = () => {
    view.resize(panels.grain || document.body.classList.contains('near'));
    nameHeight = names.war.offsetHeight;
    markWar(wantedWar);
  };
  addEventListener('resize', refit);
  robot.update(0, 0, MAX_TILT, 0, 1);
  sand.fill(content.news, content.pile);
  nameThings();
  describePeriod();
  refit();
  document.fonts.ready.then(refit);
  renderer.compile(scene, camera);
  weigh();
  frame(performance.now()); // everything is in its place before the loader goes away
  progress(1);
  document.body.classList.remove('loading');
  hang(photos);
}

boot();
