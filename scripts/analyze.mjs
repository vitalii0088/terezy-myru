// Asks a model which pan each unread news item belongs to, and how heavy it is.
//   node scripts/analyze.mjs [--limit=100]
import fs from 'node:fs';
import { loadNews, toMd, newsBody, originalOf, section } from './lib.mjs';
import { ask, pool, meter } from './agent.mjs';
import { BATCH, RUBRIC, schema, slip, system, toItem, usable } from './rubric.mjs';

const MODEL = process.env.VAGA_SORT_MODEL || 'haiku',
  EFFORT = process.env.VAGA_SORT_EFFORT || 'low',
  PARALLEL = +process.env.VAGA_PARALLEL || 12;
const limit = +(process.argv.find((a) => a.startsWith('--limit='))?.slice(8) ?? Infinity);

const stale = (n) =>
  n.meta.rubric !== RUBRIC ||
  (n.meta.pan !== 'skip' &&
    slip(n.meta.title, section(n.body, 'Суть'), section(n.body, 'Чому на цій шальці')));
const pending = () =>
  loadNews()
    .filter(stale)
    .map((n) => ({
      ...n,
      linked: n.meta.rubric === RUBRIC ? n.meta.event : undefined,
      meta: { ...n.meta, rubric: 0 },
    }))
    .sort((a, b) => a.meta.published.localeCompare(b.meta.published))
    .slice(0, limit);
// Neighbours in time go together, so reports of one event usually meet in one batch.
const cut = (list, size) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

let list = pending(),
  done = 0;
const total = list.length,
  log = meter('weigh'),
  t0 = Date.now();
console.log(
  `Зважую ${total} новин (${Math.ceil(total / BATCH)} пакетів, модель ${MODEL}, паралельно ${PARALLEL})`,
);

async function weigh(batch) {
  const items = batch.map(toItem),
    r = await ask({ system, prompt: JSON.stringify(items), schema, model: MODEL, effort: EFFORT });
  log.add(r);
  const got = new Set();
  for (const x of r.data.items) {
    const n = batch[x.n];
    if (!n || got.has(x.n) || !usable(x, items[x.n].only_title)) continue;
    got.add(x.n);
    const twin = x.event >= 0 && x.event < x.n && x.pan !== 'skip' ? batch[x.event].meta.id : n.linked,
      original = originalOf(n.body);
    const { event: _, ...meta } = n.meta;
    n.meta = {
      ...meta,
      title: x.title || n.meta.title,
      pan: x.pan,
      weight: x.weight,
      theme: x.theme,
      rubric: RUBRIC,
      model: r.model,
      ...(twin ? { event: twin } : {}),
    };
    fs.writeFileSync(
      n.file,
      toMd(
        n.meta,
        newsBody({
          summary: x.summary || (x.pan === 'skip' ? '' : x.title),
          why: x.why,
          original,
          url: n.meta.url,
        }),
      ),
    );
    done++;
  }
  if (done % 600 < BATCH)
    console.log(`  ${done}/${total}, ${Math.round(done / ((Date.now() - t0) / 60e3))} за хвилину`);
}

const state = await pool(cut(list, BATCH), PARALLEL, weigh);
if (!state.stopped) {
  list = list.filter((n) => n.meta.rubric !== RUBRIC);
  if (list.length) await pool(cut(list, 10), PARALLEL, weigh); // what a model left out
}
const s = log.end({ items: done });
console.log(
  `Зважено ${done} за ${s.seconds ?? 0} с, токенів: ${s.tokens_in} на вхід, ${s.tokens_out} на вихід. Лишилося: ${total - done}.`,
);
// A few stubborn items may wait for the next run, but a forecast must not rest on half of the news.
if (total - done > Math.max(3, total * 0.02)) process.exit(1);
