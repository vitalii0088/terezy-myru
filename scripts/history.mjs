// Fills the archive back to the first day of the conflict: a fixed quota per source per month,
// so that every year is sampled the same way. Safe to stop and run again: a month is topped up to its quota,
// so raising perMonth in sources.json extends the archive instead of starting over.
// Usage: node scripts/history.mjs [from YYYY-MM] [to YYYY-MM] [--only=source-id,...]
import { DAY, config, dayOf, loadNews, originalOf, reportKey } from './lib.mjs';
import { concerns, rss, save, sleep, telegramPage, thin } from './fetch.mjs';
import { words } from './words.mjs';

const START = Date.parse(config.warStart + 'T00:00:00Z'),
  END = Date.now() - config.windowDays * DAY;
const months = [];
for (
  let d = new Date(config.warStart.slice(0, 7) + '-01T00:00:00Z');
  +d < END;
  d.setUTCMonth(d.getUTCMonth() + 1)
)
  months.push(d.toISOString().slice(0, 7));
const only = process.argv
  .find((a) => a.startsWith('--only='))
  ?.slice(7)
  .split(',');
const [from = months[0], to = months.at(-1)] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const range = months.filter((m) => m >= from && m <= to);
const bounds = (m) => {
  const a = Date.parse(m + '-01T00:00:00Z'),
    n = new Date(a);
  n.setUTCMonth(n.getUTCMonth() + 1);
  return [Math.max(a, START), Math.min(+n, END)];
};

const seen = new Set(),
  reports = new Set(),
  have = new Map(),
  posts = new Map(); // posts: known Telegram number -> time
for (const { meta: m, body } of loadNews()) {
  seen.add(m.url);
  reports.add(reportKey(m.source, m.published, originalOf(body)));
  const post = m.url.match(/^https:\/\/t\.me\/([^/]+)\/(\d+)$/);
  if (post) posts.set(post[1], [...(posts.get(post[1]) ?? []), { id: +post[2], t: Date.parse(m.published) }]);
  if (Date.parse(m.published) < END) {
    const k = `${m.source}|${dayOf(m.published).slice(0, 7)}`;
    have.set(k, (have.get(k) ?? 0) + 1);
  }
}
const good = (i, a, b, src) => {
  const t = Date.parse(i.published);
  return (
    t >= a &&
    t < b &&
    i.text.length >= 30 &&
    !seen.has(i.url) &&
    /^https?:\/\//.test(i.url) &&
    concerns(src, i.text)
  );
};
let total = 0;
const gaps = [];
function keep(src, list, limit) {
  let n = 0;
  for (const i of list) {
    if (n >= limit) break;
    const k = reportKey(src.id, i.published, i.text);
    if (reports.has(k)) continue;
    reports.add(k);
    if (save(src, i, seen)) {
      n++;
      total++;
    }
  }
  return n;
}

// News search returns the most relevant articles of the month first.
async function searchMonth(src, m, need) {
  const [a, b] = bounds(m),
    day = (t) => new Date(t).toISOString().slice(0, 10);
  const q = `${src.query ?? words.query} site:${src.site} after:${day(a - DAY)} before:${day(b + DAY)}`;
  const loc =
    { uk: 'hl=uk&gl=UA&ceid=UA:uk', es: 'hl=es-419&gl=MX&ceid=MX:es-419' }[src.lang] ??
    'hl=en-US&gl=US&ceid=US:en';
  const items = await rss({
    ...src,
    titleOnly: true,
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&${loc}`,
  });
  return keep(
    src,
    items.filter((i) => good(i, a, b, { ...src, filter: config.strict && src.filter })),
    need,
  );
}

// Telegram has no search by date, so the post number is found by interpolation.
function finder(channel) {
  const pts = [{ id: 1, t: Date.parse('2016-01-01') }, ...(posts.get(channel) ?? [])].sort(
    (x, y) => x.id - y.id,
  );
  const learn = (marks) => {
    for (const m of marks) if (!pts.some((p) => p.id === m.id)) pts.push(m);
    pts.sort((x, y) => x.id - y.id);
  };
  return async (target) => {
    if (pts.length === 1) {
      learn((await telegramPage(channel)).marks);
      const first = (await telegramPage(channel, 40)).marks;
      learn(first);
    }
    let best = null;
    for (let k = 0; k < 14; k++) {
      const hi = pts.find((p) => p.t >= target) ?? pts.at(-1),
        lo = [...pts].reverse().find((p) => p.t < target) ?? pts[0];
      const guess =
        hi.id <= lo.id
          ? hi.id
          : Math.round(lo.id + ((target - lo.t) / Math.max(1, hi.t - lo.t)) * (hi.id - lo.id));
      const ask = Math.max(
        2,
        Math.min(pts.at(-1).id, k > 3 && k % 2 ? Math.round((lo.id + hi.id) / 2) : guess) + 10,
      );
      const page = await telegramPage(channel, ask);
      if (!page.marks.length) break;
      learn(page.marks);
      // Deleted posts leave gaps: remember that nothing newer exists below the number we asked for.
      const newest = page.marks.at(-1);
      if (newest.id < ask - 60) learn([{ id: ask - 1, t: newest.t }]);
      const off = Math.min(...page.marks.map((x) => Math.abs(x.t - target)));
      if (!best || off < best.off) best = { off, items: page.items };
      if (off < 1.5 * DAY) break;
      await sleep(150);
    }
    return best?.items ?? [];
  };
}

async function run(src) {
  const find = src.type === 'telegram' ? finder(src.channel) : null;
  let n = 0;
  for (const m of range) {
    const need = src.perMonth - (have.get(`${src.id}|${m}`) ?? 0);
    if (need <= 0) continue;
    try {
      if (!find) n += await searchMonth(src, m, need);
      else {
        const [a, b] = bounds(m);
        if (b - a < DAY) continue;
        const halves = [Math.ceil(need / 2), Math.floor(need / 2)],
          got = new Map(),
          shares = have.has(`${src.id}|${m}`) ? [0.1, 0.52] : [0.27, 0.77]; // a top-up reads other weeks
        for (const [k, share] of shares.entries()) {
          const items = (await find(a + (b - a) * share))
            .filter((i) => good(i, a, b, src))
            .sort((x, y) => x.published.localeCompare(y.published));
          for (const i of thin(items, halves[k])) got.set(i.url, i);
        }
        n += keep(src, [...got.values()], need);
      }
    } catch (e) {
      gaps.push(`${src.name} ${m}: ${e.message}`);
    }
    await sleep(find ? 150 : 500);
  }
  console.log(`✓ ${src.name}: ${n}`);
}

const list = config.sources.filter((s) => s.perMonth && (!only || only.includes(s.id)));
const tg = list.filter((s) => s.type === 'telegram'),
  web = list.filter((s) => s.type !== 'telegram');
const lane = async (q) => {
  for (let s; (s = q.shift());) await run(s);
};
await Promise.all([...tg.map(run), ...Array.from({ length: 5 }, () => lane(web))]);
console.log(`Архів ${range[0]} – ${range.at(-1)}: додано ${total}, прогалин ${gaps.length}`);
for (const g of gaps.slice(0, 12)) console.log('  ' + g);
