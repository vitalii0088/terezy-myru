import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Ukraine lives in the root of the project, every other conflict in conflicts/<name> with folders of the same names.
// A script works on one of them: VAGA_CONFLICT=cuba npm run update
const OTHERS = path.join(ROOT, 'conflicts');
export const CONFLICTS = [
  'ukraine',
  ...(fs.existsSync(OTHERS) ? fs.readdirSync(OTHERS) : []).filter((d) =>
    fs.existsSync(path.join(OTHERS, d, 'sources.json')),
  ),
];
export const CONFLICT = process.env.VAGA_CONFLICT || 'ukraine';
if (!CONFLICTS.includes(CONFLICT)) throw new Error(`VAGA_CONFLICT: ${CONFLICTS.join(', ')}`);
export const isMain = CONFLICT === 'ukraine';
export const homeOf = (conflict) => (conflict === 'ukraine' ? ROOT : path.join(OTHERS, conflict));
export const HOME = homeOf(CONFLICT);
export const NEWS = path.join(HOME, 'news');
export const FORECASTS = path.join(HOME, 'forecasts');
export const REPORTS = path.join(HOME, 'reports');
export const SITE_DATA = path.join(ROOT, 'site', 'data', isMain ? '' : CONFLICT);
export const configOf = (conflict) =>
  JSON.parse(fs.readFileSync(path.join(homeOf(conflict), 'sources.json'), 'utf8'));
export const config = configOf(CONFLICT);
export const DAY = 86400e3;

const kyivDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' });
export const dayOf = (d) => kyivDay.format(new Date(d));

// Frontmatter values are JSON scalars, which are also valid YAML.
export function toMd(meta, body) {
  const head = Object.entries(meta)
    .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
    .join('\n');
  return `---\n${head}\n---\n\n${body.trim()}\n`;
}

export function fromMd(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) return null;
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(': ');
    if (i < 0) continue;
    const raw = line.slice(i + 2);
    try {
      meta[line.slice(0, i)] = JSON.parse(raw);
    } catch {
      meta[line.slice(0, i)] = raw;
    }
  }
  return { meta, body: m[2] };
}

export function section(body, name) {
  const parts = ('\n' + body).split(/\n## /);
  const hit = parts.find((p) => p.startsWith(name + '\n'));
  return hit ? hit.slice(name.length + 1).trim() : '';
}

export function newsBody({ summary, why, original, url }) {
  // Model text goes on one line: a stray heading in it would break the sections.
  [summary, why] = [summary, why].map((t) => t?.replace(/\s+/g, ' ').trim());
  const out = [];
  if (summary) out.push(`## Суть\n\n${summary}`);
  if (why) out.push(`## Чому на цій шальці\n\n${why}`);
  // Quoted, so headings inside a source text never break the sections above.
  out.push(
    `## Оригінал\n\n${original
      .split('\n')
      .map((l) => `> ${l}`)
      .join('\n')}\n\n[Джерело](${url})`,
  );
  return out.join('\n\n');
}

// The first words of a text, at most k characters with the ellipsis, cut between words.
export function quote(text, k = Infinity) {
  if (text.length <= k) return text;
  const s = text.slice(0, k - 1),
    end = s.search(/\s\S*$/);
  return `${(end > k / 2 ? s.slice(0, end) : s).replace(/[\s\ud800-\udbff]+$/, '')}…`;
}

export function originalOf(body) {
  return section(body, 'Оригінал')
    .split('\n')
    .filter((l) => l.startsWith('>'))
    .map((l) => l.slice(2))
    .join('\n')
    .trim();
}

export function loadNews(from = NEWS) {
  const list = [];
  if (!fs.existsSync(from)) return list;
  for (const day of fs.readdirSync(from).sort()) {
    const dir = path.join(from, day);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.md')) continue;
      const file = path.join(dir, f);
      const doc = fromMd(fs.readFileSync(file, 'utf8'));
      if (doc) list.push({ file, ...doc });
    }
  }
  return list;
}

/** The same words of one source on one day are one report, whatever its address. */
export function reportKey(source, published, text) {
  const words = text
    .replace(/ - [^\n]{2,40}$/, '') // search results end with the name of the publisher
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return `${source}|${dayOf(published)}|${words.slice(0, 200)}`;
}

/** Whether every number of two or more digits is still there; 1500 may be written as 1,500. */
export function keepsNumbers(from, to) {
  const joined = (s) => s.replace(/(\d)[ ,.\u00a0\u202f](?=\d{3}(?!\d))/g, '$1');
  const kept = joined(to);
  return (joined(from).match(/\d{2,}/g) ?? []).every((n) => kept.includes(n));
}

export const massOf = (m) => m.weight * (config.groups[m.group]?.trust ?? 1);
