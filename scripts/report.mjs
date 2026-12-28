// Writes reports/: what was checked, from where, and the complete list of news with verdicts.
import fs from 'node:fs';
import path from 'node:path';
import { CONFLICT, REPORTS as OUT, ROOT, config, dayOf, isMain, loadNews, section } from './lib.mjs';
import { words } from './words.mjs';
import { stats, THEMES, PANS } from './stats.mjs';
import { made } from './made.mjs';
import { texts } from '../src/i18n.js';

fs.mkdirSync(OUT, { recursive: true });
const news = loadNews().sort((a, b) => a.meta.published.localeCompare(b.meta.published));
const s = stats(news),
  pc = (n) => `${Math.round((100 * n) / Math.max(1, s.total))}%`;
// The open copy is made from these reports, so they must be true there as well.
const shortened = Object.values(config.groups)
  .filter((g) => g.openText)
  .map((g) => `У відкритій версії тексти групи «${g.name}» скорочено до ${g.openText} знаків.`)
  .join(' ');
const COMMAND = `${isMain ? '' : `VAGA_CONFLICT=${CONFLICT} `}npm run report`;
const cell = (t) =>
  String(t ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\|/g, '\\|')
    .replace(/[[\]]/g, '')
    .trim();
const table = (head, rows) =>
  [
    `| ${head.join(' | ')} |`,
    `|${head.map(() => '---').join('|')}|`,
    ...rows.map((r) => `| ${r.join(' | ')} |`),
  ].join('\n');

for (const y of s.years) {
  const list = news.filter((n) => dayOf(n.meta.published).startsWith(y.year));
  fs.writeFileSync(
    path.join(OUT, `news-${y.year}.md`),
    `# Перевірені новини, ${y.year} рік

Усього ${list.length}. Файл створено автоматично командою \`${COMMAND}\`.

${table(
  ['Дата', 'Джерело', 'Шалька', 'Вага', 'Тема', 'Новина', 'Суть'],
  list.map(({ meta: m, body }) => [
    dayOf(m.published),
    cell(m.source_name),
    PANS[m.pan] ?? 'не зважено',
    m.pan === 'skip' ? '' : m.weight,
    THEMES[m.theme] ?? '',
    `[${cell(m.title)}](${m.url})`,
    cell(section(body, 'Суть')),
  ]),
)}
`,
  );
}

fs.writeFileSync(
  path.join(OUT, 'data.md'),
  `# Які дані перевірено

Станом на ${dayOf(new Date())}. Файл створено автоматично командою \`${COMMAND}\`.

## Коротко

- Прочитано й зважено AI: **${s.weighed}** новин із ${s.total} зібраних, з ${s.from} до ${s.to}.
- Джерел: **${s.sources.length}**. ${Object.entries(s.groups)
    .map(([g, n]) => `${config.groups[g].name}: ${n}`)
    .join('. ')}.
- На шальці війни ${s.pans.war} (${pc(s.pans.war)}), на шальці миру ${s.pans.peace} (${pc(s.pans.peace)}), нейтральних ${s.pans.neutral} (${pc(s.pans.neutral)}), відкинуто як сторонні ${s.pans.skip} (${pc(s.pans.skip)}).

## Що це за дані

Це **вибірка, а не всі новини ${isMain ? 'війни' : 'конфлікту'}**. Для кожного джерела діє стала місячна квота, щоб роки можна було порівнювати. Останні ${config.windowDays} днів зібрано щільніше.

- **Telegram-канали** відомств: дописи з двох відрізків кожного місяця, текст до 1500 знаків. ${shortened}
- **${words.report.searched}**: найрелевантніші за місяць у пошуку Google News. Архівні записи мають лише заголовок, тож AI оцінював заголовок, а не статтю.
- ${words.report.parties}

Перевірка тут означає, що AI прочитав кожен запис, визначив шальку, вагу й тему та пояснив чому. **Правдивість самих повідомлень ніхто окремо не перевіряв**, і вибірково людина рішення AI ще не звіряла.

## За роками

${table(
  ['Рік', 'Усього', 'Війна', 'Мир', 'Нейтральні', 'Відкинуто'],
  s.years.map((y) => [y.year, y.total, y.war, y.peace, y.neutral, y.skip]),
)}

## За джерелами

${table(
  ['Джерело', 'Група', 'Записів', 'Перший', 'Останній', 'Місяців без даних', 'Що читав AI'],
  s.sources.map((x) => [
    x.name,
    config.groups[x.group].name,
    x.total,
    x.from,
    x.to,
    x.gaps,
    x.titles ? 'переважно заголовки' : 'текст',
  ]),
)}

## За темами

${table(
  ['Тема', 'Записів', 'Війна', 'Мир', 'Нейтральні'],
  s.themes.map((t) => [t.name, t.total, t.war, t.peace, t.neutral]),
)}

## Повний список

${s.years.map((y) => `- [${y.year}](news-${y.year}.md): ${y.total}`).join('\n')}

Кожна новина також лежить окремим файлом у \`news/<день>/\`, разом із текстом джерела й поясненням AI. ${shortened}
`,
);
console.log(`reports/data.md: ${s.total} новин, ${s.sources.length} джерел`);

