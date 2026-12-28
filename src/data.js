// Everything the page downloads: site/data and site/bench, made by "npm run build".
import { filesOf, newsOf } from './grains.js';
import { lang, war } from './i18n.js';

const own = lang === 'en' ? 'en/' : ''; // texts have an English copy, coordinates do not need one
export const DATA = war === 'ukraine' ? 'data/' : `data/${war}/`;
const PHOTOS = war === 'ukraine' ? 'photos/' : `photos/${war}/`;
const pending = new Map();
const kyivYear = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', year: 'numeric' });
let version = '';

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

/** The list of views, forecasts and statistics. The page starts this request before the code has arrived. */
export async function loadIndex() {
  const index = await json(globalThis.earlyIndex ?? fetch(`${DATA}${own}index.json`));
  // Files of one build belong together: a new build gets new addresses, past any cache.
  version = `?v=${Date.parse(index.built)}`;
  return index;
}

/** The news of a view and the places where its grains lie. */
export async function loadView(view, years, onFile = () => {}) {
  const pile = once(`${DATA}pile-${view}.json${version}`);
  const files = filesOf(view, years).map(async (year) => {
    const news = await once(`${DATA}${own}${year}.json${version}`);
    onFile(year);
    return news;
  });
  const news = newsOf(view, (await Promise.all(files)).flat());
  return { view, news, pile: await pile };
}

export async function loadGrainText(grain) {
  const year = kyivYear.format(new Date(grain.at));
  return (await once(`${DATA}${own}${year}.text.json${version}`))[grain.id];
}

export const loadBenchmark = () => once(`bench/${own}results.json`);

/** Titles, authors and addresses of the photographs. The scene can do without them. */
export const loadPhotos = async () => {
  const list = await json(fetch(own ? `${DATA}en/photos.json` : `${PHOTOS}photos.json`)).catch(() => []);
  return list.map((p) => ({ ...p, file: PHOTOS + p.file }));
};
