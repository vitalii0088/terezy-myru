// Small helpers for building the page.
import { lang } from './i18n.js';

export const $ = (id) => document.getElementById(id);

export function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

export function button(text, onclick, className) {
  const b = el('button', className, text);
  b.type = 'button';
  b.onclick = onclick;
  return b;
}

/** A link to another site, or null when the address is not a web address. */
export function link(text, href, className) {
  if (!/^https?:\/\//.test(href ?? '')) return null;
  const a = el('a', className, text);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

/** Wraps nodes in one element; empty places (null, undefined) are left out. */
export function wrap(tag, className, ...nodes) {
  const e = el(tag, className);
  e.append(...nodes.filter((n) => n != null));
  return e;
}

export const section = (title, ...nodes) => wrap('div', '', el('h3', '', title), ...nodes);

export function table(head, rows) {
  const line = (tag, cells) =>
    wrap('tr', '', ...cells.map((c) => wrap(tag, '', c instanceof Node ? c : String(c))));
  return wrap(
    'table',
    '',
    wrap('thead', '', line('th', head)),
    wrap('tbody', '', ...rows.map((cells) => line('td', cells))),
  );
}

/** News keeps its own language on the English page, so a screen reader must be told which one it is. */
export function inOwnWords(tag, text) {
  const e = el(tag, '', text);
  if (lang === 'en' && /[\u0400-\u04ff]/.test(text)) e.lang = 'uk';
  return e;
}
