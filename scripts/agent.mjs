// One way to ask any model. By default it is Claude Code without tools (it runs on your own subscription);
// VAGA_AGENT may name any other command that reads a prompt from stdin and prints JSON, for example
//   VAGA_AGENT="ollama run llama3.1" npm run bench -- --name llama3.1
//   VAGA_AGENT="ollama run llama3.1" VAGA_AGENT_NAME=llama3.1 npm run analyze
// The name goes into the records. The command itself does not: it may hold a key.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { REPORTS } from './lib.mjs';

const CUSTOM = process.env.VAGA_AGENT;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export class LimitError extends Error {}

// Every command leads its own process group, so a pipeline ends as a whole, and Ctrl+C ends all of them.
const running = new Set();
function stop(p) {
  try {
    process.kill(-p.pid, 'SIGTERM');
  } catch {
    // already gone
  }
}
for (const [signal, code] of [
  ['SIGINT', 130],
  ['SIGTERM', 143],
])
  process.once(signal, () => {
    for (const p of running) stop(p);
    process.exit(code);
  });

export function run(cmd, args, input, { shell = false, minutes = 8 } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd: os.tmpdir(), stdio: ['pipe', 'pipe', 'pipe'], shell, detached: true });
    running.add(p);
    p.on('close', () => running.delete(p));
    let out = '',
      err = '';
    const timer = setTimeout(() => {
      reject(new Error(`no answer in ${minutes} minutes`));
      stop(p);
    }, minutes * 60e3);
    p.stdout.setEncoding('utf8');
    p.stderr.setEncoding('utf8'); // a letter may be split between chunks
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      resolve({ out, err, code });
    });
    p.stdin.on('error', () => {});
    p.stdin.end(input);
  });
}

// The small part of JSON Schema used here. Other agents do not enforce a schema, so it is checked for everyone.
export function check(v, s, at = 'answer') {
  if (s.enum)
    return s.enum.includes(v) ? null : `${at}: ${JSON.stringify(v)} is not one of ${s.enum.join(', ')}`;
  if (s.type === 'object') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return `${at} is not an object`;
    for (const k of s.required ?? []) if (v[k] === undefined) return `${at}.${k} is missing`;
    for (const [k, x] of Object.entries(v))
      if (s.properties?.[k]) {
        const e = check(x, s.properties[k], `${at}.${k}`);
        if (e) return e;
      }
    return null;
  }
  if (s.type === 'array') {
    if (!Array.isArray(v)) return `${at} is not a list`;
    if (v.length < (s.minItems ?? 0) || v.length > (s.maxItems ?? Infinity))
      return `${at} has ${v.length} items`;
    for (const [i, x] of v.entries()) {
      const e = check(x, s.items, `${at}[${i}]`);
      if (e) return e;
    }
    return null;
  }
  if (s.type === 'integer' || s.type === 'number')
    return typeof v === 'number' &&
      (s.type === 'number' || Number.isInteger(v)) &&
      v >= (s.minimum ?? -Infinity) &&
      v <= (s.maximum ?? Infinity)
      ? null
      : `${at}: ${JSON.stringify(v)} is not a number in range`;
  return typeof v === s.type ? null : `${at} is not a ${s.type}`;
}
export function findJson(text) {
  // the answer may be wrapped in prose or a code block
  for (let a = text.indexOf('{'); a >= 0; a = text.indexOf('{', a + 1))
    for (let b = text.lastIndexOf('}'); b > a; b = text.lastIndexOf('}', b - 1)) {
      try {
        return JSON.parse(text.slice(a, b + 1));
      } catch {
        if (text.length > 2e5) break;
      }
    }
  throw new Error('no JSON in the answer');
}

