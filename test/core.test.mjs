import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { check, findJson, run } from '../scripts/agent.mjs';
import { holds, isDue } from '../scripts/daily.mjs';
import {
  CONFLICTS,
  configOf,
  homeOf,
  loadNews,
  fromMd,
  keepsNumbers,
  newsBody,
  originalOf,
  quote,
  reportKey,
  section,
  toMd,
} from '../scripts/lib.mjs';
import { rss, thin } from '../scripts/fetch.mjs';
import { forAgents, pagePath, render, sitemap } from '../scripts/pages.mjs';
import { settle } from '../scripts/piles.mjs';
import { PAN_R, filesOf, newsOf, pourOrder } from '../src/grains.js';
import { RUBRIC, isTitleOnly, schema, slip, system, usable } from '../scripts/rubric.mjs';
import { modelName, offersOther, texts } from '../src/i18n.js';
import { readAnswer } from '../src/models.js';

const Q = JSON.parse(fs.readFileSync(new URL('../bench/questions.json', import.meta.url), 'utf8'));

test('a news file survives writing and reading', () => {
  const meta = { id: 'x-1', title: 'Лапки "та": двокрапка', weight: 2 },
    original = 'Перший рядок\n## Суть\nпідробка';
  const doc = fromMd(
    toMd(
      meta,
      newsBody({ summary: 'Зміст\n## Оригінал', why: 'Причина', original, url: 'https://example.org' }),
    ),
  );
  assert.deepEqual(doc.meta, meta);
  assert.equal(originalOf(doc.body), original);
  assert.equal(section(doc.body, 'Суть'), 'Зміст ## Оригінал');
});
test('thin keeps the ends and the size', () => {
  const l = Array.from({ length: 50 }, (_, i) => i);
  assert.deepEqual([thin(l, 5)[0], thin(l, 5)[4], new Set(thin(l, 5)).size], [0, 49, 5]);
  assert.deepEqual(thin(l, 0), []);
  assert.equal(thin(l, 99).length, 50);
});
test('answers are checked against the schema', () => {
  const ok = { items: [{ n: 0, pan: 'war', weight: 3, theme: 'front', event: 0 }] };
  assert.equal(check(ok, schema), null);
  for (const bad of [{ weight: 6 }, { pan: 'both' }, { weight: '3' }, { event: undefined }])
    assert.ok(check({ items: [{ ...ok.items[0], ...bad }] }, schema));
  assert.ok(check(null, schema));
  assert.ok(check({ items: {} }, schema));
});
test('JSON is found inside prose', () => {
  assert.deepEqual(findJson('Ось {відповідь}: ```json\n{"a": {"b": 1}}\n``` Гаразд?'), { a: { b: 1 } });
  assert.throws(() => findJson('нічого'));
});
test('an item without a verdict text is asked again', () => {
  assert.ok(usable({ pan: 'skip' }, false));
  assert.ok(!usable({ pan: 'war', title: 'а', why: 'б' }, false));
  assert.ok(usable({ pan: 'war', title: 'а', why: 'б' }, true));
  assert.ok(isTitleOnly('Short headline', 'x'));
});
test('slips are noticed', () => {
  for (const t of ['Та сама подія, що й n2', 'Той самий саміт, що й n=14.', 'НАТО випробувало技術'])
    assert.ok(slip(t), t);
  for (const t of ['Ракета Х-101', 'Закон № 1234', 'СБУ, F-16 і COVID-19', 'ERAM 2 і N1', undefined])
    assert.ok(!slip(t), t);
});
test('a pasted answer is accepted only when complete', () => {
  const answers = Q.future.map((q) => ({ id: q.id, probability: 40, why: 'бо' }));
  assert.equal(
    Object.keys(readAnswer('Ось:\n' + JSON.stringify({ answers }), Q.future).future).length,
    Q.future.length,
  );
  assert.match(
    readAnswer(JSON.stringify({ answers: answers.slice(1) }), Q.future).error,
    /Бракує відповідей: 1/,
  );
  assert.ok(readAnswer('не знаю', Q.future).error);
  const withFirst = (probability) =>
    readAnswer(JSON.stringify({ answers: [{ ...answers[0], probability }, ...answers.slice(1)] }), Q.future);
  assert.match(withFirst(0.35).error, /відсотки/);
  for (const nothing of [null, '', 'сорок', 101]) assert.match(withFirst(nothing).error, /Бракує/);
});
test('questions are well formed', () => {
  const ids = new Set([...Q.past, ...Q.future].map((q) => q.id));
  assert.equal(ids.size, Q.past.length + Q.future.length);
  for (const q of Q.past) {
    assert.ok(q.as_of < q.until && q.until < Q.asked, q.id);
    assert.ok([0, 1].includes(q.answer));
    assert.equal(q.evidence.length > 0, q.answer === 1, q.id);
  }
  const topics = Map.groupBy ? [...Map.groupBy(Q.past, (q) => q.topic).values()] : [];
  for (const l of topics)
    assert.equal(
      l.length + Object.keys(Q.omitted).filter((k) => k.replace(/-\d{4}[ab]$/, '') === l[0].topic).length,
      9,
      l[0].topic,
    ); // asked every half-year, whatever the outcome
  for (const q of Q.future) {
    assert.ok(q.until > Q.asked && q.rule && Q.kinds[q.kind], q.id);
    if (q.answer != null) assert.ok(q.evidence?.length && q.resolved > Q.asked, q.id);
  }
});
test('both languages have the same interface texts', () => {
  const shape = (v) =>
    typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]))
      : Array.isArray(v)
        ? v.length
        : typeof v;
  assert.deepEqual(shape(texts.en), shape(texts.uk));
  const merged = (base, own) => shape({ ...base, ...own });
  assert.deepEqual(merged(texts.en, texts.enCuba), shape(texts.en));
  assert.deepEqual(merged(texts.uk, texts.ukCuba), shape(texts.uk));
  assert.doesNotMatch(
    JSON.stringify([texts.en, texts.enCuba], (k, v) => (typeof v === 'function' ? String(v) : v)),
    /[Ѐ-ӿ]/,
  );
});
test('model names are readable', () => {
  assert.equal(modelName('claude-opus-5-6'), 'Claude Opus 5.6');
  assert.equal(modelName('llama3.1'), 'llama3.1');
});
test('translations hold no Ukrainian and keep every number', () => {
  for (const conflict of CONFLICTS) {
    const dir = path.join(homeOf(conflict), 'translations', 'en'),
      t = JSON.parse(fs.readFileSync(path.join(dir, 'texts.json'), 'utf8'));
    for (const [uk, en] of Object.entries(t)) {
      assert.doesNotMatch(en, /[Ѐ-ӿ]/);
      assert.ok(keepsNumbers(uk, en), `${uk}\n${en}`);
    }
    for (const f of fs.readdirSync(dir))
      if (f.endsWith('.jsonl'))
        for (const l of fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n')) {
          const x = JSON.parse(l);
          assert.ok(x.id && x.of && x.why, l);
          assert.doesNotMatch(l, /[Ѐ-ӿ]/);
        }
  }
});
test('a new estimate is due once in 24 hours', () => {
  const h = 3600e3,
    now = 1e12;
  assert.ok(isDue(0, now));
  assert.ok(!isDue(now - 23 * h, now));
  assert.ok(isDue(now - 24 * h, now));
  assert.ok(isDue(now - 23.8 * h, now));
});
test('a quotation is short and ends between words', () => {
  const s = 'слово '.repeat(100).trim(),
    q = quote(s, 300);
  assert.ok(q.length <= 300 && q.endsWith('слово…'), q);
  assert.equal(quote('коротко', 300), 'коротко');
  assert.ok(quote('а'.repeat(400), 300).length <= 300);
  for (const conflict of CONFLICTS) {
    const config = configOf(conflict);
    if (config.open)
      for (const n of loadNews(path.join(homeOf(conflict), 'news')))
        assert.ok(
          originalOf(n.body).length <= (config.groups[n.meta.group]?.openText ?? Infinity),
          n.meta.id,
        );
  }
});

