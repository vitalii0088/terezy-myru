// The pages themselves, from src/page.html: one address for each language and conflict, with the forecast written in the
// page, so that search engines, previews of links and browsers without JavaScript have something to read.
// Also sitemap.xml, robots.txt and llms.txt, a summary of the site for AI agents (https://llmstxt.org). The address of the site is "site" in sources.json or SITE_URL.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFLICTS, ROOT, configOf } from './lib.mjs';
import { datesIn, wordsIn } from '../src/i18n.js';

const LANGS = ['uk', 'en'];
const SITE = path.join(ROOT, 'site');
const escape = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const paragraph = (s) => (s ? `<p>${escape(s)}</p>` : '');
const conflictPath = (war) => (war === 'ukraine' ? '' : `${war}/`);
export const pagePath = (lang, war) => `${lang === 'en' ? 'en/' : ''}${conflictPath(war)}`;

/** The texts of the template that have an English twin: data-en for the content, data-en-<name> for an attribute. */
function translate(html, lang) {
  if (lang === 'en')
    html = html
      .replace(
        /(<(\w+)[^>]*?)\sdata-en="([^"]*)"([^>]*>)[^<]*(<\/\2)/g,
        (_, a, _tag, en, b, end) => a + b + en + end,
      )
      .replace(/<\w+[^>]*\sdata-en-[^>]*>/g, (tag) => {
        for (const [, name, en] of tag.matchAll(/\sdata-en-([\w-]+)="([^"]*)"/g))
          tag = tag.replace(new RegExp(`(\\s${name}=)"[^"]*"`), (_, a) => `${a}"${en}"`);
        return tag;
      });
  return html.replace(/\sdata-en(-[\w-]+)?="[^"]*"/g, '');
}

/** The forecast as it is in the panel "Why this forecast", which stays closed until it is asked for. */
function forecastText(f, t, day, titles) {
  if (!f) return '';
  const points = (list = []) =>
    list
      .map(({ text, ids }) => {
        const news = ids.map((id) => titles.get(id)).filter(Boolean);
        const foreign = (s) => (t.locale === 'en_GB' && /[\u0400-\u04ff]/.test(s) ? ' lang="uk"' : '');
        const items = news.map((n) => `<li${foreign(n)}>${escape(n)}</li>`).join('');
        return `${paragraph(text)}${items && `<ul>${items}</ul>`}`;
      })
      .join('');
  const part = (title, body) => (body ? `<div><h3>${escape(title)}</h3>${body}</div>` : '');
  return [
    `<h2>${escape(t.forecast(f.probability))}</h2>`,
    paragraph(t.askedNow(day(f.until))),
    paragraph(f.story),
    part(t.changed, paragraph(f.changed)),
    points(f.reasons),
    part(t.under, paragraph(t.underNote) + points(f.undercurrents)),
    part(t.toPeace, paragraph(f.to_peace)),
    part(t.toWar, paragraph(f.to_war)),
  ].join('\n');
}

/** What search engines read about the site and its open data. */
function structured({ t, lang, war, index, site, url, description }) {
  const { stats, repo, forecast } = index;
  const data = {
    '@type': 'Dataset',
    name: t.dataset,
    description: `${t.read(stats.weighed)}. ${t.sample(stats.sources.length, stats.from, stats.to)}`,
    url,
    license: repo ? `${repo}/blob/main/LICENSE-DATA.md` : undefined,
    creator: repo ? { '@type': 'Person', name: new URL(repo).pathname.split('/')[1], url: repo } : undefined,
    temporalCoverage: `${stats.from}/${stats.to}`,
    dateModified: forecast?.created,
    isAccessibleForFree: true,
    distribution: {
      '@type': 'DataDownload',
      encodingFormat: 'text/csv',
      contentUrl: `${site}data/${conflictPath(war)}news.csv`,
    },
  };
  const page = {
    '@type': 'WebPage',
    name: t.title,
    description,
    url,
    inLanguage: lang,
    dateModified: forecast?.created,
    isPartOf: { '@type': 'WebSite', name: t.siteName, url: site },
  };
  // "<" could close the script element.
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': [page, data] }).replaceAll(
    '<',
    '\\u003c',
  );
}

const alternates = (site, war) => [
  ...LANGS.map((lang) => [lang, site + pagePath(lang, war)]),
  ['x-default', site + pagePath('en', war)], // for readers of any other language
];

/** @param {{ lang: string, war: string, index: object, titles: Map<string, string>, site: string }} options */
export function render(template, { lang, war, index, titles, site }) {
  const t = wordsIn(lang, war);
  const day = (date) => datesIn(lang).long(`${date}T12:00:00Z`);
  const f = index.forecast;
  const [before, number, after] = f
    ? t.verdict(t.chances(f.probability), day(f.until))
    : [t.noForecast, '', ''];
  const description = `${[before, number, after].filter(Boolean).join(' ')} ${t.descriptionEnd}`;
  const other = lang === 'en' ? 'uk' : 'en';
  const here = pagePath(lang, war);
  const url = site + here;
  const values = {
    lang,
    war,
    // On every page, also the first one: the address changes with the conflict, the place of the files does not.
    base: `<base href="${'../'.repeat(here.split('/').length - 1) || './'}" />`,
    title: escape(t.title),
    siteName: escape(t.siteName),
    description: escape(description),
    url,
    site,
    locale: t.locale,
    otherLocale: wordsIn(other, war).locale,
    alternates: alternates(site, war)
      .map(([l, href]) => `<link rel="alternate" hreflang="${l}" href="${href}" />`)
      .join('\n    '),
    structured: structured({ t, lang, war, index, site, url, description }),
    font: lang === 'en' ? 'latin' : 'cyrillic',
    other,
    toOther: pagePath(other, war) || './',
    toUkraine: pagePath(lang, 'ukraine') || './',
    toCuba: pagePath(lang, 'cuba'),
    ukraineHere: war === 'ukraine' ? 'aria-current="page"' : '',
    cubaHere: war === 'cuba' ? 'aria-current="page"' : '',
    verdict: `${escape(before)} <strong>${escape(number)}</strong> ${escape(after)}`,
    lead: escape(t.lead('all', index.windowDays)),
    forecast: forecastText(f, t, day, titles),
  };
  return translate(template, lang).replace(/\{\{(\w+)\}\}/g, (_, name) => {
    if (!(name in values)) throw new Error(`page.html: {{${name}}}`);
    return values[name];
  });
}

