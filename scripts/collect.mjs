// Collects recent posts from sources.json and stores each one as news/<day>/<id>.md
import { DAY, config, dayOf, loadNews, originalOf, reportKey } from './lib.mjs';
import { TOPIC, rss, save, telegram, thin } from './fetch.mjs';

const since = Date.now() - config.windowDays * DAY;
const known = new Map(); // source|day -> count
const seen = new Set();
const reports = new Set();
for (const n of loadNews()) {
  const k = `${n.meta.source}|${dayOf(n.meta.published)}`;
  known.set(k, (known.get(k) ?? 0) + 1);
  seen.add(n.meta.url);
  reports.add(reportKey(n.meta.source, n.meta.published, originalOf(n.body)));
}

let total = 0,
  failed = 0;
async function run(src) {
  let items;
  try {
    items = await (src.type === 'telegram' ? telegram(src, since) : rss(src));
  } catch (e) {
    failed++;
    console.error(`✗ ${src.name}: ${e.message}`);
    return;
  }
  const found = items.length;
  items = items
    .filter((i) => {
      const t = Date.parse(i.published);
      if (!(t >= since && t <= Date.now()) || !/^https?:\/\//.test(i.url) || i.text.length < 30) return false;
      if (seen.has(i.url) || (src.filter && !TOPIC.test(i.text))) return false;
      const key = reportKey(src.id, i.published, i.text);
      if (reports.has(key)) return false;
      reports.add(key);
      return true;
    })
    .sort((a, b) => a.published.localeCompare(b.published));

  const days = Map.groupBy
    ? Map.groupBy(items, (i) => dayOf(i.published))
    : items.reduce((m, i) => {
        const d = dayOf(i.published);
        return m.set(d, [...(m.get(d) ?? []), i]);
      }, new Map());
  let saved = 0;
  for (const [day, list] of days) {
    for (const i of thin(list, src.perDay - (known.get(`${src.id}|${day}`) ?? 0))) {
      if (!save(src, i, seen)) continue;
      saved++;
    }
  }
  total += saved;
  console.log(`✓ ${src.name}: знайдено ${found}, збережено ${saved}`);
}

await Promise.all(config.sources.map(run));
console.log(`Нових новин: ${total}. Джерел з помилкою: ${failed} із ${config.sources.length}.`);
// Without a third of the sources the picture would be lopsided: better a late estimate.
if (failed > config.sources.length / 3) process.exit(1);
