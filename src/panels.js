// The panel at the side (on a phone, at the bottom): a grain, the forecast, the models, the data, the policy.
import { DATA, loadBenchmark, loadGrainText } from './data.js';
import { $, button, el, inOwnWords, link, section, table, wrap } from './dom.js';
import { dates, modelName, t, war } from './i18n.js';
import { modelsPanel } from './models.js';

const day = (date) => dates.long(`${date}T12:00:00Z`);
const dim = (text) => el('p', 'dim', text);
const text = (words) => el('p', '', words);

export class Panels {
  /**
   * @param {object} options
   * @param {object} options.data index.json
   * @param {object[]} options.photos
   * @param {Sand} options.sand
   * @param {() => { view: string, forecast: object }} options.now what the page shows at the moment
   * @param {(grain: object) => void} options.onGrain a grain was opened
   * @param {() => void} options.onLeaveGrain a grain was closed and nothing took its place
   */
  constructor({ data, photos, sand, now, onGrain, onLeaveGrain }) {
    Object.assign(this, { data, photos, sand, now, onGrain, onLeaveGrain });
    this.node = $('panel');
    this.grain = null; // the open one
    this.returnFocus = null;
    this.request = 0; // the number of the last panel asked for
  }

  get isOpen() {
    return !this.node.hidden;
  }

  open(nodes, { wide = false, buttons = [] } = {}) {
    if (!this.isOpen) this.returnFocus = document.activeElement;
    const foot = wrap(
      'div',
      'row foot',
      ...buttons,
      button(t.close, () => this.close()),
    );
    this.node.classList.toggle('wide', wide);
    this.node.replaceChildren(...nodes.filter(Boolean), foot);
    this.node.hidden = false;
    this.node.scrollTop = 0;
    document.body.classList.add('reading');
    this.node.focus({ preventScroll: true });
  }

  /** Also forgets a panel that is still loading, or it would open over whatever comes next. */
  close() {
    const wasGrain = this.grain;
    this.grain = null;
    this.request++;
    if (wasGrain) this.onLeaveGrain();
    if (!this.isOpen) return;
    this.node.hidden = true;
    document.body.classList.remove('reading');
    if (this.returnFocus?.isConnected) this.returnFocus.focus({ preventScroll: true });
  }

  /** Another panel takes the place of a grain. @returns {number} the number of this request */
  leaveGrain() {
    this.grain = null;
    return ++this.request;
  }

  // ---------- one news item ----------
  async openGrain(g) {
    const request = ++this.request;
    this.grain = g;
    this.onGrain(g);
    const body = await loadGrainText(g).catch((e) => console.error(e));
    if (this.request !== request) return; // another panel was opened meanwhile
    const { summary, why, url, also = [] } = body ?? { summary: t.noText };
    const place = g.pan === 'neutral' ? t.place.neutral : `${t.place[g.pan]}, ${t.weight(g.w)}`;
    const step = (label, by) => {
      const other = this.neighbour(by);
      const b = button(label, () => this.openGrain(other));
      b.disabled = !other;
      return b;
    };
    this.open(
      [
        el('p', `side ${g.pan}`, place),
        inOwnWords('h2', g.title),
        summary && inOwnWords('p', summary),
        why && section(t.whyHere, text(why)),
        this.data.groups[g.group]?.trust < 1 && dim(t.party),
        dim(`${g.source}, ${dates.stamp(g.at)}`),
        wrap(
          'div',
          'row',
          link(t.source, url, 'out'),
          ...also.map((x) => link(t.also(x.source), x.url, 'out plain')),
        ),
      ],
      { buttons: [step(t.prev, -1), step(t.next, 1)] },
    );
  }

  neighbour(by) {
    const pile = this.sand.by[this.grain.pan];
    return pile[pile.indexOf(this.grain) + by];
  }

  // ---------- the forecast ----------
  openForecast() {
    this.leaveGrain();
    const { view, forecast: f } = this.now();
    const until = day(f.until);
    const { by, mass } = this.sand;
    const neutral = this.data.neutral[view] ?? 0;
    const note = f.retro ? t.noteHindsight : t.noteNow(dates.stamp(f.created));
    this.open([
      el('h2', '', t.forecast(f.probability)),
      text(f.retro ? t.askedPast(view, until) : t.askedNow(until)),
      f.story && text(f.story),
      f.changed && section(t.changed, text(f.changed)),
      this.points(f.reasons, 'ol'),
      f.undercurrents?.length && section(t.under, dim(t.underNote), this.points(f.undercurrents, 'div')),
      !f.retro && this.data.history.length > 1 && this.history(this.data.history),
      section(t.toPeace, text(f.to_peace)),
      section(t.toWar, text(f.to_war)),
      section(
        t.how,
        text(t.howText(Math.round(mass.war), Math.round(mass.peace), by.neutral.length, neutral)),
      ),
      dim(`${note} ${t.by(modelName(f.model))}`),
    ]);
  }

