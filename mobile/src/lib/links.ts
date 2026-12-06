/**
 * The site's addresses, as places in the app.
 *
 * The server answers both the site and the app, and many answers carry an
 * address of the site: `href` on a card or a row, `redirect` on a 409 or a
 * 404. This is the one place that reads them. Nothing here draws or moves:
 * it says where an address leads, and the screens go there (`ui/go.ts`).
 *
 * An address that is not one of the site's own pages leads nowhere (`null`):
 * the app never opens what it does not know.
 */

export type Target =
  | { to: 'home' }
  /** A month's summary over the home screen (the site's `/?month_recap=2026-11`); `last`: the month that just closed. */
  | { to: 'recap'; month: string }
  /** `section`: a part of the month screen to stop at; `budgets`: its budgets, opened on this category. */
  | { to: 'month'; year?: number; month?: number; section?: string; budgets?: boolean; category?: string }
  /** `category`: the category its "by category" chart opens on (the site's `/months?cat=<id>#cat-trend`). */
  | { to: 'months'; category?: string }
  | { to: 'projects' }
  | { to: 'project'; id: string }
  | { to: 'project-edit'; id: string }
  | { to: 'project-new' }
  | { to: 'settings'; section?: string }
  /** A recurring transaction, opened for editing (the site's `/settings?series=<id>`). */
  | { to: 'series'; id: string }
  | { to: 'import' }
  | { to: 'onboarding' }
  | { to: 'login' }
  | { to: 'receipt'; txId: string };

const ID = /^[A-Za-z0-9_-]{1,64}$/;

function whole(text: string | null, min: number, max: number): number | undefined {
  if (!text || !/^\d{1,4}$/.test(text)) return undefined;
  const value = Number(text);
  return value >= min && value <= max ? value : undefined;
}

/** `a=1&b=2` → its values; a name given twice keeps the first. */
function query(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const pair of text.split('&')) {
    if (!pair) continue;
    const at = pair.indexOf('=');
    const name = at < 0 ? pair : pair.slice(0, at);
    let value = at < 0 ? '' : pair.slice(at + 1);
    try {
      value = decodeURIComponent(value.replace(/\+/g, ' '));
    } catch {
      continue;
    }
    if (!out.has(name)) out.set(name, value);
  }
  return out;
}

/**
 * Where one of the site's addresses leads in the app. `here` is the screen
 * the address was found on, for an address that is only a `#part` of it.
 */
export function linkTarget(href: string | null | undefined, here?: Target['to']): Target | null {
  if (typeof href !== 'string' || !href) return null;
  const hashAt = href.indexOf('#');
  const section = hashAt < 0 ? '' : href.slice(hashAt + 1);
  const beforeHash = hashAt < 0 ? href : href.slice(0, hashAt);
  if (section && !ID.test(section)) return null;

  // `#income-breakdown`: a part of the screen it was found on
  if (!beforeHash) {
    if (here === 'month') return section ? { to: 'month', section } : null;
    if (here === 'settings') return section ? { to: 'settings', section } : null;
    return null;
  }
  // Only the site's own paths: `/x`, never `//host/x` or `https://…`
  if (beforeHash[0] !== '/' || beforeHash[1] === '/') return null;

  const queryAt = beforeHash.indexOf('?');
  const path = queryAt < 0 ? beforeHash : beforeHash.slice(0, queryAt);
  const asked = query(queryAt < 0 ? '' : beforeHash.slice(queryAt + 1));
  const parts = path.split('/').filter(Boolean);
  const [first, second, third] = parts;

  if (parts.length === 0) {
    const recap = asked.get('month_recap') ?? '';
    const found = /^(\d{4})-(\d{1,2})$/.exec(recap);
    if (recap === 'last' || (found && Number(found[2]) >= 1 && Number(found[2]) <= 12)) return { to: 'recap', month: recap };
    return { to: 'home' };
  }

  if (first === 'month' && parts.length === 1) {
    const target: Target = { to: 'month' };
    const year = whole(asked.get('year') ?? null, 1970, 2100);
    const month = whole(asked.get('month') ?? null, 1, 12);
    // Half an address is not a month
    if (year !== undefined && month !== undefined) {
      target.year = year;
      target.month = month;
    }
    if (section) target.section = section;
    if (asked.get('budgets') === '1') {
      target.budgets = true;
      const category = asked.get('cat') ?? '';
      if (ID.test(category)) target.category = category;
    }
    return target;
  }
  if (first === 'months' && parts.length === 1) {
    const category = asked.get('cat') ?? '';
    return ID.test(category) ? { to: 'months', category } : { to: 'months' };
  }

  if (first === 'projects') {
    if (parts.length === 1) return { to: 'projects' };
    if (!ID.test(second)) return null;
    if (parts.length === 2) return second === 'new' ? { to: 'project-new' } : { to: 'project', id: second };
    if (parts.length === 3 && third === 'edit') return { to: 'project-edit', id: second };
    return null;
  }

  if (first === 'settings' && parts.length === 1) {
    const series = asked.get('series') ?? '';
    if (series) return ID.test(series) ? { to: 'series', id: series } : { to: 'settings' };
    return section ? { to: 'settings', section } : { to: 'settings' };
  }
  if (first === 'import' && parts.length === 1) return { to: 'import' };
  if (first === 'onboarding' && parts.length === 1) return { to: 'onboarding' };
  if (first === 'login' && parts.length === 1) return { to: 'login' };
  if (first === 'receipts' && parts.length === 2 && ID.test(second)) return { to: 'receipt', txId: second };
  return null;
}
