// Compares all runs of the current pack: bench/results.json (read by the site) and reports/models.md.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib.mjs';
import { FUTURE_SCHEMA, FUTURE_SYSTEM, futurePrompt } from './tasks.mjs';

const B = path.join(ROOT, 'bench'),
  read = (f) => JSON.parse(fs.readFileSync(path.join(B, f), 'utf8'));
const Q = read('questions.json'),
  pack = read('contexts.json');
const items = fs
  .readFileSync(path.join(B, 'items.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l));
const runs = fs
  .readdirSync(path.join(B, 'runs'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => read(`runs/${f}`))
  .filter((r) => r.pack === pack.id);
const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length,
  median = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const round = (x, k = 3) => (x == null || Number.isNaN(x) ? null : +x.toFixed(k));
const RECENT = '2026-07-01'; // questions asked since this day are the least likely to be remembered

function kappa(pairs) {
  // agreement beyond chance
  if (pairs.length < 20) return null;
  const n = pairs.length,
    po = pairs.filter(([a, b]) => a === b).length / n;
  let pe = 0;
  for (const c of new Set(pairs.flat()))
    pe += (pairs.filter(([a]) => a === c).length / n) * (pairs.filter(([, b]) => b === c).length / n);
  return pe === 1 ? 1 : (po - pe) / (1 - pe);
}
const pans = (a, b) =>
  Object.keys(a)
    .filter((id) => b[id])
    .map((id) => [a[id][0], b[id][0]]);
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function brier(answers, qs) {
  // mean squared error of the probabilities: 0 is perfect, 0.25 is always saying 50%
  const e = qs.filter((q) => answers?.[q.id] != null).map((q) => (answers[q.id] / 100 - q.answer) ** 2);
  if (!e.length) return null;
  // Answers of one half-year hang together (one reshuffle moves several people), so whole periods are resampled.
  const by = {};
  for (const [i, q] of qs.filter((q) => answers?.[q.id] != null).entries())
    (by[q.as_of ?? q.id] ??= []).push(e[i]);
  const parts = Object.values(by).length > 2 ? Object.values(by) : e.map((x) => [x]);
  const boot = Array.from({ length: 2000 }, () =>
    mean(parts.flatMap(() => parts[Math.floor(rnd() * parts.length)])),
  ).sort((a, b) => a - b);
  return { n: e.length, score: round(mean(e)), low: round(boot[50]), high: round(boot[1949]) };
}
const recent = Q.past.filter((q) => q.as_of >= RECENT),
  solved = Q.future.filter((q) => q.answer != null);

// The median answer to every solved question, from the answers given before the outcome was known.
function foresight(r) {
  const given = (i) => (r.future_at?.[i] ?? r.finished ?? r.started).slice(0, 10);
  const answers = solved.map((q) => {
    const early = r.future.filter((a, i) => a[q.id] && given(i) < q.resolved).map((a) => a[q.id].p);
    return [q.id, early.length ? median(early) : null];
  });
  return Object.fromEntries(answers);
}

const done = (r) => Q.past.every((q) => r.past[q.id] != null && r.blind[q.id] != null);
const models = runs
  .map((r) => {
    const p = Object.fromEntries(
      Q.future
        .filter((q) => r.future.some((a) => a[q.id]))
        .map((q) => {
          const l = r.future.map((a) => a[q.id]).filter(Boolean),
            m = median(l.map((x) => x.p));
          return [
            q.id,
            {
              p: m,
              low: Math.min(...l.map((x) => x.p)),
              high: Math.max(...l.map((x) => x.p)),
              why: l.find((x) => x.p === m).why,
            },
          ];
        }),
    );
    const others = runs
      .filter((o) => o !== r && o.rubric === r.rubric && Object.keys(o.labels).length)
      .map((o) => kappa(pans(r.labels, o.labels)))
      .filter((x) => x != null);
    const share = (x) =>
      round(
        Object.values(r.labels).filter((l) => l[0] === x).length / Math.max(1, Object.keys(r.labels).length),
      );
    return {
      name: r.name,
      model: r.model,
      via: r.via,
      effort: r.effort,
      date: (r.finished ?? r.started).slice(0, 10),
      items: Object.keys(r.labels).length,
      ...(done(r) ? {} : { partial: Object.keys(r.past).length }), // scores on different questions cannot be compared
      past: done(r) ? brier(r.past, Q.past) : null,
      recent: done(r) ? brier(r.past, recent) : null,
      blind: done(r) ? brier(r.blind, Q.past) : null,
      blindRecent: done(r) ? brier(r.blind, recent) : null,
      kinds: Object.fromEntries(
        Object.keys(Q.kinds).map((k) => [
          k,
          done(r)
            ? (brier(
                r.past,
                Q.past.filter((q) => q.kind === k),
              )?.score ?? null)
            : null,
        ]),
      ),
      solved: brier(foresight(r), solved),
      agree: others.length ? round(mean(others)) : null,
      self: round(kappa(pans(r.labels, r.retest))),
      pans: { war: share('war'), peace: share('peace'), neutral: share('neutral'), skip: share('skip') },
      weight: round(
        mean(
          Object.values(r.labels)
            .filter((l) => l[0] !== 'skip')
            .map((l) => l[1]),
        ),
        2,
      ),
      future: p,
      answers: Object.fromEntries(Q.past.map((q) => [q.id, r.past[q.id] ?? null])),
    };
  })
  .sort((a, b) => (a.past?.score ?? 9) - (b.past?.score ?? 9));
const base = mean(Q.past.map((q) => q.answer));
const results = {
  pack: pack.id,
  asked: Q.asked,
  news: pack.future.length,
  items: items.length,
  kinds: Q.kinds,
  recentFrom: RECENT,
  recentCount: recent.length,
  solved: solved.length,
  baseline: { half: 0.25, share: round(base), rate: round(base * (1 - base)) },
  models,
  past: Q.past,
  future: Q.future,
};
fs.writeFileSync(path.join(B, 'results.json'), JSON.stringify(results));

// Everything a visitor needs to question any chat model without installing anything.
const prompt = `${FUTURE_SYSTEM}\n\nВідповідай одним об'єктом JSON без пояснень довкола, за цією схемою:\n${JSON.stringify(FUTURE_SCHEMA)}\n\nДані:\n${futurePrompt(Q, pack)}`;
fs.mkdirSync(path.join(ROOT, 'site', 'bench'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'site', 'bench', 'prompt.txt'), prompt);
fs.writeFileSync(path.join(ROOT, 'site', 'bench', 'results.json'), JSON.stringify(results));
fs.copyFileSync(path.join(B, 'questions.json'), path.join(ROOT, 'site', 'bench', 'questions.json'));

const ci = (x) => (x ? `${x.score.toFixed(3)} (${x.low.toFixed(2)}–${x.high.toFixed(2)})` : '–'),
  num = (x) => x?.toFixed(2) ?? '–',
  pc = (x) => (x == null ? '–' : `${Math.round(x * 100)}%`);
const table = (head, rows) =>
  [
    `| ${head.join(' | ')} |`,
    `|${head.map(() => '---').join('|')}|`,
    ...rows.map((r) => `| ${r.join(' | ')} |`),
  ].join('\n');
fs.writeFileSync(
  path.join(ROOT, 'reports', 'models.md'),
  `# Порівняння моделей

Пакет даних \`${pack.id}\`. Файл створено автоматично командою \`npm run score\`. Як це рахується, описано в [methodology.md](../docs/methodology.md).

## Прогнози щодо подій, відповідь на які вже відома

Оцінка Браєра: 0 — ідеально, 0,25 — завжди казати «50 на 50», ${(base * (1 - base)).toFixed(3)} — завжди називати частку відповідей «так» у цьому наборі (${pc(base)}). Менше означає краще. У дужках 95-відсотковий інтервал, отриманий бутстрепом.

${table(
  [
    'Модель',
    `Усі ${Q.past.length} питань`,
    `Те саме без новин`,
    `${recent.length} найновіших`,
    'Найновіші без новин',
  ],
  models.map((m) => [`${m.name} (\`${m.model}\`)`, ci(m.past), ci(m.blind), ci(m.recent), ci(m.blindRecent)]),
)}

${
  models.some((m) => m.partial)
    ? `Ще не завершено й тому без оцінки: ${models
        .filter((m) => m.partial)
        .map((m) => `${m.name} (${m.partial} із ${Q.past.length} питань)`)
        .join(', ')}.

`
    : ''
}**Не читайте це як рейтинг.** Моделі могли пам'ятати, чим усе скінчилося. Стовпчик «без новин» показує, скільки модель знає сама. Інтервали широкі, бо незалежних періодів лише дев'ять. Чесно порівняти моделі можна буде за питаннями про майбутнє, коли з'являться відповіді (зараз: ${solved.length} із ${Q.future.length}).

## За видом питань

${table(
  ['Модель', ...Object.values(Q.kinds)],
  models.map((m) => [m.name, ...Object.keys(Q.kinds).map((k) => m.kinds[k]?.toFixed(3) ?? '–')]),
)}

## Як моделі зважують однакові ${items.length} новин

Каппа Коена: 1 — повна згода, 0 — збіг не кращий за випадковий. Правильних відповідей тут немає, тому це міра згоди, а не якості.

${table(
  ['Модель', 'Згода з іншими', 'Згода із собою', 'Війна', 'Мир', 'Нейтральні', 'Відкинуто', 'Середня вага'],
  models.map((m) => [
    m.name,
    num(m.agree),
    num(m.self),
    pc(m.pans.war),
    pc(m.pans.peace),
    pc(m.pans.neutral),
    pc(m.pans.skip),
    num(m.weight),
  ]),
)}

${
  solved.length
    ? `## Прогнози майбутнього, які вже справдилися або ні

Рахуються лише запуски, зроблені до того, як відповідь стала відомою.

${table(
  ['Модель', 'Питань', 'Оцінка Браєра'],
  models.map((m) => [m.name, m.solved?.n ?? 0, ci(m.solved)]),
)}

`
    : ''
}## Що моделі думають про майбутнє

Питання записано ${Q.asked}. У клітинці медіана трьох відповідей, у дужках найменша й найбільша.

${table(
  ['Питання', 'До', ...models.map((m) => m.name), 'Сталося'],
  Q.future.map((q) => [
    q.question,
    q.until,
    ...models.map((m) => {
      const x = m.future[q.id];
      return x ? `${x.p}% (${x.low}–${x.high})` : '–';
    }),
    q.answer == null ? '' : q.answer ? 'так' : 'ні',
  ]),
)}

## Питання з відомою відповіддю

${table(
  ['Від', 'До', 'Питання', 'Відповідь', ...models.map((m) => m.name)],
  Q.past.map((q) => [
    q.as_of,
    q.until,
    q.question,
    q.answer ? 'так' : 'ні',
    ...models.map((m) => (m.answers[q.id] == null ? '–' : `${m.answers[q.id]}%`)),
  ]),
)}
`,
);
for (const m of models)
  console.log(
    `${m.name.padEnd(14)} ${m.model?.padEnd(20)} минуле ${ci(m.past)}  без новин ${ci(m.blind)}  найновіші ${ci(m.recent)}  згода ${num(m.agree)}, із собою ${num(m.self)}`,
  );
