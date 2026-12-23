// The "models" panel: what each model expects, how it guessed the past, and a way to ask your own.
import { button, el, link, section, table, wrap } from './dom.js';
import { lang, t } from './i18n.js';

const words = t.m;
const STORED = 'terezy-my-run';
const dim = (text) => el('p', 'dim', text);
const text = (content) => el('p', '', content);
const decimal = (x) => x.toFixed(2).replace('.', lang === 'en' ? '.' : ',');
const score = (x) => (x ? decimal(x.score) : '–');
const percent = (x) => `${Math.round(x * 100)}%`;

// ---------- the visitor's own run, kept in this browser only ----------
function readStored(pack) {
  try {
    const run = JSON.parse(localStorage.getItem(STORED));
    return run?.pack === pack ? run : null;
  } catch {
    return null;
  }
}

function store(run) {
  try {
    if (run) localStorage.setItem(STORED, JSON.stringify(run));
    else localStorage.removeItem(STORED);
  } catch {
    // a private window: the run lives until the page is closed
  }
}

/** Finds the first JSON object in a text that may have words around it. */
function findJson(source) {
  const end = source.lastIndexOf('}') + 1;
  for (let a = source.indexOf('{'); a >= 0 && a <= 5000; a = source.indexOf('{', a + 1)) {
    try {
      return JSON.parse(source.slice(a, end));
    } catch {
      // not here: try the next brace
    }
  }
  return null;
}

/** Reads an answer pasted from any chat. Returns { future } or { error } that says what to fix. */
export function readAnswer(source, questions) {
  const list = findJson(source)?.answers;
  if (!Array.isArray(list)) return { error: words.badJson };
  const future = {};
  for (const x of list) {
    const p = x?.probability == null || x.probability === '' ? NaN : Number(x.probability);
    if (!questions.some((q) => q.id === x?.id) || !(p >= 0 && p <= 100)) continue;
    if (p > 0 && p < 1) return { error: words.fractions };
    const rounded = Math.min(99, Math.max(1, Math.round(p)));
    future[x.id] = { p: rounded, low: rounded, high: rounded, why: String(x.why ?? '').slice(0, 400) };
  }
  const missing = questions.filter((q) => !future[q.id]).length;
  return missing ? { error: words.missing(missing, questions.length) } : { future };
}

/** The question on which a run differs most from the average of the other models. */
function widestGap(run, questions, models) {
  let widest = { question: questions[0], gap: -1 };
  for (const question of questions) {
    const others = models.map((m) => m.future[question.id]?.p).filter((p) => p != null);
    if (!others.length) continue;
    const average = others.reduce((a, b) => a + b, 0) / others.length;
    const gap = Math.abs(run.future[question.id].p - average);
    if (gap > widest.gap) widest = { question, gap };
  }
  return widest.question;
}