  /** Reasons, each with the news it rests on. */
  points(list, tag) {
    const rows = list.map((point) => {
      const grains = point.ids.map((id) => this.sand.byId.get(id)).filter(Boolean);
      const news = grains.map((g) => button(g.title, () => this.openGrain(g), `ref ${g.pan}`));
      return wrap(tag === 'ol' ? 'li' : 'div', '', text(point.text), ...news);
    });
    return wrap(tag, 'points', ...rows);
  }

  /** The estimate day by day: a line once there are enough days for one, and the numbers themselves. */
  history(list) {
    const rows = list.slice(-7).reverse();
    return section(
      t.history,
      list.length > 2 ? chart(list) : null,
      table(
        t.historyHead,
        rows.map((x) => [day(x.date), x.probability]),
      ),
      dim(t.historyNote),
    );
  }

  // ---------- the models ----------
  async openModels() {
    const request = this.leaveGrain();
    try {
      const results = await loadBenchmark();
      if (this.request !== request) return;
      this.open([modelsPanel({ results, repo: this.data.repo, day })], { wide: true });
    } catch (e) {
      console.error(e);
      if (this.request === request) this.open([el('h2', '', t.noModels), text(t.retry)]);
    }
  }

  // ---------- the data ----------
  openData() {
    this.leaveGrain();
    const { stats: s, made } = this.data;
    const download = el('a', 'out', t.download);
    download.href = `${DATA}news.csv`;
    download.download = `terezy-news${war === 'ukraine' ? '' : `-${war}`}.csv`;
    const total = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);
    const names = (counts) =>
      Object.keys(counts)
        .map((m) => m.replaceAll(' ', '\u00a0'))
        .join(', ');
    const tools = made.tools.flatMap((x, i) => [i ? ', ' : '', link(`${x.name} ${x.version}`, x.link)]);
    this.open([
      el('h2', '', t.read(s.weighed)),
      text(t.sample(s.sources.length, day(s.from), day(s.to))),
      text(t.headlines),
      t.translated && text(t.translated),
      wrap('div', 'row', download, war === 'ukraine' ? button(t.testModel, () => this.openModels()) : ''),
      section(
        t.byYear,
        table(
          t.yearHead,
          s.years.map((y) => [y.year, y.war, y.peace, y.neutral, y.skip]),
        ),
      ),
      section(
        t.bySource,
        table(
          t.sourceHead,
          s.sources.map((x) => [link(x.name, x.link) ?? x.name, x.total]),
        ),
      ),
      section(
        t.made,
        table(
          t.madeHead,
          made.models.map((x) => [t.task[x.task](total(x.models)), names(x.models)]),
        ),
        dim(t.madeNote),
        wrap('p', '', t.tools, ...tools, '.'),
      ),
      this.photos.length && section(t.photos, dim(t.photosNote), credits(this.photos)),
    ]);
  }

  // ---------- the policy ----------
  openAbout() {
    this.leaveGrain();
    const repo = link(this.data.repo.replace('https://', ''), this.data.repo);
    this.open([
      el('h2', '', t.about.title),
      ...t.about.parts.map(([title, words]) => section(title, text(words))),
      repo && wrap('p', '', t.about.fix, repo),
    ]);
  }
}

/** "CC BY 4.0" with a link to its text, which the licence asks for. */
const licence = (name) => {
  const version = name.match(/^CC BY (\d\.\d)$/)?.[1];
  return version ? link(name, `https://creativecommons.org/licenses/by/${version}/`) : name;
};

const credits = (photos) =>
  wrap(
    'ul',
    'credits',
    ...photos.map((p) =>
      wrap('li', '', link(p.title, p.page), wrap('span', 'dim', ` ${p.author}, `, licence(p.license))),
    ),
  );

function svg(tag, attributes) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
  return e;
}

function chart(list) {
  const first = list[0];
  const last = list.at(-1);
  const time = (x) => Date.parse(x.date);
  const top = Math.max(40, ...list.map((x) => x.probability + 5));
  const x = (d) => 6 + (288 * (time(d) - time(first))) / (time(last) - time(first));
  const y = (probability) => 94 - (88 * probability) / top;
  const label = t.historyAlt(day(first.date), day(last.date), first.probability, last.probability);
  const root = svg('svg', { viewBox: '0 0 300 100', class: 'moves', role: 'img', 'aria-label': label });
  const line = list.map((d) => `${x(d).toFixed(1)} ${y(d.probability).toFixed(1)}`).join('L');
  root.append(
    svg('path', { d: `M6 ${y(0)}H294`, class: 'axis' }),
    svg('path', { d: `M${line}`, class: 'line' }),
  );
  for (const d of list) {
    const spot = svg('circle', { cx: x(d), cy: y(d.probability), r: list.length > 40 ? 6 : 9, class: 'hit' });
    const title = svg('title', {});
    title.textContent = `${day(d.date)}: ${d.probability}`;
    spot.append(title);
    root.append(spot);
  }
  root.append(svg('circle', { cx: x(last), cy: y(last.probability), r: 4, class: 'end' }));
  return root;
}