// News text is untrusted. Claude Code therefore gets no tools, no MCP servers and no local settings: all it can do is answer.
// "name" is what a custom agent is called in the records.
export async function ask({ system, prompt, schema, model, effort, name = process.env.VAGA_AGENT_NAME }) {
  if (CUSTOM && !name) {
    console.error('Назвіть модель, яку запускає VAGA_AGENT: VAGA_AGENT_NAME=llama3.1');
    process.exit(1);
  }
  const t0 = Date.now();
  let data, info;
  if (CUSTOM) {
    const r = await run(
      CUSTOM,
      [],
      `${system}\n\nAnswer with one JSON object and nothing else. It must match this JSON Schema:\n${JSON.stringify(schema)}\n\n${prompt}\n`,
      { shell: true, minutes: 20 },
    );
    if (r.code) throw new Error(`agent exit ${r.code}: ${r.err.slice(0, 300)}`);
    data = findJson(r.out);
    info = { model: name, tokens_in: null, tokens_out: null };
  } else {
    const r = await run(
      'claude',
      [
        '-p',
        '--model',
        model,
        '--output-format',
        'json',
        '--json-schema',
        JSON.stringify(schema),
        '--system-prompt',
        system,
        '--tools',
        '',
        '--strict-mcp-config',
        '--safe-mode',
        '--no-session-persistence',
        ...(effort ? ['--effort', effort] : []),
      ],
      prompt,
    );
    let res;
    try {
      res = JSON.parse(r.out);
    } catch {
      throw new Error(`claude exit ${r.code}: ${(r.err || r.out).slice(0, 300)}`);
    }
    if (res.is_error || !res.structured_output) {
      const m = String(res.result ?? 'no structured output');
      throw /limit|credits/i.test(m) ? new LimitError(m) : new Error(m.slice(0, 300));
    }
    data = res.structured_output;
    const used = Object.entries(res.modelUsage ?? {}),
      u = res.usage ?? {}; // the exact version, not the alias
    info = {
      model: used.sort((a, b) => b[1].outputTokens - a[1].outputTokens)[0]?.[0] ?? model,
      tokens_in:
        (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
      tokens_out: u.output_tokens ?? 0,
    };
  }
  const wrong = check(data, schema);
  if (wrong) throw new Error(wrong);
  return { data, ...info, ms: Date.now() - t0 };
}

// Runs jobs side by side. A usage limit stops the queue cleanly: finished work is already on disk.
export async function pool(jobs, width, work) {
  const queue = [...jobs];
  let stopped = null;
  const failed = [];
  await Promise.all(
    Array.from({ length: Math.min(width, queue.length) }, async (_, k) => {
      await sleep(k * 120);
      for (let j; !stopped && (j = queue.shift());) {
        for (let i = 0; ; i++) {
          try {
            await work(j);
            break;
          } catch (e) {
            if (e instanceof LimitError) {
              stopped = e.message;
              queue.unshift(j);
              break;
            }
            if (i >= 2) {
              failed.push(e.message);
              break;
            }
            await sleep(1500 * (i + 1));
          }
        }
      }
    }),
  );
  if (stopped)
    console.error(`⏸ Ліміт моделі: ${stopped}. Запустіть команду ще раз пізніше, готове не втрачено.`);
  for (const m of [...new Set(failed)].slice(0, 5)) console.error('✗ ' + m);
  return { left: queue.length, failed: failed.length, stopped };
}

export function meter(task) {
  // adds one line per run to reports/usage.jsonl
  const s = { task, started: new Date().toISOString(), models: {}, calls: 0, tokens_in: 0, tokens_out: 0 },
    t0 = Date.now();
  return {
    add(r) {
      s.calls++;
      s.models[r.model] = (s.models[r.model] ?? 0) + 1;
      s.tokens_in += r.tokens_in ?? 0;
      s.tokens_out += r.tokens_out ?? 0;
    },
    end(extra = {}) {
      if (!s.calls) return s;
      Object.assign(s, extra, { seconds: Math.round((Date.now() - t0) / 1000) });
      fs.mkdirSync(REPORTS, { recursive: true });
      fs.appendFileSync(path.join(REPORTS, 'usage.jsonl'), JSON.stringify(s) + '\n');
      return s;
    },
  };
}
