// Everything the page downloads: site/data and site/bench, made by "npm run build".
import { filesOf, newsOf } from './grains.js';
import { lang, war } from './i18n.js';

const own = lang === 'en' ? 'en/' : ''; // texts have an English copy, coordinates do not need one
const folder = (name, conflict) => (conflict === 'ukraine' ? `${name}/` : `${name}/${conflict}/`);
export const dataFolder = (conflict = war) => folder('data', conflict);
const pending = new Map();
const kyivYear = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', year: 'numeric' });
const versions = {}; // of the data of each conflict

async function json(response) {
  const r = await response;
  if (!r.ok) throw new Error(`${r.url}: ${r.status}`);
  return r.json();
}

/** Downloads a file once; after a failure the next call tries again. */
function once(url) {
  if (!pending.has(url)) {
    const request = json(fetch(url)).catch((e) => {
      pending.delete(url);
      throw e;
    });
    pending.set(url, request);
  }
  return pending.get(url);
}

/** The list of views, forecasts and statistics. The page starts the first request before the code has arrived. */
export async function loadIndex(conflict = war) {
  const early = globalThis.earlyIndex;
  globalThis.earlyIndex = null;
  const index = await json(early ?? fetch(`${dataFolder(conflict)}${own}index.json`));
  // Files of one build belong together: a new build gets new addresses, past any cache.
  versions[conflict] = `?v=${Date.parse(index.built)}`;
  return index;
}

/** The news of a view and the places where its grains lie. */
export async function loadView(view, years, { conflict = war, onFile = () => {} } = {}) {
  const [from, version] = [dataFolder(conflict), versions[conflict]];
  const pile = once(`${from}pile-${view}.json${version}`);
  const files = filesOf(view, years).map(async (year) => {
    const news = await once(`${from}${own}${year}.json${version}`);
    onFile(year);
    return news;
  });
  const news = newsOf(view, (await Promise.all(files)).flat());
  return { view, news, pile: await pile };
}

export async function loadGrainText(grain) {
  const year = kyivYear.format(new Date(grain.at));
  return (await once(`${dataFolder()}${own}${year}.text.json${versions[war]}`))[grain.id];
}

export const loadBenchmark = () => once(`bench/${own}results.json`);

/** Titles, authors and addresses of the photographs. The scene can do without them. */
export const loadPhotos = async (conflict = war) => {
  const from = folder('photos', conflict);
  const list = await json(fetch(`${own ? `${dataFolder(conflict)}en/` : from}photos.json`)).catch(() => []);
  return list.map((p) => ({ ...p, file: from + p.file }));
};
