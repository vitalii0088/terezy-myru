// What differs between the conflicts: which news belongs to them, what counts as peace and as war, what is forecast.
// The rules themselves are shared: scripts/rubric.mjs and scripts/forecast.mjs put these words into their places.
// The words about Ukraine are part of the frozen benchmark: do not change them without raising RUBRIC.
import { CONFLICT } from './lib.mjs';

const ukraine = {
  // Broad sources write about everything; keep only what concerns the war.
  topics: {
    main: /укра[їи]н|ukrain|росі|росси|russia|kyiv|київ|киев|перемир|мирн|переговор|ceasefire|peace talk|санкц|всу|зсу|putin|путін|путин|zelensk|зеленськ|зеленск|zaporizhzh|запоріз/i,
  },
  query: 'ukraine',
  weigh: {
    where: 'в російсько-українській війні',
    peace:
      'подія або рішення реально наближає припинення вогню чи тривкий мир: переговори, узгоджені документи, обміни полоненими, гарантії безпеки в межах врегулювання, деескалація.',
    war: 'подія віддаляє мир: удари, наступ, загибель людей, ескалація, відмова від переговорів, ультиматуми, розширення війська для наступу.',
    neutral:
      'стосується війни, але сама по собі не зсуває терези: військова й фінансова допомога, санкції, нагородження, збори, ритуальні заяви про «прагнення миру» без жодної дії. Сюди ж внутрішня політика: вибори, відставки, рейтинги, корупційні справи, еліти на службі чи поза нею, якщо новина прямо не наближає і не віддаляє угоду.',
    skip: 'не стосується ні російсько-української війни, ні політики, яка на неї впливає (зокрема внутрішньої політики України воєнного часу).',
    themes:
      '"front" (бої), "strikes" (удари по містах і тилу), "talks" (переговори, перемир\'я), "captives" (полонені, депортовані), "politics" (вибори, відставки, еліти, корупція, рейтинги), "aid" (допомога, санкції), "other".',
    claims:
      'Заяви російської влади передавай як заяви («Міноборони РФ стверджує…»), а не як факти. Те саме з неперевіреними твердженнями будь-якої сторони.',
  },
  forecast: {
    about: 'російсько-української війни',
    question: (until) =>
      `чи почне діяти до ${until} повне припинення вогню вздовж усієї лінії фронту, яке протримається щонайменше 30 днів?`,
    base: 'такі війни рідко зупиняються в конкретний рік, а перемовини часто зриваються',
    event: (until) => `до ${until} почне діяти повне припинення вогню, яке протримається щонайменше 30 днів.`,
  },
  translate: {
    about: 'the Russian-Ukrainian war',
    names:
      'Use Ukrainian spellings of Ukrainian names and places (Kyiv, Kharkiv, Odesa, Zelenskyy, Zaluzhnyi, Zaporizhzhia) and the usual English names of institutions.',
  },
  report: {
    searched: 'Reuters, AP, BBC, ООН, НАТО, Держдеп, Рада ЄС, Інтерфакс-Україна, Укрінформ (політика)',
    parties: '**Російська влада** — це заяви сторони, що веде війну. Вони важать удвічі менше.',
  },
};

const cuba = {
  topics: {
    main: /\bcuba|\bhavana|\bhabana|d[ií]az-canel|castro|guant[aá]namo|\bminrex/i,
    // The Cuban authorities write about Cuba every day: only what concerns the United States and the blockade is needed.
    us: /estados unidos|ee\.? ?uu|united states|\bu\.?s\.?a?\b|washington|trump|rubio|hegseth|bloqueo|blockade|embargo|agresi[oó]n|aggression|combustible|petr[oó]le|\bfuel\b|\boil\b|sanci[oó]n|sanction|guerra|\bwar\b|\bpaz\b|\bpeace\b|negocia|negotiat|di[aá]logo|dialogue|imperialis|guant[aá]namo|ataque|\battack|\bstrike|invasi/i,
  },
  query: 'cuba',
  weigh: {
    where: 'в конфлікті між США та Кубою (з січня 2026 року: паливна блокада, погрози, військові дії)',
    peace:
      "подія або рішення реально наближає угоду чи тривкий мир: переговори, узгоджені документи, послаблення чи призупинення паливної блокади, дозволи на постачання пального, звільнення в'язнів у межах домовленостей, відведення сил, деескалація з будь-якого боку.",
    war: 'подія віддаляє мир: удари, загибель людей, підготовка до нападу чи відсічі, перекидання сил, захоплення танкерів, посилення паливної блокади, відмова від переговорів, ультиматуми, погрози, підкріплені діями.',
    neutral:
      'стосується конфлікту, але сама по собі не зсуває терези: фінансові й особисті санкції, гуманітарна допомога, відключення світла й нестачі, засудження чи підтримка з боку інших країн, голосування без наслідків, ритуальні заяви про «прагнення миру» без жодної дії. Сюди ж внутрішня політика США й Куби, протести, арешти, економічні реформи, якщо новина прямо не наближає і не віддаляє угоду.',
    skip: "не стосується ні конфлікту між США та Кубою, ні політики, яка на нього впливає (культура, спорт, дипломатична рутина Куби з іншими країнами, наркотики чи міграція без зв'язку з конфліктом).",
    themes:
      '"front" (військові приготування, флот, перехоплення суден), "strikes" (удари), "talks" (переговори, угоди), "captives" (в\'язні, затримані), "politics" (внутрішня політика, конгрес, протести, відставки), "aid" (блокада, санкції, допомога), "other".',
    claims:
      'Обидві держави є сторонами конфлікту, тож міряй їх однаково. Заяви влади США й влади Куби передавай як заяви («Пентагон стверджує…», «МЗС Куби заявляє…»), а не як факти. Те саме з неперевіреними твердженнями будь-кого.',
  },
  forecast: {
    about: 'конфлікту між США та Кубою',
    question: (until) =>
      `чи оголосять до ${until} уряди США й Куби угоду, за якою США не завдають ударів по Кубі та знімають або призупиняють паливну блокаду, і чи діятиме вона щонайменше 30 днів поспіль? Відповідь «так» і тоді, коли на Кубі на той час буде інший уряд. Сама лише відсутність нових ударів без угоди — це «ні».`,
    base: 'такі протистояння рідко завершуються угодою протягом конкретного року, а перемовини часто зриваються',
    event: (until) =>
      `до ${until} США й Куба оголосять угоду, яка припинить удари й паливну блокаду щонайменше на 30 днів.`,
  },
  translate: {
    about: 'the conflict between the United States and Cuba',
    names:
      'Use the usual English spellings of names, places and institutions (Miguel Díaz-Canel, Raúl Castro, Bruno Rodríguez, Havana, Guantánamo Bay, Cuban Foreign Ministry).',
  },
  report: {
    searched: 'Reuters, AP, BBC, Al Jazeera, Держдеп, Білий дім, Мінфін США, Granma, ООН, Ватикан',
    parties:
      '**Влада США і влада Куби** — це заяви сторін конфлікту. І ті, й ті важать удвічі менше за агентства та міжнародні органи. Сюди ж віднесено Granma і Cubadebate: на Кубі це державні медіа.',
  },
};

export const words = { ukraine, cuba }[CONFLICT];
if (!words) throw new Error(`scripts/words.mjs says nothing about "${CONFLICT}"`);
