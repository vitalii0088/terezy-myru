// Keeps the site alive: once in 24 hours it collects news, weighs it, adds a new dated estimate and rebuilds the site.
//   npm run daily                  update now if the last estimate is older than 24 hours
//   npm run daily -- --force       update now in any case
//   npm run daily -- --status      when it last ran and when it is due
//   npm run daily -- --install     let macOS start it by itself; --uninstall stops that
// The system asks every hour, and this script decides whether it is time. A Mac that slept, a lost connection
// or a usage limit therefore only delays an update; the next hour tries again, and finished work is kept.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, FORECASTS, fromMd } from './lib.mjs';

const PERIOD = 24 * 3600e3,
  SLACK = 20 * 60e3,
  LABEL = 'local.terezy-myru.daily',
  DATA = path.join(ROOT, 'data'),
  LOCK = path.join(DATA, 'daily.lock'),
  UNFINISHED = path.join(DATA, 'unfinished'); // how many times the site could not be finished after an estimate
const has = (k) => process.argv.includes(`--${k}`),
  say = (s) => console.log(`${new Date().toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv' })}  ${s}`);
export const isDue = (last, now = Date.now()) => !last || now - last >= PERIOD - SLACK; // hourly checks must not push the time of day forward
const lastEstimate = () => {
  const f = fs
    .readdirSync(FORECASTS)
    .filter((x) => x.endsWith('.md'))
    .sort()
    .at(-1);
  return f ? Date.parse(fromMd(fs.readFileSync(path.join(FORECASTS, f), 'utf8')).meta.created) : 0;
};
const kyiv = (t) =>
  new Date(t).toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv', dateStyle: 'long', timeStyle: 'short' });

function lock() {
  // one update at a time
  fs.mkdirSync(DATA, { recursive: true });
  try {
    fs.writeFileSync(LOCK, String(process.pid), { flag: 'wx' });
    return true;
  } catch {
    /* taken */
  }
  if (holds(fs.readFileSync(LOCK, 'utf8'), Date.now() - fs.statSync(LOCK).mtimeMs)) return false;
  fs.writeFileSync(LOCK, String(process.pid));
  return true;
}

/** Whether a lock with this content and age (ms) belongs to an update that is still running. */
export function holds(content, age) {
  const pid = +content;
  // An empty lock is left by a full disk; an old one by a crash, and its number may belong to another program by now.
  if (!Number.isInteger(pid) || pid <= 0 || age > 6 * 3600e3) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

const step = (file, ...args) => {
  say(`▸ ${file} ${args.join(' ')}`.trim());
  const done = spawnSync(process.execPath, [path.join(ROOT, file), ...args], { cwd: ROOT, stdio: 'inherit' });
  return done.status === 0;
};

/** Rebuilds everything that is made from the news and the forecasts. */
function finish() {
  const attempts = fs.existsSync(UNFINISHED) ? +fs.readFileSync(UNFINISHED, 'utf8') || 0 : 0;
  const done = [
    'scripts/build.mjs',
    'scripts/export.mjs',
    'bench/score.mjs',
    'scripts/english.mjs --translate',
    'scripts/piles.mjs',
    'scripts/report.mjs',
  ].map((s) => step(...s.split(' ')));
  if (done.every(Boolean)) {
    fs.rmSync(UNFINISHED, { force: true });
    say('✓ Оцінку доповнено, сайт оновлено.');
    return 0;
  }
  fs.writeFileSync(UNFINISHED, String(attempts + 1));
  say('✗ Оцінку додано, але сайт зібрано не повністю. Наступна спроба за годину або вручну: npm run daily');
  return 1;
}
const isUnfinished = () => fs.existsSync(UNFINISHED) && +fs.readFileSync(UNFINISHED, 'utf8') < 5;

function update(estimate) {
  if (!lock()) {
    say('Оновлення вже триває.');
    return 0;
  }
  try {
    // Without fresh, fully weighed news there is no new estimate: better a late one than one made blind.
    for (const s of estimate ? ['scripts/collect.mjs', 'scripts/analyze.mjs', 'scripts/forecast.mjs'] : [])
      if (!step(s)) {
        say(`✗ ${s} не завершився. Наступна спроба за годину або вручну: npm run daily`);
        return 1;
      }
    return finish();
  } finally {
    fs.rmSync(LOCK, { force: true });
  }
}

const PLIST = path.join(os.homedir(), 'Library', 'LaunchAgents', `${LABEL}.plist`),
  target = `gui/${process.getuid?.()}`;
const installed = () => fs.existsSync(PLIST);
function install() {
  const claude = spawnSync('/usr/bin/which', ['claude'], { encoding: 'utf8' }).stdout.trim(),
    log = path.join(DATA, 'daily.log');
  const dirs = [
      path.dirname(process.execPath),
      claude && path.dirname(claude),
      '/usr/local/bin',
      '/usr/bin',
      '/bin',
    ].filter(Boolean),
    xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  if (process.platform !== 'darwin') {
    console.log(
      `Додайте рядок у crontab -e:\n17 * * * * cd "${ROOT}" && PATH="${[...new Set(dirs)].join(':')}" "${process.execPath}" scripts/daily.mjs >> "${log}" 2>&1`,
    );
    return 0;
  }
  if (!claude) {
    console.error('Не знайдено команду claude. Встановіть Claude Code і ввійдіть у нього.');
    return 1;
  }
  fs.mkdirSync(DATA, { recursive: true });
  fs.mkdirSync(path.dirname(PLIST), { recursive: true });
  fs.writeFileSync(
    PLIST,
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key><array><string>${xml(process.execPath)}</string><string>${xml(path.join(ROOT, 'scripts', 'daily.mjs'))}</string></array>
  <key>WorkingDirectory</key><string>${xml(ROOT)}</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${xml([...new Set(dirs)].join(':'))}</string></dict>
  <key>StartInterval</key><integer>3600</integer>
  <key>StandardOutPath</key><string>${xml(log)}</string><key>StandardErrorPath</key><string>${xml(log)}</string>
</dict></plist>
`,
  );
  spawnSync('launchctl', ['bootout', `${target}/${LABEL}`]);
  const r = spawnSync('launchctl', ['bootstrap', target, PLIST], { encoding: 'utf8' });
  if (r.status) {
    console.error(`launchctl: ${r.stderr.trim()}`);
    return 1;
  }
  console.log(
    `Готово: оцінка доповнюватиметься раз на 24 години, поки комп'ютер увімкнений.\nЖурнал: ${log}\nВимкнути: npm run daily -- --uninstall`,
  );
  return 0;
}
function uninstall() {
  spawnSync('launchctl', ['bootout', `${target}/${LABEL}`]);
  fs.rmSync(PLIST, { force: true });
  console.log('Щоденне оновлення вимкнено.');
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const last = lastEstimate();
  if (has('install')) process.exitCode = install();
  else if (has('uninstall')) process.exitCode = uninstall();
  else if (has('status'))
    console.log(
      `Остання оцінка: ${last ? kyiv(last) : 'ще немає'}\nНаступна: ${isDue(last) ? 'час уже настав' : kyiv(last + PERIOD)}\nСамостійний запуск: ${installed() ? 'увімкнено' : 'вимкнено, увімкнути: npm run daily -- --install'}`,
    );
  else if (has('force') || isDue(last)) process.exitCode = update(true);
  else if (isUnfinished()) process.exitCode = update(false);
  else if (process.stdout.isTTY)
    console.log(`Ще рано: наступна оцінка ${kyiv(last + PERIOD)}. Не чекати: npm run daily -- --force`);
}
