// Makes the copy of the project that may be published: the same code, labels and links, but texts of news agencies
// are cut to a short quotation ("openText" of a group in sources.json). The full archive never leaves this folder.
//   npm run open                 writes ../vaga-open
//   npm run open -- <folder>
//   npm run open -- --force      also overwrites what was changed in the open copy
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  CONFLICTS,
  ROOT,
  config,
  configOf,
  fromMd,
  quote,
  section,
  toMd,
  newsBody,
  originalOf,
} from './lib.mjs';

const OUT = path.resolve(
    process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(ROOT, '..', 'vaga-open'),
  ),
  MARK = '"open": true';
const inside = (a, b) => (path.relative(a, b) + path.sep).split(path.sep)[0] !== '..';
if (config.open) {
  console.error('Це вже відкрита версія.');
  process.exit(1);
}
if (inside(ROOT, OUT) || inside(OUT, ROOT)) {
  console.error('Відкрита версія має лежати поза текою проєкту.');
  process.exit(1);
}

const git = (...args) =>
  execFileSync('git', [...args, '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 })
    .split('\0')
    .filter((f) => f && fs.existsSync(path.join(ROOT, f)));
const stop = (reason, list = []) => {
  console.error(
    [reason, ...list.slice(0, 20).map((f) => `  ${f}`), list.length > 20 ? '  …' : ''].join('\n').trim(),
  );
  process.exit(1);
};

// Only what git already knows is published, besides the records that the daily update adds by itself.
const RECORDS = /^(?:conflicts\/[^/]+\/)?(news|forecasts|reports|translations)\/.*\.(md|jsonl?)$/;
const untracked = git('ls-files', '-o', '--exclude-standard');
const strangers = untracked.filter((f) => !RECORDS.test(f));
if (strangers.length)
  stop('Цих файлів немає в git. Додайте їх (git add) або впишіть у .gitignore:', strangers);
const files = [...git('ls-files', '-c'), ...untracked];

const SKIP = new Set(['.git', 'node_modules', 'data', 'site/data', 'site/bench', 'site/app.js', 'site/index.html', 'site/en', 'site/cuba', 'site/sitemap.xml', 'site/robots.txt', 'site/llms.txt']); // prettier-ignore
const walk = (dir, base = '') =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const name = base + e.name;
    if (SKIP.has(name) || e.name === '.DS_Store') return [];
    return e.isDirectory() ? walk(path.join(dir, e.name), `${name}/`) : [name];
  });
const sum = (f) =>
  createHash('sha1')
    .update(fs.readFileSync(path.join(OUT, f)))
    .digest('hex');

// What this script wrote last time. Anything else in the open copy is somebody's contribution and must not be lost.
const LEDGER = path.join(ROOT, 'data', 'open.json');
const ledger = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : {};
const before = ledger[OUT] ?? {};
let old = [];
if (fs.existsSync(OUT) && fs.readdirSync(OUT).length) {
  const conf = path.join(OUT, 'sources.json');
  if (!fs.existsSync(conf) || !fs.readFileSync(conf, 'utf8').includes(MARK))
    stop(`У ${OUT} лежить щось інше. Виберіть порожню теку.`);
  const there = walk(OUT);
  const present = new Set(there);
  const foreign = [
    ...there.filter((f) => before[f] !== sum(f)),
    ...Object.keys(before).filter((f) => !present.has(f)),
  ];
  if (foreign.length && !process.argv.includes('--force'))
    stop(
      `У відкритій версії є зміни, яких тут немає (${foreign.length}). Перенесіть їх сюди, а тоді запустіть з --force:`,
      foreign,
    );
  const known = new Set(files);
  old = there.filter((f) => !known.has(f));
}

const configs = Object.fromEntries(CONFLICTS.map((c) => [c, configOf(c)]));
const conflictOf = (f) => f.match(/^conflicts\/([^/]+)\//)?.[1] ?? 'ukraine';
const limit = (group, conflict = 'ukraine') => configs[conflict].groups[group]?.openText ?? Infinity;
let cut = 0,
  bench = 0;
for (const f of files) {
  const from = path.join(ROOT, f),
    to = path.join(OUT, f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  if (/^(conflicts\/[^/]+\/)?news\/.*\.md$/.test(f)) {
    const n = fromMd(fs.readFileSync(from, 'utf8')),
      text = originalOf(n.body),
      short = quote(text, limit(n.meta.group, conflictOf(f)));
    if (short !== text) {
      cut++;
      fs.writeFileSync(
        to,
        toMd(
          n.meta,
          newsBody({
            summary: section(n.body, 'Суть'),
            why: section(n.body, 'Чому на цій шальці'),
            original: short,
            url: n.meta.url,
          }),
        ),
      );
      continue;
    }
  } else if (f === 'bench/items.jsonl') {
    fs.writeFileSync(
      to,
      fs
        .readFileSync(from, 'utf8')
        .trim()
        .split('\n')
        .map((l) => {
          const x = JSON.parse(l),
            text = quote(x.text, limit(x.group));
          if (text !== x.text) bench++;
          return JSON.stringify({ ...x, text });
        })
        .join('\n') + '\n',
    );
    continue;
  } else if (/^(conflicts\/[^/]+\/)?sources\.json$/.test(f)) {
    fs.writeFileSync(to, fs.readFileSync(from, 'utf8').replace('{', `{\n  ${MARK},`));
    continue;
  }
  fs.copyFileSync(from, to);
}
for (const f of old) fs.rmSync(path.join(OUT, f));
ledger[OUT] = Object.fromEntries(files.map((f) => [f, sum(f)]));
fs.mkdirSync(path.dirname(LEDGER), { recursive: true });
fs.writeFileSync(LEDGER, JSON.stringify(ledger));
console.log(
  `Відкрита версія: ${OUT}\nФайлів ${files.length}, скорочено новин ${cut}, у пакеті порівняння ${bench}, прибрано застарілих ${old.length}`,
);