/** @param {{ war: string, changed: string }[]} conflicts when the forecast of each last changed */
export function sitemap(site, conflicts) {
  const urls = conflicts.flatMap(({ war, changed }) =>
    LANGS.map((lang) => {
      const links = alternates(site, war)
        .map(([l, href]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${href}"/>\n`)
        .join('');
      const date = changed ? `    <lastmod>${changed}</lastmod>\n` : '';
      return `  <url>\n    <loc>${site}${pagePath(lang, war)}</loc>\n${date}${links}  </url>\n`;
    }),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('')}</urlset>
`;
}

/**
 * What an AI agent needs to find the estimate, quote it correctly and reach the data.
 * @param {{ war: string, index: object }[]} conflicts with their English index
 */
export function forAgents(site, conflicts) {
  const day = datesIn('en').long;
  const en = conflicts.map(({ war, index }) => ({
    war,
    index,
    t: wordsIn('en', war),
    uk: wordsIn('uk', war),
  }));
  const estimates = en.map(({ war, index: { forecast: f, stats }, t }) => {
    const said = f
      ? `${t.verdict(t.chances(f.probability), day(`${f.until}T12:00:00Z`)).join(' ')} Estimated on ${day(f.created)} by ${f.model}.`
      : t.noForecast;
    return `- [${t.title}](${site}${pagePath('en', war)}): ${said} AI has read ${stats.weighed} news items, ${stats.from} to ${stats.to}.`;
  });
  const data = en.map(({ war, t }) => {
    const from = `${site}data/${conflictPath(war)}`;
    return `- [${t.dataset}, estimates as JSON](${from}en/index.json): the current estimate in "forecast" with its reasons, earlier ones in "history"
- [${t.dataset}, all items as CSV](${from}news.csv): date, source, pan, weight, summary in Ukrainian, link to the original`;
  });
  const repo = en[0]?.index.repo;
  return `# Scales of Peace (Терези миру)

> A pet research project, open to everyone, in which AI weighs official news about a conflict and estimates the chance of a ceasefire or a deal. Every news item is a grain on the scales, with a link to its source. In Ukrainian and English.

The numbers are estimates by a language model, not facts, not a poll and not a statement by any government. They change when a new estimate is made, so quote one with its date and a link to the page. Estimates for past years were made in hindsight. The study covers a sample of the news and does not verify what the sources say. It is not a source for air raid alerts or safety advice.

## Current estimates

${estimates.join('\n')}

## In Ukrainian

${en.map(({ war, uk }) => `- [${uk.title}](${site}${pagePath('uk', war)})`).join('\n')}

## Data

${data.join('\n')}
${
  repo
    ? `
## About the study

- [Methodology](${repo}/blob/main/docs/methodology.md): sources, weights, how estimates are made, limits (in Ukrainian, abstract in English)
- [Disclaimer](${repo}/blob/main/DISCLAIMER.md): what the estimates can and cannot be used for
- [Licences](${repo}/blob/main/LICENSE-DATA.md): labels, weights, summaries and estimates are CC BY 4.0; headlines and news texts belong to their publishers
- [Source code and benchmark of language models](${repo})
`
    : ''
}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const site = (process.env.SITE_URL || configOf('ukraine').site).replace(/\/*$/, '/');
  const template = fs.readFileSync(path.join(ROOT, 'src', 'page.html'), 'utf8');
  const read = (...p) => JSON.parse(fs.readFileSync(path.join(SITE, 'data', ...p), 'utf8'));
  const built = CONFLICTS.filter((war) =>
    fs.existsSync(path.join(SITE, 'data', conflictPath(war), 'index.json')),
  );
  const changes = built.map((war) => {
    for (const lang of LANGS) {
      const from = path.join(conflictPath(war), lang === 'en' ? 'en' : '');
      const index = read(from, 'index.json');
      const titles = new Map(index.years.flatMap((y) => read(from, `${y}.json`).map((n) => [n.id, n.title])));
      const file = path.join(SITE, pagePath(lang, war), 'index.html');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, render(template, { lang, war, index, titles, site }));
    }
    return { war, changed: read(conflictPath(war), 'index.json').forecast?.created };
  });
  const english = built.map((war) => ({ war, index: read(conflictPath(war), 'en', 'index.json') }));
  fs.writeFileSync(path.join(SITE, 'llms.txt'), forAgents(site, english));
  fs.writeFileSync(path.join(SITE, 'sitemap.xml'), sitemap(site, changes));
  fs.writeFileSync(path.join(SITE, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site}sitemap.xml\n`);
  console.log(`Сторінки: ${built.length * LANGS.length}, карта сайту для ${site}`);
}
