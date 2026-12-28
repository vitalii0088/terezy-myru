// What the project was made with: models by task, counted from the records themselves, and tools with exact versions.
// Used by the "data" panel of the site and by reports/tools.md.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, FORECASTS, REPORTS, fromMd, isMain } from './lib.mjs';
import { modelName } from '../src/i18n.js';

const lines = (f) =>
  fs.existsSync(f)
    ? fs
        .readFileSync(f, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];
const md = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.md'))
        .map((f) => fromMd(fs.readFileSync(path.join(dir, f), 'utf8')).meta)
    : [];
const tally = (list) => {
  const o = {};
  for (const m of list) if (m) o[modelName(m)] = (o[modelName(m)] ?? 0) + 1;
  return o;
};

const TOOLS = [
  // name on the site, npm package, licence, address
  ['Three.js', 'three', 'MIT', 'https://threejs.org'],
  ['Rapier', '@dimforge/rapier3d-compat', 'Apache-2.0', 'https://rapier.rs'],
  ['esbuild', 'esbuild', 'MIT', 'https://esbuild.github.io'],
];
export function made(news) {
  const usage = {}; // calls and tokens are known since the counter was added
  for (const u of lines(path.join(REPORTS, 'usage.jsonl'))) {
    const t = (usage[u.task] ??= { calls: 0, tokens_in: 0, tokens_out: 0 });
    for (const k of Object.keys(t)) t[k] += u[k] ?? 0;
  }
  // The benchmark is about Ukraine.
  const runs = (isMain ? fs.readdirSync(path.join(ROOT, 'bench', 'runs')) : [])
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'bench', 'runs', f), 'utf8')));
  const translated = {};
  for (const u of lines(path.join(REPORTS, 'usage.jsonl')))
    if (u.task === 'translate')
      for (const [m, n] of Object.entries(u.models))
        translated[modelName(m)] = (translated[modelName(m)] ?? 0) + n;
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8')).packages;
  return {
    // "models" counts news items for weigh, forecasts for forecast, requests for bench and translate
    models: [
      { task: 'weigh', models: tally(news.map((n) => n.meta.model)), ...usage.weigh },
      {
        task: 'forecast',
        models: tally(
          [...md(FORECASTS), ...md(path.join(FORECASTS, 'years'))].map((m) =>
            /^claude-/.test(m.model) ? m.model : null,
          ),
        ),
        ...usage.forecast,
      },
      {
        task: 'bench',
        models: Object.fromEntries(runs.map((r) => [modelName(r.model ?? r.name), r.calls])),
        ...['calls', 'tokens_in', 'tokens_out'].reduce(
          (o, k) => ({ ...o, [k]: runs.reduce((s, r) => s + (r[k] ?? 0), 0) }),
          {},
        ),
      },
      { task: 'translate', models: translated, ...usage.translate },
    ].filter((x) => Object.keys(x.models).length),
    tools: TOOLS.map(([name, pkg, license, link]) => ({
      name,
      version: lock[`node_modules/${pkg}`]?.version ?? '',
      license,
      link,
    })),
  };
}
