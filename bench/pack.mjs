// Freezes what every model gets to read: bench/items.jsonl (news to weigh) and bench/contexts.json (news known on a given day).
// The pack is made once per edition. Remaking it makes older runs incomparable, so it asks for --force.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, DAY, dayOf, loadNews, massOf, originalOf } from '../scripts/lib.mjs';
import { isTitleOnly } from '../scripts/rubric.mjs';

const B = path.join(ROOT, 'bench'),
  file = path.join(B, 'contexts.json');
if (fs.existsSync(file) && !process.argv.includes('--force')) {
  console.error('Пакет уже є. Новий зробить старі запуски непорівнянними; якщо це свідомо, додайте --force.');
  process.exit(1);
}
const Q = JSON.parse(fs.readFileSync(path.join(B, 'questions.json'), 'utf8'));
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex');
const news = loadNews().sort(
  (a, b) => a.meta.published.localeCompare(b.meta.published) || a.meta.id.localeCompare(b.meta.id),
);
const byId = new Map(news.map((n) => [n.meta.id, n]));

// 300 items: 60 a year, a quarter from each group of sources. The order by hash is random but repeatable.
const items = [];
for (let y = 2022; y <= 2026; y++)
  for (const g of ['ukraine', 'intl', 'agency', 'russia'])
    items.push(
      ...news
        .filter((n) => dayOf(n.meta.published).startsWith(String(y)) && n.meta.group === g)
        .sort((a, b) => hash('edition1' + a.meta.id).localeCompare(hash('edition1' + b.meta.id)))
        .slice(0, 15),
    );
items.sort((a, b) => hash(a.meta.id).localeCompare(hash(b.meta.id)));
const title = (n) => originalOf(n.body).split('\n')[0];
fs.writeFileSync(
  path.join(B, 'items.jsonl'),
  items
    .map((n) => {
      const text = originalOf(n.body).slice(0, 700);
      return JSON.stringify({
        id: n.meta.id,
        source_name: n.meta.source_name,
        group: n.meta.group,
        published: n.meta.published,
        url: n.meta.url,
        ...(isTitleOnly(text, title(n)) ? { only_title: true } : {}),
        text,
      });
    })
    .join('\n') + '\n',
);

// News before the morning of the day, in the words of the source and without our labels: the heaviest ones plus the latest politics.
const line = (n) => ({
  date: dayOf(n.meta.published),
  source: n.meta.source_name,
  text: originalOf(n.body)
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260),
});
const usable = news.filter((n) => ['peace', 'war', 'neutral'].includes(n.meta.pan) && !n.meta.event);
function context(asOf, days, k, latest) {
  const span = usable.filter((n) => {
    const d = dayOf(n.meta.published);
    return d < asOf && Date.parse(asOf) - Date.parse(d) <= days * DAY;
  });
  const top = [...span].sort(
    (a, b) => massOf(b.meta) - massOf(a.meta) || b.meta.published.localeCompare(a.meta.published),
  );
  const pick = new Set([
    ...top.filter((n) => n.meta.theme === 'talks').slice(0, k * 0.3),
    ...top.filter((n) => n.meta.theme === 'politics').slice(0, k * 0.3),
    ...top.slice(0, k * 0.4),
  ]);
  for (const n of [...span].reverse()) {
    if (pick.size >= k + latest) break;
    if (['talks', 'politics', 'captives'].includes(n.meta.theme)) pick.add(n);
  }
  return [...pick].sort((a, b) => a.meta.published.localeCompare(b.meta.published));
}
const past = {};
for (const q of Q.past) {
  for (const id of q.evidence) {
    const n = byId.get(id);
    if (!n) {
      console.error(`✗ ${q.id}: немає новини ${id}`);
      process.exitCode = 1;
    } else if (q.answer && dayOf(n.meta.published) < q.as_of) {
      console.error(`✗ ${q.id}: доказ ${id} старший за дату питання`);
      process.exitCode = 1;
    }
  }
  past[q.as_of] ??= context(q.as_of, 45, 40, 10).map(line);
}
const future = context(Q.asked, 75, 110, 30).map(line);
const pack = { edition: 1, made: new Date().toISOString().slice(0, 10), past, future };
pack.id = hash(
  JSON.stringify([
    past,
    future,
    items.map((n) => n.meta.id),
    Q.past.map((q) => q.question),
    Q.future.map((q) => q.question),
  ]),
).slice(0, 8);
fs.writeFileSync(file, JSON.stringify(pack));
console.log(
  `Пакет ${pack.id}: ${items.length} новин для зважування, ${Q.past.length} питань про минуле, ${Q.future.length} про майбутнє (${future.length} новин), файл ${(fs.statSync(file).size / 1024).toFixed(0)} КБ`,
);