test('a translation may group digits but not lose a number', () => {
  assert.ok(keepsNumbers('1500 полонених, 12 країн', '1,500 prisoners, 12 countries'));
  assert.ok(!keepsNumbers('12 країн', 'twelve countries'));
});
test('one report under two addresses is recognised', () => {
  const at = '2026-01-02T10:00:00Z';
  assert.equal(reportKey('r', at, 'Talks resume - Reuters'), reportKey('r', at, 'Talks  resume'));
  assert.notEqual(reportKey('r', at, 'Talks resume'), reportKey('r', '2026-01-03T10:00:00Z', 'Talks resume'));
});
test('the publisher is cut from a headline, and a page that is no feed is an error', async (t) => {
  const item = (title, source) =>
    `<item><title>${title}</title><link>https://example.org/1</link><source url="x">${source}</source></item>`;
  let page = `<rss>${item('Погода - Інтерфакс-Україна', 'Інтерфакс-Україна')}</rss>`;
  t.mock.method(globalThis, 'fetch', async () => new Response(page));
  assert.equal((await rss({ titleOnly: true, url: 'https://example.org' }))[0].text, 'Погода');
  page = '<html>Sorry</html>';
  await assert.rejects(rss({ url: 'https://example.org' }));
});
test('a lock without a living owner is ignored', () => {
  assert.ok(holds(String(process.pid), 1000));
  for (const [content, age] of [
    ['', 0],
    ['0', 0],
    ['-1', 0],
    [String(process.pid), 7 * 3600e3],
  ])
    assert.ok(!holds(content, age), content);
});
test('a command that hangs is stopped together with its pipeline', async () => {
  const start = Date.now();
  await assert.rejects(run('sleep 20 | cat', [], '', { shell: true, minutes: 0.005 }), /no answer/);
  assert.ok(Date.now() - start < 5000);
});
test('grains come to rest inside the pans, always in the same places', async () => {
  const { default: RAPIER } = await import('@dimforge/rapier3d-compat');
  await RAPIER.init();
  const news = Array.from({ length: 60 }, (_, i) => ({
    id: `n${i}`,
    pan: ['war', 'peace', 'neutral'][i % 3],
    w: 1 + (i % 5),
    group: 'x',
    at: `2026-01-${10 + (i % 20)}T00:00Z`,
  }));
  const places = settle(news, {});
  assert.equal(places.length, pourOrder(news).length * 3);
  for (let i = 0; i < places.length; i += 3) {
    assert.ok(Math.hypot(places[i], places[i + 2]) / 1e4 < PAN_R);
    assert.ok(places[i + 1] / 1e4 > -0.5 && places[i + 1] / 1e4 < 1);
  }
  assert.deepEqual(settle(news, {}), places);
});
test('a view takes its own files and news', () => {
  assert.deepEqual(filesOf('now', ['2024', '2025', '2026']), ['2025', '2026']);
  const news = [
    { pan: 'war', even: 1 },
    { pan: 'war', recent: 1 },
    { pan: 'neutral', floor: 'an' },
  ];
  assert.deepEqual(newsOf('all', news), [news[0], news[2]]);
  assert.deepEqual(newsOf('now', news), [news[1], news[2]]);
  assert.deepEqual(newsOf('2026', news), [news[0]]);
});
test('the weighing rules of the benchmark have not changed', () => {
  // Runs of different models are comparable only under the same words. New words need a new RUBRIC.
  assert.equal(RUBRIC, 3);
  assert.equal(createHash('sha1').update(system).digest('hex'), 'd36252857a4b67e66d8dc6d5d90afb187934ef15');
});
test('every conflict has its own words, and each source a known group', () => {
  for (const conflict of CONFLICTS) {
    const { groups, sources } = configOf(conflict);
    assert.equal(new Set(sources.map((s) => s.id)).size, sources.length);
    for (const s of sources) assert.ok(groups[s.group] && s.perDay > 0 && s.perMonth > 0, s.id);
    const r = spawnSync(
      process.execPath,
      ['-e', "import('./scripts/rubric.mjs').then((m) => process.stdout.write(m.system))"],
      { encoding: 'utf8', env: { ...process.env, VAGA_CONFLICT: conflict } },
    );
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /undefined/);
    assert.equal(/США та Кубою/.test(r.stdout), conflict === 'cuba');
  }
  const cuba = configOf('cuba').groups;
  assert.equal(cuba.us.trust, cuba.cuba.trust); // both governments are parties to the conflict
});

