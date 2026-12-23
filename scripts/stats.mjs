import { config, dayOf } from './lib.mjs';

export const THEMES = {
  front: 'Бої',
  strikes: 'Удари',
  talks: 'Переговори',
  captives: 'Полонені',
  politics: 'Політика',
  aid: 'Допомога і санкції',
  other: 'Інше',
};
export const PANS = { war: 'війна', peace: 'мир', neutral: 'нейтральна', skip: 'відкинуто' };

const linkOf = (s) => (s?.channel ? `https://t.me/${s.channel}` : s?.site ? `https://${s.site}` : '');
const count = () => ({ total: 0, war: 0, peace: 0, neutral: 0, skip: 0 });
const add = (o, m) => {
  o.total++;
  if (m.pan) o[m.pan]++;
  return o;
};

// One pass over the archive (sorted by date) for both the report and the site.
export function stats(news) {
  const all = count(),
    years = new Map(),
    sources = new Map(),
    themes = new Map(),
    groups = {},
    months = new Set();
  const conf = new Map(config.sources.map((s) => [s.id, s]));
  for (const { meta: m } of news) {
    const day = dayOf(m.published),
      y = day.slice(0, 4);
    add(all, m);
    months.add(day.slice(0, 7));
    if (!years.has(y)) years.set(y, { year: y, ...count() });
    add(years.get(y), m);
    if (!sources.has(m.source))
      sources.set(m.source, {
        id: m.source,
        name: [m.source_name, conf.get(m.source)?.topic].filter(Boolean).join(', '),
        group: m.group,
        titles: !!conf.get(m.source)?.titleOnly || !!conf.get(m.source)?.site,
        link: linkOf(conf.get(m.source)),
        from: day,
        ...count(),
        months: new Set(),
      });
    const s = add(sources.get(m.source), m);
    s.to = day;
    s.months.add(day.slice(0, 7));
    if (m.theme && m.pan !== 'skip') {
      if (!themes.has(m.theme)) themes.set(m.theme, { name: THEMES[m.theme] ?? m.theme, ...count() });
      add(themes.get(m.theme), m);
    }
    groups[m.group] = (groups[m.group] ?? 0) + 1;
  }
  const by = (a, b) => b.total - a.total;
  return {
    total: all.total,
    weighed: news.filter((n) => n.meta.pan).length,
    pans: all,
    groups,
    from: news.length ? dayOf(news[0].meta.published) : '',
    to: news.length ? dayOf(news.at(-1).meta.published) : '',
    years: [...years.values()],
    themes: [...themes.values()].sort(by),
    sources: [...sources.values()]
      .sort(by)
      .map(({ months: own, ...s }) => ({ ...s, gaps: months.size - own.size })),
  };
}
