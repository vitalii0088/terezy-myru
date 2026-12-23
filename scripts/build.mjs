// Packs the Markdown archive into site/data/: index.json (views and forecasts), <year>.json (grains) and <year>.text.json (their texts).
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import {
  ROOT,
  FORECASTS,
  DAY,
  config,
  dayOf,
  loadNews,
  section,
  fromMd,
  originalOf,
  reportKey,
} from './lib.mjs';
import { thin } from './fetch.mjs';
import { stats } from './stats.mjs';
import { made } from './made.mjs';

const OUT = path.join(ROOT, 'site', 'data');
fs.mkdirSync(OUT, { recursive: true });
const archive = loadNews().sort((a, b) => a.meta.published.localeCompare(b.meta.published));
// The window ends with the newest news, not with the build: a site rebuilt a month later still shows its last days.
const start = Date.parse(archive.at(-1).meta.published) - config.windowDays * DAY;
const news = archive.filter((n) => ['peace', 'war', 'neutral'].includes(n.meta.pan));

// The last days are read far more densely than the archive. For the year and whole-war views,
// every source gets the same monthly quota everywhere, or the present would outweigh the past.
const groups = new Map();
for (const n of news) {
  const k = `${n.meta.source}|${dayOf(n.meta.published).slice(0, 7)}`;
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(n);
}
const quota = Object.fromEntries(config.sources.map((s) => [s.id, s.perMonth ?? 0]));
const even = new Set();
for (const list of groups.values()) for (const n of thin(list, quota[list[0].meta.source] ?? 0)) even.add(n);

// Several sources may report one event: the scales count it once, under the first report that they show.
// Links may form a chain (C repeats B, B repeats A), and one report may have been found under two addresses.
const isRecent = (n) => Date.parse(n.meta.published) >= start;
const byId = new Map(news.map((n) => [n.meta.id, n]));
const firstOf = new Map();
for (const n of news) {
  const key = reportKey(n.meta.source, n.meta.published, originalOf(n.body));
  if (!firstOf.has(key)) firstOf.set(key, n);
}
function eventOf(n) {
  const path = new Set();
  for (let at = n; ;) {
    path.add(at);
    const first = firstOf.get(reportKey(at.meta.source, at.meta.published, originalOf(at.body)));
    const next = first === at ? byId.get(at.meta.event) : first;
    if (!next || path.has(next)) return at;
    at = next;
  }
}
const events = new Map();
for (const n of news) {
  const event = eventOf(n);
  if (!events.has(event)) events.set(event, []);
  events.get(event).push(n);
}
const also = new Map();
const twins = new Set();
for (const reports of events.values()) {
  const shown = reports.filter((n) => even.has(n) || isRecent(n));
  const main = shown.find((n) => even.has(n)) ?? shown[0];
  for (const n of shown) {
    if (n === main) continue;
    even.delete(n);
    if (isRecent(n) && !isRecent(main)) continue; // the last days still need it
    twins.add(n);
    if (!also.has(main)) also.set(main, []);
    also.get(main).push(n);
  }
}

// Neutral news lies on the floor, at most FLOOR grains per view (a = whole war, y = its year, n = last days).
// The sample goes by a hash of the id, so it stays nearly the same when the archive grows.
const FLOOR = 420,
  floor = new Map(),
  neutral = {};
function lay(view, mark, list) {
  neutral[view] = list.length;
  const rank = new Map(list.map((n) => [n, createHash('sha1').update(n.meta.id).digest('hex')]));
  for (const n of list.sort((a, b) => (rank.get(a) < rank.get(b) ? -1 : 1)).slice(0, FLOOR))
    floor.set(n, (floor.get(n) ?? '') + mark);
}
const grey = news.filter((n) => n.meta.pan === 'neutral' && !twins.has(n)),
  yearOf = (n) => dayOf(n.meta.published).slice(0, 4);
lay(
  'all',
  'a',
  grey.filter((n) => even.has(n)),
);
lay('now', 'n', grey.filter(isRecent));
for (const y of new Set(news.map(yearOf)))
  lay(
    y,
    'y',
    grey.filter((n) => even.has(n) && yearOf(n) === y),
  );

const years = {},
  texts = {}; // the scene needs only the first; texts are fetched when a grain is opened
for (const n of news) {
  const m = n.meta,
    recent = isRecent(n);
  if (twins.has(n) || (m.pan === 'neutral' ? !floor.has(n) : !recent && !even.has(n))) continue;
  const y = yearOf(n);
  (years[y] ??= []).push({
    id: m.id,
    pan: m.pan,
    w: m.weight,
    group: m.group,
    source: m.source_name,
    at: m.published.slice(0, 16) + 'Z',
    title: m.title,
    ...(even.has(n) ? { even: 1 } : {}),
    ...(recent ? { recent: 1 } : {}),
    ...(floor.has(n) ? { floor: floor.get(n) } : {}),
  });
  (texts[y] ??= {})[m.id] = {
    url: m.url,
    summary: section(n.body, 'Суть'),
    why: section(n.body, 'Чому на цій шальці'),
    ...(also.has(n)
      ? { also: also.get(n).map((x) => ({ source: x.meta.source_name, url: x.meta.url })) }
      : {}),
  };
}
for (const [y, list] of Object.entries(years)) {
  fs.writeFileSync(path.join(OUT, `${y}.json`), JSON.stringify(list));
  fs.writeFileSync(path.join(OUT, `${y}.text.json`), JSON.stringify(texts[y]));
}

const read = (f) => fromMd(fs.readFileSync(f, 'utf8')).meta;
const daily = fs
    .readdirSync(FORECASTS)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => read(path.join(FORECASTS, f))),
  last = daily.at(-1);
// How the estimate moved: the last one of every day.
const history = Object.values(
  Object.fromEntries(
    daily.map((f) => [
      dayOf(f.created),
      { date: dayOf(f.created), probability: f.probability, ...(f.changed ? { changed: f.changed } : {}) },
    ]),
  ),
);
const past = {};
for (const y of Object.keys(years)) {
  const f = path.join(FORECASTS, 'years', `${y}.md`);
  if (fs.existsSync(f)) past[y] = { ...read(f), happened: config.outcomes?.[y] ?? null };
}
fs.writeFileSync(
  path.join(OUT, 'index.json'),
  JSON.stringify({
    built: new Date().toISOString(),
    windowDays: config.windowDays,
    warStart: config.warStart,
    groups: config.groups,
    repo: config.repo ?? '',
    years: Object.keys(years),
    neutral,
    forecast: last ?? null,
    history,
    past,
    stats: stats(archive),
    made: made(archive),
  }),
);
for (const [y, l] of Object.entries(years)) {
  const c = (p) => l.filter((n) => n.even && n.pan === p).length;
  console.log(`${y}: мир ${c('peace')}, війна ${c('war')}, нейтральні ${neutral[y]}`);
}