if (!isMain) process.exit(); // models, tools and the policy are described once, for the whole project

const m = made(news),
  n = (x) => (x == null ? '–' : x.toLocaleString('uk-UA').replace(/\s/g, ' ')),
  names = (o) =>
    Object.entries(o)
      .map(([k, v]) => `${k}: ${n(v)}`)
      .join(', ');
const TASK = {
  weigh: ['Зважування новин', 'новин', 'scripts/rubric.mjs', 'низький'],
  forecast: ['Прогноз і оцінки за минулі роки', 'прогнозів', 'scripts/forecast.mjs', 'типовий'],
  bench: ['Порівняння моделей', 'запитів', 'bench/tasks.mjs', 'типовий'],
  translate: ['Переклад аналізу англійською', 'запитів', 'scripts/english.mjs', 'низький'],
};
fs.writeFileSync(
  path.join(OUT, 'tools.md'),
  `# Моделі та інструменти

Станом на ${dayOf(new Date())}. Файл створено автоматично командою \`npm run report\`: моделі пораховано за записами в самих новинах, прогнозах і запусках, а не зі слів авторів.

## Моделі

${table(
  [
    'Робота',
    'Модель і скільки зробила',
    'Рівень міркування',
    'Запитів',
    'Токенів на вході',
    'Токенів на виході',
    'Текст запиту',
  ],
  m.models.map((x) => {
    const [name, unit, file, effort] = TASK[x.task];
    return [
      name,
      `${names(x.models)} (${unit})`,
      effort,
      n(x.calls),
      n(x.tokens_in),
      n(x.tokens_out),
      `[${file}](../${file})`,
    ];
  }),
)}

- Усі моделі запускалися через Claude Code (\`claude -p\`) без інструментів, пошуку в інтернеті й локальних налаштувань. Модель бачила лише надані тексти й відповідала за заданою схемою JSON. Код запуску: [scripts/agent.mjs](../scripts/agent.mjs).
- Рівень міркування вказано за типовими налаштуваннями скриптів.
- Запити й токени рахуються з 23 грудня 2026 року, коли з'явився лічильник. Два найперші прогнози того дня зроблено раніше, і точної версії моделі в них не записано, тому їх тут немає.
- Перший запуск перекладу 23 грудня 2026 року зупинено на півдорозі, тож його запити й токени в таблицю не потрапили.
- Точна версія моделі записана в кожній новині (\`model\`), кожному прогнозі й кожному файлі \`bench/runs/\`.

## Збір новин

- Відкриті сторінки попереднього перегляду Telegram-каналів (\`t.me/s/…\`), стрічки RSS і видача Google News. Перелік: [sources.json](../sources.json), код: [scripts/fetch.mjs](../scripts/fetch.mjs).

## Сайт

${table(
  ['Інструмент', 'Версія', 'Ліцензія'],
  m.tools.map((x) => [`[${x.name}](${x.link})`, x.version, x.license]),
)}

Збірка й сервер працюють на Node.js 20 або новішому. Шрифти Forum і Commissioner: SIL Open Font License, тексти в \`site/fonts/\`.
`,
);
console.log('reports/tools.md: моделі та інструменти');

// The policy is written once, in src/i18n.js, and shown on the site and in the repository.
const policy = (x) => `# ${x.title}\n\n${x.parts.map(([h, p]) => `## ${h}\n\n${p}`).join('\n\n')}\n`;
fs.writeFileSync(
  path.join(ROOT, 'DISCLAIMER.md'),
  `${policy(texts.uk.about)}\n---\n\n${policy(texts.en.about)}`,
);
