// Rebuilds what the site shows, from the news and the forecasts; asks no model.
//   npm run build                        every conflict
//   VAGA_CONFLICT=cuba npm run build     only this one
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CONFLICTS, ROOT } from './lib.mjs';

/** The scripts that make the data of one conflict, in order. */
export const siteSteps = (conflict, { translate = false } = {}) => [
  'scripts/build.mjs',
  'scripts/export.mjs',
  ...(conflict === 'ukraine' ? ['bench/score.mjs'] : []), // the benchmark is about Ukraine
  `scripts/english.mjs${translate ? ' --translate' : ''}`,
  'scripts/piles.mjs',
  'scripts/pages.mjs',
];

/** Runs one script on one conflict. @returns {boolean} whether it succeeded */
export function runOn(conflict, command) {
  const [file, ...args] = command.split(' ');
  const done = spawnSync(process.execPath, [path.join(ROOT, file), ...args], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, VAGA_CONFLICT: conflict },
  });
  return done.status === 0;
}

export const chosenConflicts = () => (process.env.VAGA_CONFLICT ? [process.env.VAGA_CONFLICT] : CONFLICTS);

if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const conflict of chosenConflicts()) {
    console.log(`▸ ${conflict}`);
    if (!siteSteps(conflict).every((s) => runOn(conflict, s))) process.exit(1);
  }
