// Reading Telegram channels and RSS feeds, and saving posts as Markdown.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { NEWS, config, dayOf, quote, toMd, newsBody } from './lib.mjs';

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
export const MAX_PAGES = 60;
// Broad sources write about everything; keep only what concerns the war.
export const TOPIC =
  /укра[їи]н|ukrain|росі|росси|russia|kyiv|київ|киев|перемир|мирн|переговор|ceasefire|peace talk|санкц|всу|зсу|putin|путін|путин|zelensk|зеленськ|зеленск|zaporizhzh|запоріз/i;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (i >= 2) throw e;
      await sleep(1500 * (i + 1));
    }
  }
}

const NAMED = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  laquo: '«',
  raquo: '»',
  mdash: '—',
  ndash: '–',
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
};
const decode = (s) =>
  s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] !== '#') return NAMED[e] ?? m;
    const c = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1);
    return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : '';
  });
const strip = (h) =>
  decode(h.replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, ''))
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

export async function telegramPage(channel, before) {
  const html = await get(`https://t.me/s/${channel}${before ? `?before=${before}` : ''}`);
  const items = [],
    marks = [];
  for (const b of html.split('tgme_widget_message_wrap').slice(1)) {
    const id = b.match(/data-post="[^"/]+\/(\d+)"/)?.[1];
    const time = b.match(/<time[^>]*datetime="([^"]+)"/)?.[1];
    if (!id || !time) continue;
    marks.push({ id: +id, t: Date.parse(time) });
    const body = b.match(/<div class="tgme_widget_message_text js-message_text[^>]*>([\s\S]*?)<\/div>/)?.[1];
    if (!body) continue;
    const text = strip(body);
    items.push({
      url: `https://t.me/${channel}/${id}`,
      published: new Date(time).toISOString(),
      title: text.split('\n')[0].slice(0, 160),
      text,
    });
  }
  // An existing channel always shows posts: none means that the preview is off or Telegram changed its page.
  if (!marks.length && !before) throw new Error('жодного допису на сторінці каналу');
  return { items, marks };
}

export async function telegram(src, since) {
  const items = [];
  let before = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const p = await telegramPage(src.channel, before);
    items.push(...p.items);
    const minId = Math.min(...p.marks.map((m) => m.id));
    if (!p.marks.length || Math.min(...p.marks.map((m) => m.t)) < since || minId <= 1) break;
    before = minId;
    await sleep(250);
  }
  return items;
}

export async function rss(src) {
  const xml = await get(src.url);
  if (!/<(rss|feed|rdf:RDF)[\s>]/.test(xml)) throw new Error('замість стрічки прийшло щось інше');
  const tag = (b, t) => {
    const v = b.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1] ?? '';
    return v.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');
  };
  return [...xml.matchAll(/<item[ >][\s\S]*?<\/item>/g)].map(([b]) => {
    let title = strip(decode(tag(b, 'title')));
    // Google News adds the name of the publisher, and "Інтерфакс-Україна" would make every headline about Ukraine.
    const publisher = strip(decode(tag(b, 'source')));
    if (publisher && title.endsWith(` - ${publisher}`)) title = title.slice(0, -publisher.length - 3);
    else if (src.titleOnly) title = title.replace(/ - [^-]{2,60}$/, '');
    const desc = src.titleOnly ? '' : strip(decode(tag(b, 'description')));
    const t = Date.parse(tag(b, 'pubDate'));
    return {
      url: decode(tag(b, 'link')).trim(),
      published: isNaN(t) ? '' : new Date(t).toISOString(),
      title,
      text: desc ? `${title}\n\n${desc}` : title,
    };
  });
}

// Loud channels must not outweigh quiet ones: each source has a daily limit,
// and the kept posts are spread evenly over the day instead of hand-picked.
export function thin(items, limit) {
  if (items.length <= limit) return items;
  if (limit <= 0) return [];
  if (limit === 1) return [items[0]];
  return Array.from({ length: limit }, (_, i) => items[Math.round((i * (items.length - 1)) / (limit - 1))]);
}

export function save(src, i, seen) {
  if (seen.has(i.url)) return false;
  seen.add(i.url);
  const id = `${src.id}-${crypto.createHash('sha1').update(i.url).digest('hex').slice(0, 10)}`;
  const dir = path.join(NEWS, dayOf(i.published));
  fs.mkdirSync(dir, { recursive: true });
  const meta = {
    id,
    source: src.id,
    source_name: src.name,
    group: src.group,
    published: i.published,
    url: i.url,
    title: i.title,
    pan: '',
    weight: 0,
  };
  fs.writeFileSync(
    path.join(dir, `${id}.md`),
    toMd(
      meta,
      newsBody({
        original: quote(i.text, (config.open && config.groups[src.group]?.openText) || 1500),
        url: i.url,
      }),
    ),
  );
  return true;
}
