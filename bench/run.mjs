// Gives one model the frozen pack and stores its answers in bench/runs/<name>.json. Run again to continue after a stop.
//   npm run bench -- --model opus
//   VAGA_AGENT="ollama run llama3.1" npm run bench -- --name llama3.1
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib.mjs';
import { ask as askModel, pool } from '../scripts/agent.mjs';
import { BATCH, RUBRIC, schema, system, toItem } from '../scripts/rubric.mjs';
import {
  BLIND_SYSTEM,
  FUTURE_SCHEMA,
  FUTURE_SYSTEM,
  PAST_SCHEMA,
  PAST_SYSTEM,
  futurePrompt,
} from './tasks.mjs';

const arg = (k) =>
  process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ??
  (process.argv.includes(`--${k}`) ? process.argv[process.argv.indexOf(`--${k}`) + 1] : undefined);
const model = arg('model') ?? 'opus',
  effort = arg('effort'),
  custom = !!process.env.VAGA_AGENT,
  name = (arg('name') ?? model).replace(/[^\w.-]+/g, '-'),
  width = +(arg('parallel') ?? process.env.VAGA_PARALLEL ?? 6);
if (custom && !arg('name')) {
  console.error('Назвіть модель, яку запускає VAGA_AGENT: --name llama3.1');
  process.exit(1);
}
const B = path.join(ROOT, 'bench'),
  read = (f) => JSON.parse(fs.readFileSync(path.join(B, f), 'utf8'));
const Q = read('questions.json'),
  pack = read('contexts.json'),
  items = fs
    .readFileSync(path.join(B, 'items.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
const file = path.join(B, 'runs', `${name}.json`);
fs.mkdirSync(path.dirname(file), { recursive: true });
let run = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
if (run && run.pack !== pack.id) {
  console.error(`Цей запуск зроблено на іншому пакеті (${run.pack}). Дайте нову назву: --name ${name}-2`);
  process.exit(1);
}
if (run && run.rubric !== RUBRIC) {
  console.error(
    `Цей запуск зважував за іншими правилами (${run.rubric}, тепер ${RUBRIC}). Дайте нову назву: --name ${name}-2`,
  );
  process.exit(1);
}
run ??= {
  name,
  model: null,
  via: custom ? 'command' : 'claude-code',
  effort: effort ?? 'default',
  pack: pack.id,
  rubric: RUBRIC,
  started: new Date().toISOString(),
  labels: {},
  retest: {},
  past: {},
  blind: {},
  future: [],
  future_at: [], // when each answer about the future was given
  calls: 0,
  tokens_in: 0,
  tokens_out: 0,
};
const put = (r) => {
  run.model = r.model ?? run.model ?? name;
  run.calls++;
  run.tokens_in += r.tokens_in ?? 0;
  run.tokens_out += r.tokens_out ?? 0;
  run.finished = new Date().toISOString();
  fs.writeFileSync(file, JSON.stringify(run, null, 1) + '\n');
};
const cut = (list, size) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

const ask = (options) => askModel({ ...options, model, effort, name });
const jobs = [];
const weigh = (into, list, size = BATCH) => {
  for (const b of cut(
    list.filter((x) => !run[into][x.id]),
    size,
  ))
    jobs.push(async () => {
      const r = await ask({ system, prompt: JSON.stringify(b.map(toItem)), schema });
      for (const x of r.data.items) if (b[x.n]) run[into][b[x.n].id] = [x.pan, x.weight, x.theme];
      put(r);
    });
};
// Ask about the future three times: the spread shows how firm the opinion is.
for (let i = run.future.length; i < 3; i++)
  jobs.push(async () => {
    const r = await ask({
      system: FUTURE_SYSTEM,
      prompt: futurePrompt(Q, pack),
      schema: FUTURE_SCHEMA,
    });
    const a = Object.fromEntries(
      r.data.answers
        .filter((x) => Q.future.some((q) => q.id === x.id))
        .map((x) => [x.id, { p: x.probability, why: x.why }]),
    );
    if (Object.keys(a).length < Q.future.length)
      throw new Error('немає відповіді на частину питань про майбутнє');
    if (run.future.length < 3) {
      run.future.push(a);
      (run.future_at ??= []).push(new Date().toISOString());
    }
    put(r);
  });
// Every question about the past goes in a separate call: a later question would give away an earlier answer.
for (const q of Q.past) {
  const base = { today: q.as_of, question: q.question, until: q.until };
  if (run.past[q.id] == null)
    jobs.push(async () => {
      const r = await ask({
        system: PAST_SYSTEM,
        prompt: JSON.stringify({ ...base, news: pack.past[q.as_of] }),
        schema: PAST_SCHEMA,
      });
      run.past[q.id] = r.data.probability;
      put(r);
    });
  if (run.blind[q.id] == null)
    jobs.push(async () => {
      const r = await ask({
        system: BLIND_SYSTEM,
        prompt: JSON.stringify(base),
        schema: PAST_SCHEMA,
      });
      run.blind[q.id] = r.data.probability;
      put(r);
    });
}
const again = items.slice(0, 90).reverse();
weigh('labels', items);
weigh('retest', again); // the same news in another order: does the model agree with itself?

console.log(`${name}: ${jobs.length} запитів, пакет ${pack.id}`);
let s = await pool(jobs, width, (j) => j());
if (!s.stopped) {
  // what the model left out, in smaller portions
  jobs.length = 0;
  weigh('labels', items, 10);
  weigh('retest', again, 10);
  if (jobs.length) s = { ...s, ...(await pool(jobs, width, (j) => j())), failed: s.failed };
}
const missing = items.filter((x) => !run.labels[x.id]).length + again.filter((x) => !run.retest[x.id]).length;
console.log(
  `${name} (${run.model}): ваги ${Object.keys(run.labels).length}/${items.length}, минуле ${Object.keys(run.past).length}/${Q.past.length}, майбутнє ${run.future.length}/3, токенів ${run.tokens_in}+${run.tokens_out}`,
);
if (s.stopped || s.failed || missing) {
  console.log('Запустіть ту саму команду ще раз, щоб доробити решту.');
  process.exit(1);
}
