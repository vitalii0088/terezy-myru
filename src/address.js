// The addresses of the pages: /, /en/, /cuba/ and /en/cuba/, each made by scripts/pages.mjs.
const root = new URL('.', document.baseURI); // the page says in <base> where the site begins

/** Keeps "still" (no motion), which is only used for pictures of the page. */
export function addressOf({ lang, war, view = 'all' }) {
  const url = new URL(`${lang === 'en' ? 'en/' : ''}${war === 'ukraine' ? '' : `${war}/`}`, root);
  if (new URLSearchParams(location.search).has('still')) url.searchParams.set('still', '');
  if (view !== 'all') url.searchParams.set('view', view);
  return url;
}

/** Which conflict and period the address in the browser names. */
export function readAddress() {
  const view = new URLSearchParams(location.search).get('view') ?? 'all';
  return {
    war: /(^|\/)cuba\//.test(location.pathname.slice(root.pathname.length)) ? 'cuba' : 'ukraine',
    view,
  };
}