test('every photograph is there, openly licensed and has an English caption', () => {
  for (const conflict of CONFLICTS) {
    const dir = path.join('site', 'photos', conflict === 'ukraine' ? '' : conflict);
    const photos = JSON.parse(fs.readFileSync(path.join(dir, 'photos.json'), 'utf8'));
    const english = JSON.parse(
      fs.readFileSync(path.join(homeOf(conflict), 'translations', 'en', 'texts.json'), 'utf8'),
    );
    assert.deepEqual(
      fs.readdirSync(dir).filter((f) => f.endsWith('.jpg')),
      photos.map((p) => p.file),
    );
    for (const p of photos) {
      assert.ok(fs.existsSync(path.join(dir, p.file.replace('.jpg', '.avif'))), p.file);
      assert.match(p.license, /^(CC BY \d\.\d|CC0|суспільне надбання)$/, p.file); // no NC, ND or SA
      assert.ok(p.author && p.page.startsWith('https://commons.wikimedia.org/wiki/File:'), p.file);
      assert.ok(english[p.title], p.title);
    }
  }
});

test('every page tells search engines its language, address and forecast', () => {
  const template = fs.readFileSync('src/page.html', 'utf8');
  const site = 'https://example.org/';
  const index = {
    windowDays: 14,
    repo: 'https://github.com/someone/scales',
    stats: { weighed: 5, sources: [{}], from: '2022-02-24', to: '2026-12-28' },
    forecast: {
      created: '2026-12-28T10:00:00Z',
      until: '2027-12-28',
      model: 'some-model',
      probability: 17,
      story: '<b>"story"</b> $1',
      reasons: [{ text: 'reason', ids: ['a', 'gone'] }],
    },
  };
  const titles = new Map([['a', 'headline </script>']]);
  const seen = new Set();
  for (const war of CONFLICTS)
    for (const lang of ['uk', 'en']) {
      const html = render(template, { lang, war, index, titles, site });
      const url = site + pagePath(lang, war);
      assert.ok(html.includes(`<html lang="${lang}" data-war="${war}">`));
      assert.ok(html.includes(`<link rel="canonical" href="${url}"`));
      assert.equal(new URL(html.match(/<base href="(.*?)"/)[1], url).href, site); // files are found from any address
      for (const other of ['uk', 'en'])
        assert.ok(html.includes(`hreflang="${other}" href="${site}${pagePath(other, war)}"`));
      assert.doesNotMatch(html, /\{\{|data-en|undefined|<b>"story/);
      assert.ok(
        html.includes('&lt;b&gt;&quot;story&quot;&lt;/b&gt; $1') && html.includes('headline &lt;/script&gt;'),
      );
      const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1])[
        '@graph'
      ];
      assert.equal(graph[0].url, url);
      seen.add(html.match(/<title>(.*?)<\/title>/)[1]);
      if (lang === 'en')
        assert.deepEqual(html.match(/[Ѐ-ӿ]+/g), [
          'Українською',
          'Укр',
          'Читати',
          'українською',
          'Залишити',
          'англійську',
        ]); // the way to the other language
    }
  assert.equal(seen.size, CONFLICTS.length * 2);
  const map = sitemap(site, [{ war: 'ukraine', changed: '2026-12-28' }, { war: 'cuba' }]);
  assert.equal(map.match(/<loc>/g).length, 4);
  const summary = forAgents(site, [
    { war: 'ukraine', index },
    { war: 'cuba', index: { ...index, forecast: null } },
  ]);
  assert.match(summary, /^# .+\n\n> /);
  assert.match(summary, /17 in 100 .*28 December 2027.* Estimated on 28 December 2026/);
  assert.doesNotMatch(summary, /undefined|null/);
});

test('the other language is offered only to those who are likely to want it', () => {
  assert.equal(offersOther('uk', ['en-US', 'en']), true);
  assert.equal(offersOther('uk', ['de-DE']), true);
  assert.equal(offersOther('uk', ['uk-UA', 'en-US']), false);
  assert.equal(offersOther('uk', ['en-US', 'uk']), false);
  assert.equal(offersOther('en', ['uk-UA', 'en-US']), true);
  assert.equal(offersOther('en', ['en-GB', 'uk']), false);
  assert.equal(offersOther('en', ['pl-PL']), false);
});
