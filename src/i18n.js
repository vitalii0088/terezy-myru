// Interface texts in both languages. Static texts of the page live in src/page.html (data-en attributes);
// forecasts, questions and explanations are translated by scripts/english.mjs into site/data/en and site/bench/en.
export const lang = globalThis.LANG === 'en' ? 'en' : 'uk';
/** Which conflict lies on the scales; the page names it, see scripts/pages.mjs. */
export let war = globalThis.WAR === 'cuba' ? 'cuba' : 'ukraine';
const few = (n, one, some, many) => {
  const a = n % 10,
    b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? some : many;
};
const s = (n, one, many) => (n === 1 ? one : many);
export function datesIn(lang) {
  const fmt = (o) => {
    const f = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'uk-UA', { timeZone: 'Europe/Kyiv', ...o });
    return (d) => f.format(new Date(d)).replace(/\s?р\./, ' року');
  };
  return {
    long: fmt({ day: 'numeric', month: 'long', year: 'numeric' }),
    month: fmt({ month: 'long', year: 'numeric' }),
    stamp: fmt({ day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
  };
}
export const dates = datesIn(lang);
// claude-opus-5-6 -> Claude Opus 5.6; other names stay as they are
export const modelName = (id) =>
  /^claude-[a-z]+-\d/.test(id)
    ? id
        .split('-')
        .reduce(
          (a, x) =>
            /^\d+$/.test(x) ? a + (/\d$/.test(a) ? '.' : ' ') + x : `${a} ${x[0].toUpperCase()}${x.slice(1)}`,
          '',
        )
        .trim()
    : id;

const uk = {
  locale: 'uk_UA',
  siteName: 'Терези миру',
  // What search engines show: the title of the page and the end of its description.
  title: 'Терези миру: чи почнеться припинення вогню в Україні, оцінка AI',
  descriptionEnd: 'AI зважує новини офіційних джерел від 2022 року.',
  dataset: 'Новини про війну в Україні, зважені AI',
  dataName: ['Дані й фото', 'Дані'],
  news: (n) => `${n} ${few(n, 'новина', 'новини', 'новин')}`,
  chances: (n) => `${n} ${few(n, 'шанс', 'шанси', 'шансів')} зі 100`,
  score: (n) => `${n} зі 100`,
  allNews: 'усі новини',
  latest: 'найсвіжіші',
  collecting: 'Збираємо новини…',
  yearLoaded: (y) => `Новини за ${y} рік зібрано`,
  developing: 'Проявляємо фотографії…',
  sword: 'Феміда бере меч…',
  begins: 'Феміда починає зважування.',
  noData: 'Піщинок ще немає. Зберіть новини командою «npm run update» і оновіть сторінку.',
  noScene: 'Сцена не запустилася. Перевірте, чи ввімкнене апаратне прискорення (WebGL) у браузері.',
  noPeriod: 'Не вдалося завантажити новини за цей період. Оновіть сторінку.',
  lead: (view, days) =>
    `${view === 'now' ? `Кожна піщинка — новина з офіційних джерел за останні ${days} днів.` : view === 'all' ? 'Кожна піщинка — новина з офіційних джерел від початку повномасштабної війни.' : `Кожна піщинка — новина з офіційних джерел за ${view} рік.`} Торкніться шальки або піщинки, щоб прочитати.`,
  whyPast: 'Чому така оцінка',
  whyNow: 'Чому такий прогноз',
  all: 'Уся війна',
  days: (n) => `${n} днів`,
  noForecast: 'Прогнозу для цього періоду ще немає. Терези показують лише вагу новин.',
  // One sentence in three parts: the middle one is set large.
  verdictPast: (y, c, no) => [
    `Наприкінці ${y} року AI дав би`,
    c,
    `на те, що протягом року почне діяти повне припинення вогню.${no ? ' Цього не сталося.' : ''}`,
  ],
  verdict: (c, d) => ['AI дає', c, `на те, що до ${d} в Україні почне діяти повне припинення вогню.`],
  pan: {
    war: 'Новини, які, на думку AI, віддаляють мир.',
    peace: 'Новини, які, на думку AI, наближають мир.',
    neutral: 'Новини, які, на думку AI, нічого не змінюють. Вони лежать на підлозі й не важать.',
  },
  partOf: (a, b) => `Тут ${a} із ${b}, решта не вмістилася б на підлозі.`,
  more: 'Показати ще',
  toList: 'До списку',
  toForecast: 'До прогнозу',
  place: { war: 'На шальці війни', peace: 'На шальці миру', neutral: 'Нейтральна, лежить на підлозі' },
  weight: (w) => `вага ${w} із 5`,
  noText: "Текст цієї новини не завантажився. Перевірте з'єднання та відкрийте її ще раз.",
  whyHere: 'Чому вона тут',
  party: 'Це заява сторони, яка веде війну проти України, тому вона важить удвічі менше.',
  source: 'Відкрити джерело',
  also: (x) => `Про це ж: ${x}`,
  prev: 'Попередня',
  next: 'Наступна',
  close: 'Закрити',
  forecast: (p) => `${p} зі 100 за припинення вогню`,
  askedPast: (y, d) =>
    `Так AI оцінив би наприкінці ${y} року шанси, що до ${d} почне діяти повне припинення вогню, яке протримається щонайменше 30 днів.`,
  askedNow: (d) =>
    `AI оцінив, чи почне до ${d} діяти повне припинення вогню, яке протримається щонайменше 30 днів.`,
  changed: 'Що змінилося',
  history: 'Як рухалася оцінка',
  historyNote:
    'Нова оцінка додається щодня, і строк щоразу зсувається на рік уперед. Різниця в кілька пунктів може бути випадковою.',
  historyHead: ['День', 'Шанси зі 100'],
  historyAlt: (a, b, x, y) => `Від ${a}: ${x} зі 100. До ${b}: ${y} зі 100.`,
  under: 'Що під поверхнею',
  underNote: 'Політика, інтереси, гра на публіку. Мотиви тут є припущеннями AI, а не фактами.',
  toPeace: 'Що схилило б до миру',
  toWar: 'Що схилило б до війни',
  how: 'Як працюють терези',
  howText: (w, p, shown, total) =>
    `Нахил рахується просто: сума ваги новин на кожній шальці. За цей період війна важить ${w}, мир ${p}. На підлозі лежать нейтральні новини${total > shown ? `: показано ${shown} із ${total}` : ''}. З кожного джерела взято вибірку, а не всі публікації.`,
  noteHindsight:
    'Це ретроспективна оцінка, зроблена зараз. AI просили спиратися лише на новини того року, але він міг знати, що сталося далі.',
  noteNow: (d) =>
    `Це оцінка моделі, а не знання майбутнього. AI може помилятися і в прогнозі, і в розкладанні новин. Прогноз від ${d}.`,
  noModels: 'Порівняння моделей не завантажилося',
  retry: "Перевірте з'єднання та відкрийте цю панель ще раз.",
  read: (n) => `AI прочитав ${uk.news(n)}`,
  sample: (n, a, b) =>
    `Це вибірка з ${n} офіційних джерел від ${a} до ${b}. Для кожного джерела діє стала місячна квота, щоб роки можна було порівнювати.`,
  headlines:
    'Від Reuters, AP, BBC та міжнародних органів AI здебільшого бачив лише заголовки. Правдивість самих повідомлень окремо ніхто не перевіряв.',
  translated: '',
  download: 'Завантажити таблицю новин',
  testModel: 'Перевірити свою модель',
  byYear: 'За роками',
  yearHead: ['Рік', 'Війна', 'Мир', 'Нейтральні', 'Відкинуто'],
  bySource: 'За джерелами',
  sourceHead: ['Джерело', 'Новин'],
  made: 'Моделі та інструменти',
  madeNote:
    'Моделі працювали через Claude Code без пошуку в інтернеті й без інструментів: вони бачили лише надані тексти. Тексти запитів відкриті в коді проєкту.',
  madeHead: ['Робота', 'Модель'],
  tools: 'Сцену зроблено на відкритих інструментах: ',
  task: {
    weigh: (n) => `Зважування, ${uk.news(n)}`,
    forecast: (n) => `Прогнози, ${n}`,
    bench: () => 'Порівняння моделей',
    translate: () => 'Переклад аналізу англійською',
  },
  by: (m) => `Прогноз зробила модель ${m}.`,
  about: {
    title: 'Про це дослідження',
    parts: [
      [
        'Хто це робить',
        'Це пет-проєкт: особисте дослідження ентузіаста. Воно не є рецензованою науковою роботою, новинним виданням чи позицією будь-якої держави, установи або компанії.',
      ],
      [
        'Аналіз робить AI і може помилятися',
        'Мовна модель сама розкладає новини по шальках, оцінює їхню вагу, пояснює причини й робить прогноз. Вона може неправильно зрозуміти новину, пропустити важливе або впевнено написати неправду. Людина цих рішень не перевіряла.',
      ],
      [
        'Тут немає доказів',
        "Терези, відсотки й пояснення є припущеннями моделі. Вони нічого не доводять: ні того, що буде, ні чиїхось намірів чи провини. Не посилайтеся на них як на факт і не приймайте на їхній основі рішень про безпеку, гроші, здоров'я чи право.",
      ],
      [
        'Про людей',
        'Коли AI пише про мотиви політиків чи військових, це здогад на основі новин, а не встановлений факт і не звинувачення.',
      ],
      [
        'Перевіряйте за джерелом',
        'Кожна новина має посилання на першоджерело. Правдивість самих повідомлень ми не перевіряли, а вибірка неповна. Про тривоги й небезпеку дізнавайтеся лише з офіційних каналів.',
      ],
      [
        'Ваші дані',
        'Сайт не збирає даних про вас і не має лічильників. Відповідь вашої моделі й закрита підказка про мову зберігаються лише у вашому браузері. Хостинг може вести власні технічні журнали.',
      ],
    ],
    fix: 'Помітили помилку? Напишіть у проєкті: ',
  },
  photos: 'Фотографії на сфері',
  photosNote: 'Wikimedia Commons. На сайті знімки обрізано й затемнено.',
  m: {
    fractions: 'Тут частки, а потрібні відсотки від 1 до 99. Попросіть модель відповісти ще раз.',
    badJson:
      'Тут немає відповіді у форматі JSON. Скопіюйте відповідь моделі повністю, від першої дужки { до останньої }.',
    missing: (a, b) =>
      `Бракує відповідей: ${a} із ${b}. Попросіть модель відповісти на всі питання й вставте відповідь ще раз.`,
    title: 'Чого чекає кожна модель',
    intro: (d) =>
      `Усі моделі отримують однакові новини станом на ${d} і відповідають на ті самі питання. Коли настане строк, стане видно, яка краще розуміє політику й людей.`,
    run: 'Запустити свого агента',
    legend:
      'Світла позначка показує вибрану модель, сірі показують решту. Ліворуч 0%, праворуч 100%. Торкніться питання, щоб прочитати пояснення.',
    until: (d) => `До ${d}.`,
    answer: (yes) => ` Відповідь: ${yes ? 'так' : 'ні'}.`,
    spread: (a, b) => ` (у трьох спробах від ${a} до ${b})`,
    past: 'Як вони вгадували минуле',
    pastText: (n, base) =>
      `Ті самі питання поставлено на початку кожного півріччя війни, разом ${n}. Модель бачила лише новини до того дня. Чим менше число, тим краще: 0 означає ідеально, ${base} дає той, хто завжди називає середню частку відповідей «так».`,
    solved: (n) => `Питань про майбутнє з уже відомою відповіддю: ${n}.`,
    solvedHead: ['Модель', 'Відповідей', 'Оцінка'],
    pastHead: (n) => ['Модель', 'З новинами', 'Без новин', `${n} найновіших`],
    pastNote:
      "Це не рейтинг. Модель могла пам'ятати, чим усе скінчилося, а питань замало для впевненого висновку. Чесно порівняють моделі лише відповіді про майбутнє.",
    waiting: (l) => `Питання про минуле ще проходять: ${l}. Оцінка з'явиться, коли модель відповість на всі.`,
    of: (a, b) => `${a} із ${b}`,
    agree: 'Чи однаково вони зважують новини',
    agreeText: (n) =>
      `Кожна модель розклала по шальках ті самі ${n} новин. 1 означає повну згоду, 0 означає випадковий збіг.`,
    agreeHead: ['Модель', 'З іншими', 'Сама з собою', 'Війна', 'Мир'],
    own: 'Запустіть свого агента',
    ownText:
      'Дайте своїй моделі ті самі новини й питання. Реєстрації та ключів не треба: відповідь лишається у вашому браузері.',
    steps: (n, q) => [
      `Скопіюйте запит: у ньому ${n} новин і ${q} ${few(q, 'питання', 'питання', 'питань')}.`,
      'Вставте його в чат із будь-якою моделлю. Пошук в інтернеті вимкніть, інакше порівняння буде нечесним.',
      'Вставте сюди відповідь.',
    ],
    copy: 'Скопіювати запит',
    copied: (k) => `Запит скопійовано: ${k} тисяч знаків. Вставте його в чат із моделлю.`,
    copyFail: 'Скопіювати не вдалося. Завантажте запит файлом.',
    file: 'Завантажити файлом',
    name: 'Назва моделі',
    nameHint: 'Наприклад, Llama 4',
    reply: 'Відповідь моделі',
    compare: 'Порівняти з іншими',
    my: 'Моя модель',
    mine: 'моя',
    ready: (n, q) => `Готово, ${n} тепер у списку. Найбільше розходиться з рештою тут: «${q}»`,
    save: 'Зберегти файл запуску',
    remove: 'Прибрати мою модель',
    repo: 'Повний тест із 300 новинами й питаннями про минуле запускається з коду проєкту: ',
  },
};
/** What reads differently when the scales hold the conflict between the United States and Cuba. */
const ukCuba = {
  title: 'Терези миру: чи дійдуть угоди США й Куба, оцінка AI',
  descriptionEnd: 'AI зважує новини офіційних джерел обох сторін.',
  dataset: 'Новини про конфлікт США й Куби, зважені AI',
  lead: (view, days) =>
    `${view === 'now' ? `Кожна піщинка — новина про США й Кубу за останні ${days} днів.` : view === 'all' ? 'Кожна піщинка — новина про конфлікт США й Куби від початку паливної блокади 29 січня 2026 року.' : `Кожна піщинка — новина про конфлікт США й Куби за ${view} рік.`} Торкніться шальки або піщинки, щоб прочитати.`,
  all: 'Увесь конфлікт',
  verdictPast: (y, c, no) => [
    `Наприкінці ${y} року AI дав би`,
    c,
    `на те, що протягом року США й Куба дійдуть угоди.${no ? ' Цього не сталося.' : ''}`,
  ],
  verdict: (c, d) => [
    'AI дає',
    c,
    `на те, що до ${d} США й Куба оголосять угоду, яка зупинить удари й паливну блокаду.`,
  ],
  party: 'Це заява сторони конфлікту. Заяви влади США й влади Куби важать удвічі менше за інші новини.',
  forecast: (p) => `${p} зі 100 за угоду`,
  askedPast: (y, d) =>
    `Так AI оцінив би наприкінці ${y} року шанси, що до ${d} США й Куба оголосять угоду, яка припинить удари й паливну блокаду щонайменше на 30 днів.`,
  askedNow: (d) =>
    `AI оцінив, чи оголосять США й Куба до ${d} угоду, за якою удари й паливна блокада припиняться щонайменше на 30 днів. Перерва в ударах без угоди не рахується.`,
  headlines:
    'Від Reuters, AP, BBC, Al Jazeera, відомств США та міжнародних органів AI здебільшого бачив лише заголовки. Правдивість самих повідомлень окремо ніхто не перевіряв.',
};
const en = {
  locale: 'en_GB',
  siteName: 'Scales of Peace',
  title: 'Scales of Peace: will a ceasefire begin in Ukraine? An AI estimate',
  descriptionEnd: 'AI weighs news from official sources since 2022.',
  dataset: 'News about the war in Ukraine, weighed by AI',
  dataName: ['Data and photos', 'Data'],
  news: (n) => `${n} ${s(n, 'news item', 'news items')}`,
  chances: (n) => `${n} in 100`,
  score: (n) => `${n} in 100`,
  allNews: 'all the news',
  latest: 'the latest',
  collecting: 'Gathering the news…',
  yearLoaded: (y) => `News of ${y} is here`,
  developing: 'Developing the photographs…',
  sword: 'Themis takes her sword…',
  begins: 'Themis begins to weigh.',
  noData: 'There are no grains yet. Collect the news with “npm run update” and reload the page.',
  noScene: 'The scene did not start. Check that hardware acceleration (WebGL) is on in your browser.',
  noPeriod: 'The news of this period did not load. Reload the page.',
  lead: (view, days) =>
    `${view === 'now' ? `Each grain is a news item from an official source over the last ${days} days.` : view === 'all' ? 'Each grain is a news item from an official source since the full-scale invasion of Ukraine began.' : `Each grain is a news item from an official source in ${view}.`} Choose a pan or a grain to read.`,
  whyPast: 'Why this estimate',
  whyNow: 'Why this forecast',
  all: 'Whole war',
  days: (n) => `${n} days`,
  noForecast: 'There is no forecast for this period yet. The scales show only the weight of the news.',
  verdictPast: (y, c, no) => [
    `At the end of ${y}, AI would have put at`,
    c,
    `the chance of a full ceasefire within a year.${no ? ' It did not happen.' : ''}`,
  ],
  verdict: (c, d) => ['AI puts at', c, `the chance that a full ceasefire in Ukraine will begin by ${d}.`],
  pan: {
    war: 'News that, in the AI’s judgement, makes peace more distant.',
    peace: 'News that, in the AI’s judgement, brings peace closer.',
    neutral: 'News that, in the AI’s judgement, changes nothing. It lies on the floor and has no weight.',
  },
  partOf: (a, b) => `Here are ${a} of ${b}; the rest would not fit on the floor.`,
  more: 'Show more',
  toList: 'Back to the list',
  toForecast: 'Back to the forecast',
  place: { war: 'On the war pan', peace: 'On the peace pan', neutral: 'Neutral, lying on the floor' },
  weight: (w) => `weight ${w} of 5`,
  noText: 'The text of this item did not load. Check your connection and open it again.',
  whyHere: 'Why it is here',
  party: 'This is a statement by the side waging war on Ukraine, so it weighs half as much.',
  source: 'Open the source',
  also: (x) => `Also reported by ${x}`,
  prev: 'Previous',
  next: 'Next',
  close: 'Close',
  forecast: (p) => `${p} in 100 for a ceasefire`,
  askedPast: (y, d) =>
    `This is how AI would have judged, at the end of ${y}, the chance that a full ceasefire lasting at least 30 days would begin by ${d}.`,
  askedNow: (d) => `AI judged whether a full ceasefire lasting at least 30 days will begin by ${d}.`,
  changed: 'What has changed',
  history: 'How the estimate moved',
  historyNote:
    'A new estimate is added every day, and its deadline moves on, always a year ahead. A difference of a few points may be chance.',
  historyHead: ['Day', 'Chance in 100'],
  historyAlt: (a, b, x, y) => `From ${a}: ${x} in 100. To ${b}: ${y} in 100.`,
  under: 'Beneath the surface',
  underNote: 'Politics, interests, playing to the audience. Motives here are the AI’s guesses, not facts.',
  toPeace: 'What would tip it towards peace',
  toWar: 'What would tip it towards war',
  how: 'How the scales work',
  howText: (w, p, shown, total) =>
    `The tilt is simple: the total weight of the news on each pan. In this period war weighs ${w} and peace ${p}. Neutral news lies on the floor${total > shown ? `: ${shown} of ${total} shown` : ''}. Every source is sampled, not taken in full.`,
  noteHindsight:
    'This is a retrospective estimate made now. AI was asked to rely only on that year’s news, but it may have known what happened next.',
  noteNow: (d) =>
    `This is a model’s estimate, not knowledge of the future. AI can be wrong both in the forecast and in sorting the news. Forecast made on ${d}.`,
  noModels: 'The model comparison did not load',
  retry: 'Check your connection and open this panel again.',
  read: (n) => `AI has read ${en.news(n)}`,
  sample: (n, a, b) =>
    `This is a sample from ${n} official sources between ${a} and ${b}. Every source has a fixed monthly quota, so that the years can be compared.`,
  headlines:
    'From Reuters, AP, BBC and international bodies AI mostly saw only the headlines. Nobody checked separately whether the reports themselves are true.',
  translated:
    'News is not translated: English reports are shown word for word, the others in Ukrainian. Only the analysis was translated, by AI. The downloadable table is in Ukrainian.',
  download: 'Download the news table',
  testModel: 'Test your own model',
  byYear: 'By year',
  yearHead: ['Year', 'War', 'Peace', 'Neutral', 'Set aside'],
  bySource: 'By source',
  sourceHead: ['Source', 'Items'],
  made: 'Models and tools',
  madeNote:
    'The models ran through Claude Code without web search or tools: they saw only the texts they were given. The prompts are open in the project’s code.',
  madeHead: ['Work', 'Model'],
  tools: 'The scene is built with open tools: ',
  task: {
    weigh: (n) => `Weighing, ${en.news(n)}`,
    forecast: (n) => `Forecasts, ${n}`,
    bench: () => 'Model comparison',
    translate: () => 'Translation of the analysis',
  },
  by: (m) => `The forecast was made by ${m}.`,
  about: {
    title: 'About this study',
    parts: [
      [
        'Who makes it',
        'This is a pet project: a personal study by an enthusiast. It is not peer-reviewed research, not a news outlet, and not the position of any state, institution or company.',
      ],
      [
        'The analysis is made by AI and may be wrong',
        'A language model sorts the news onto the pans, judges its weight, explains why and makes the forecast. It can misread a report, miss something important, or state something false with confidence. No person has checked these decisions.',
      ],
      [
        'Nothing here is proof',
        'The scales, percentages and explanations are a model’s guesses. They prove nothing: not what will happen, nor anyone’s intentions or guilt. Do not cite them as fact, and do not base decisions about safety, money, health or law on them.',
      ],
      [
        'About people',
        'When AI writes about the motives of politicians or the military, it is guessing from the news. It is neither an established fact nor an accusation.',
      ],
      [
        'Check the source',
        'Every news item links to where it was published. We have not verified the reports themselves, and the sample is incomplete. For air raid alerts and danger, rely only on official channels.',
      ],
      [
        'Your data',
        'The site collects nothing about you and has no trackers. Your model’s answer and a closed language hint are kept only in your browser. The hosting provider may keep its own technical logs.',
      ],
    ],
    fix: 'Found a mistake? Write to the project: ',
  },
  photos: 'Photographs on the sphere',
  photosNote: 'Wikimedia Commons. The pictures are cropped and darkened here.',
  m: {
    fractions: 'These are fractions, but percentages from 1 to 99 are needed. Ask the model again.',
    badJson: 'There is no JSON answer here. Copy the model’s whole reply, from the first { to the last }.',
    missing: (a, b) =>
      `${a} of ${b} answers are missing. Ask the model to answer every question and paste the reply again.`,
    title: 'What each model expects',
    intro: (d) =>
      `Every model gets the same news as of ${d} and the same questions. When the dates come, we will see which one understands politics and people better.`,
    run: 'Run your own agent',
    legend:
      'The bright mark is the chosen model, the grey ones are the rest. 0% is on the left, 100% on the right. Tap a question to read the reasons.',
    until: (d) => `By ${d}.`,
    answer: (yes) => ` Answer: ${yes ? 'yes' : 'no'}.`,
    spread: (a, b) => ` (from ${a} to ${b} in three attempts)`,
    past: 'How they guessed the past',
    pastText: (n, base) =>
      `The same questions were asked at the start of every half-year of the war, ${n} in all. The model saw only the news before that day. Lower is better: 0 is perfect, ${base} is what you get by always naming the average share of “yes”.`,
    solved: (n) => `Questions about the future that are already settled: ${n}.`,
    solvedHead: ['Model', 'Answers', 'Score'],
    pastHead: (n) => ['Model', 'With news', 'Without news', `${n} newest`],
    pastNote:
      'This is not a ranking. A model may remember how things ended, and there are too few questions to be sure. Only the answers about the future will compare the models fairly.',
    waiting: (l) =>
      `Still answering questions about the past: ${l}. The score appears once all are answered.`,
    of: (a, b) => `${a} of ${b}`,
    agree: 'Do they weigh the news alike',
    agreeText: (n) => `Each model sorted the same ${n} news items. 1 is full agreement, 0 is chance.`,
    agreeHead: ['Model', 'With others', 'With itself', 'War', 'Peace'],
    own: 'Run your own agent',
    ownText:
      'Give your model the same news and questions. No account or keys needed: the answer stays in your browser.',
    steps: (n, q) => [
      `Copy the prompt: it holds ${n} news items and ${q} questions. It is in Ukrainian, so that every model reads the same text.`,
      'Paste it into a chat with any model. Turn web search off, or the comparison will not be fair.',
      'Paste the reply here.',
    ],
    copy: 'Copy the prompt',
    copied: (k) => `Prompt copied: ${k} thousand characters. Paste it into a chat with your model.`,
    copyFail: 'Copying did not work. Download the prompt as a file.',
    file: 'Download as a file',
    name: 'Model name',
    nameHint: 'For example, Llama 4',
    reply: 'The model’s reply',
    compare: 'Compare with the others',
    my: 'My model',
    mine: 'mine',
    ready: (n, q) => `Done, ${n} is now in the list. It differs most from the others here: “${q}”`,
    save: 'Save the run file',
    remove: 'Remove my model',
    repo: 'The full test, with 300 news items and questions about the past, runs from the project’s code: ',
  },
};
const enCuba = {
  title: 'Scales of Peace: will the US and Cuba reach a deal? An AI estimate',
  descriptionEnd: 'AI weighs news from official sources on both sides.',
  dataset: 'News about the US–Cuba conflict, weighed by AI',
  lead: (view, days) =>
    `${view === 'now' ? `Each grain is a news item about the US and Cuba over the last ${days} days.` : view === 'all' ? 'Each grain is a news item about the US–Cuba conflict since the fuel blockade began on 29 January 2026.' : `Each grain is a news item about the US–Cuba conflict in ${view}.`} Choose a pan or a grain to read.`,
  all: 'Whole conflict',
  verdictPast: (y, c, no) => [
    `At the end of ${y}, AI would have put at`,
    c,
    `the chance of a deal between the US and Cuba within a year.${no ? ' It did not happen.' : ''}`,
  ],
  verdict: (c, d) => [
    'AI puts at',
    c,
    `the chance that by ${d} the US and Cuba will announce a deal that stops the strikes and the fuel blockade.`,
  ],
  party:
    'This is a statement by a party to the conflict. Statements by the US and Cuban authorities weigh half as much as other news.',
  forecast: (p) => `${p} in 100 for a deal`,
  askedPast: (y, d) =>
    `This is how AI would have judged, at the end of ${y}, the chance that by ${d} the US and Cuba would announce a deal stopping the strikes and the fuel blockade for at least 30 days.`,
  askedNow: (d) =>
    `AI judged whether by ${d} the US and Cuba will announce a deal that stops the strikes and the fuel blockade for at least 30 days. A pause in the strikes without a deal does not count.`,
  headlines:
    'From Reuters, AP, BBC, Al Jazeera, US departments and international bodies AI mostly saw only the headlines. Nobody checked separately whether the reports themselves are true.',
  translated:
    'News is not translated: reports in English and Spanish are shown word for word. Only the analysis was translated, by AI. The downloadable table is in Ukrainian.',
};
export const texts = { uk, en, ukCuba, enCuba };
/**
 * Whether to offer the other language: never by force, since that would hide a page from search engines
 * and from people who were sent a link to it.
 * @param {string} page the language of the page
 * @param {readonly string[]} reader the languages of the browser, the preferred first
 */
export function offersOther(page, reader) {
  const known = reader.map((l) => l.toLowerCase().split('-')[0]).filter((l) => l === 'uk' || l === 'en');
  if (page === 'uk' && known.includes('uk')) return false; // many Ukrainians keep the browser in English
  return (known[0] ?? 'en') !== page;
}

/** The texts of the page in a language, about a conflict. */
export const wordsIn = (lang, war) => ({
  ...(lang === 'en' ? en : uk),
  ...(war === 'cuba' ? (lang === 'en' ? enCuba : ukCuba) : {}),
});
export let t = wordsIn(lang, war);

/** Puts another conflict on the scales; "war" and "t" change for every module that uses them. */
export function setWar(next) {
  war = next;
  t = wordsIn(lang, war);
}
