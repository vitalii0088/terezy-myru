// What lies on the scales in each view, and how big each grain is.
// Shared by the page and by scripts/piles.mjs, which works out where the grains come to rest.
export const PAN_R = 1.16;
export const PAN_D = 0.46;

/** The inside of a pan as [radius, height] points from its centre to the rim. */
export function bowlProfile(n = 14) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const r = (i / n) * PAN_R;
    return [r, -PAN_D * (1 - (r / PAN_R) ** 2.3)];
  });
}

/** The yearly files a view needs. A view is "all", "now" (the last days) or a year. */
export function filesOf(view, years) {
  if (view === 'all') return years;
  return view === 'now' ? years.slice(-2) : [view];
}

/** Keeps the news of one view. "floor" names the views in which a neutral item lies on the floor. */
export function newsOf(view, news) {
  const mark = { all: 'a', now: 'n' }[view] ?? 'y';
  return news.filter((n) => {
    if (n.pan === 'neutral') return n.floor.includes(mark);
    return view === 'now' ? n.recent : n.even;
  });
}

export const massOf = (n, groups) => n.w * (groups[n.group]?.trust ?? 1);

/** Radius of a grain of mass 1: the heavier the fuller pan, the finer the sand. */
export function unitRadius(news, groups) {
  const sum = { war: 0, peace: 0 };
  for (const n of news) if (n.pan in sum) sum[n.pan] += massOf(n, groups);
  return Math.min(0.085, Math.max(0.017, Math.cbrt(0.125 / Math.max(sum.war, sum.peace, 1))));
}

/** The order in which grains fall: by the date of the news. */
export const pourOrder = (news) =>
  news.filter((n) => n.pan !== 'neutral').sort((a, b) => a.at.localeCompare(b.at));