/** Saves the visitor's run in the format of bench/runs, ready for a pull request. */
function download(run) {
  const answers = Object.entries(run.future).map(([id, { p, why }]) => [id, { p, why }]);
  const file = {
    name: run.name.replace(/[^\p{L}\p{N}.-]+/gu, '-'),
    model: run.name,
    via: 'paste',
    effort: 'default',
    pack: run.pack,
    started: run.date,
    finished: run.date,
    labels: {},
    retest: {},
    past: {},
    blind: {},
    future: [Object.fromEntries(answers)],
  };
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' }));
  a.download = `${file.name}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** One question: the chosen model's estimate, all models on one line, and their reasons inside. */
function questionRow(q, models, main, day) {
  const answered = models.filter((m) => m.future[q.id]);
  const track = el('div', 'track');
  track.setAttribute('aria-hidden', 'true');
  for (const m of [...answered].sort((a, b) => (a === main) - (b === main))) {
    const { p } = m.future[q.id];
    const dot = el('i', m === main ? 'on' : '');
    dot.style.left = `${p}%`;
    dot.title = `${m.name}: ${p}%`;
    track.append(dot);
  }
  const reasons = answered.map((m) => {
    const { p, low, high, why } = m.future[q.id];
    const spread = high - low >= 5 ? words.spread(low, high) : '';
    return wrap(
      'li',
      m === main ? 'on' : '',
      el('b', '', `${m.name}: ${p}%`),
      el('span', '', spread),
      text(why),
    );
  });
  const estimate = main?.future[q.id];
  const outcome = q.answer == null ? '' : words.answer(q.answer);
  const row = wrap(
    'details',
    '',
    wrap(
      'summary',
      '',
      el('span', 'q', q.question),
      el('span', 'p', estimate ? `${estimate.p}%` : '–'),
      track,
    ),
    dim(`${words.until(day(q.until))} ${q.rule}${outcome}`),
    wrap('ul', '', ...reasons),
  );
  row.dataset.id = q.id;
  return row;
}

/** Scores on questions whose answers are known, and how far the models agree about the news. */
function pastScores(results) {
  const tested = results.models.filter((m) => m.past);
  const waiting = results.models.filter((m) => m.partial);
  const compared = tested.filter((m) => m.agree != null);
  const solved = results.solved && [
    text(words.solved(results.solved)),
    table(
      words.solvedHead,
      results.models.map((m) => [m.name, m.solved?.n ?? 0, score(m.solved)]),
    ),
  ];
  const past =
    tested.length &&
    section(
      words.past,
      text(words.pastText(results.past.length, decimal(results.baseline.rate))),
      ...(solved || []),
      table(
        words.pastHead(results.recentCount),
        tested.map((m) => [m.name, score(m.past), score(m.blind), score(m.recent)]),
      ),
      dim(words.pastNote),
    );
  const unfinished = waiting.map((m) => `${m.name}, ${words.of(m.partial, results.past.length)}`).join('; ');
  const agreement =
    compared.length &&
    section(
      words.agree,
      text(words.agreeText(results.items)),
      table(
        words.agreeHead,
        compared.map((m) => [
          m.name,
          decimal(m.agree),
          m.self == null ? '–' : decimal(m.self),
          percent(m.pans.war),
          percent(m.pans.peace),
        ]),
      ),
    );
  return [past, waiting.length && dim(words.waiting(unfinished)), agreement].filter(Boolean);
}

export function modelsPanel({ results, repo, day }) {
  let mine = readStored(results.pack);
  const everyone = () => [
    ...results.models.filter((m) => Object.keys(m.future).length),
    ...(mine ? [mine] : []),
  ];
  let chosen = mine?.name ?? everyone()[0]?.name;

  const pick = el('div', 'pick');
  const questions = el('div', 'questions');
  function draw() {
    const models = everyone();
    const main = models.find((m) => m.name === chosen) ?? models[0];
    pick.replaceChildren(
      ...models.map((m) => {
        const b = button(m.name, () => {
          chosen = m.name;
          draw();
        });
        b.setAttribute('aria-pressed', m === main);
        return b;
      }),
    );
    const open = new Set([...questions.querySelectorAll('details[open]')].map((d) => d.dataset.id));
    questions.replaceChildren(
      ...Object.entries(results.kinds).map(([kind, name]) => {
        const rows = results.future
          .filter((q) => q.kind === kind)
          .map((q) => questionRow(q, models, main, day));
        for (const row of rows) row.open = open.has(row.dataset.id);
        return section(name, ...rows);
      }),
    );
  }

  const own = ownAgent({
    results,
    repo,
    current: () => mine,
    onChange(run) {
      mine = run;
      store(run);
      chosen = run?.name ?? everyone()[0]?.name;
      draw();
    },
  });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const toOwn = () => own.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  draw();
  return wrap(
    'div',
    'models',
    el('h2', '', words.title),
    text(words.intro(day(results.asked))),
    button(words.run, toOwn, 'solid'),
    pick,
    dim(words.legend),
    questions,
    ...pastScores(results),
    own,
  );
}

/** Steps for asking any other model: copy the prompt, paste the answer, compare. */
function ownAgent({ results, repo, current, onChange }) {
  const name = Object.assign(el('input'), {
    id: 'agent-name',
    placeholder: words.nameHint,
    maxLength: 40,
    autocomplete: 'off',
  });
  const answer = Object.assign(el('textarea'), {
    id: 'agent-answer',
    rows: 5,
    placeholder: '{"answers": […]}',
  });
  const note = el('p', 'note');
  note.setAttribute('role', 'status');
  const saved = el('div', 'row');

  function field(label, input) {
    const l = el('label', '', label);
    l.htmlFor = input.id;
    return wrap('div', '', l, input);
  }

  async function copyPrompt() {
    try {
      const response = await fetch('bench/prompt.txt');
      if (!response.ok) throw new Error(response.status);
      const prompt = await response.text();
      await navigator.clipboard.writeText(prompt);
      note.textContent = words.copied(Math.round(prompt.length / 1000));
    } catch {
      note.textContent = words.copyFail;
    }
  }

  function compare() {
    const { error, future } = readAnswer(answer.value, results.future);
    if (error) {
      note.textContent = error;
      return;
    }
    let title = name.value.trim() || words.my;
    if (results.models.some((m) => m.name === title)) title += ` (${words.mine})`;
    const run = { name: title, pack: results.pack, date: new Date().toISOString(), future };
    onChange(run);
    answer.value = '';
    drawSaved();
    note.textContent = words.ready(title, widestGap(run, results.future, results.models).question);
  }

  function drawSaved() {
    saved.replaceChildren();
    if (!current()) return;
    const remove = () => {
      onChange(null);
      drawSaved();
      note.textContent = '';
    };
    saved.append(
      button(words.save, () => download(current())),
      button(words.remove, remove),
    );
  }

  const file = el('a', 'out plain', words.file);
  file.href = 'bench/prompt.txt';
  file.download = 'terezy-prompt.txt';
  const address = link(repo.replace('https://', ''), repo);
  drawSaved();
  const root = section(
    words.own,
    text(words.ownText),
    wrap('ol', '', ...words.steps(results.news, results.future.length).map((x) => el('li', '', x))),
    wrap('div', 'row', button(words.copy, copyPrompt, 'solid'), file),
    field(words.name, name),
    field(words.reply, answer),
    button(words.compare, compare),
    note,
    saved,
    address && wrap('p', '', words.repo, address),
  );
  root.id = 'agent';
  return root;
}
