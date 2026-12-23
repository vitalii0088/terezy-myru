// Writes the whole archive as one table for researchers: data/news.csv and data/news.jsonl (labels and links, no source texts).
// The site offers the same table for download.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, dayOf, loadNews, section } from './lib.mjs';

const OUT = path.join(ROOT, 'data');
fs.mkdirSync(OUT, { recursive: true });
const rows = loadNews()
  .sort((a, b) => a.meta.published.localeCompare(b.meta.published))
  .map(({ meta: m, body }) => ({
    id: m.id,
    date: dayOf(m.published),
    published: m.published,
    source: m.source,
    source_name: m.source_name,
    group: m.group,
    pan: m.pan,
    weight: m.pan === 'skip' ? '' : m.weight,
    theme: m.theme ?? '',
    same_event_as: m.event ?? '',
    title_uk: m.title,
    summary_uk: section(body, 'Суть'),
    why_uk: section(body, 'Чому на цій шальці'),
    rubric: m.rubric ?? '',
    model: m.model ?? '',
    url: m.url,
  }));
const cell = (v) => {
  let s = String(v);
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}; // a leading "=" would run as a formula in a spreadsheet
const head = Object.keys(rows[0]);
fs.writeFileSync(
  path.join(OUT, 'news.csv'),
  '\ufeff' + [head.join(','), ...rows.map((r) => head.map((h) => cell(r[h])).join(','))].join('\n') + '\n',
);
fs.writeFileSync(path.join(OUT, 'news.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
fs.mkdirSync(path.join(ROOT, 'site', 'data'), { recursive: true });
fs.copyFileSync(path.join(OUT, 'news.csv'), path.join(ROOT, 'site', 'data', 'news.csv'));
console.log(`data/: ${rows.length} новин`);
