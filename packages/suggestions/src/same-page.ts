import type { TabSnapshot } from './tab-snapshot';

/** Params that only say where a visit came from. */
const TRACKING_PARAM =
  /^(utm_.*|fbclid|gclid|dclid|gbraid|wbraid|msclkid|yclid|mc_[ce]id|igshid|igsh|_ga|_gl|_hs.*|usp)$/i;

/** Params that usually pick which page, video, search or item is shown. */
const PAGE_PARAM =
  /^(.*id|v|q|query|search.*|s|k|keywords?|term|p|page|list|url|u|file|path|doc|article|post|story|item|product|sku|category|cat|tags?|topic|name|title|user|date)$/i;

/**
 * A key that tabs share only if they could be the same page. Undefined if the tab isn't a web page.
 *
 * Merging closes tabs, so this is strict. Missing a merge costs little, but a wrong one loses a
 * page. The key has the site, the path, the title, and any params or fragment that look like they
 * pick the content. Other params, such as `?view=print`, are left for the model to judge.
 */
export function samePageKey({ url, title }: TabSnapshot): string | undefined {
  if (!URL.canParse(url)) return undefined;
  const { protocol, origin, pathname, searchParams, hash } = new URL(url);
  if (protocol !== 'https:' && protocol !== 'http:') return undefined;

  const pageParams: string[] = [];
  searchParams.forEach((value, name) => {
    if (picksContent(name, value)) pageParams.push(JSON.stringify([name, value]));
  });
  // Sites add an unread count, such as "(3) Inbox".
  const plainTitle = title.replace(/^\(\d+\+?\)\s*/, '').trim();
  return JSON.stringify([origin, pathname, pageParams.toSorted(), pageFragment(hash), plainTitle]);
}

function picksContent(name: string, value: string): boolean {
  if (TRACKING_PARAM.test(name)) return false;
  // A number in a param we don't know is often an id.
  return PAGE_PARAM.test(name) || /\d/.test(value);
}

/** Web apps put routes and settings in the fragment. A plain `#section` is a place on the page. */
function pageFragment(hash: string): string {
  // Everything after `:~:` is a browser instruction, such as which text to highlight.
  const fragment = hash.replace(/:~:.*$/, '');
  return /[/!=]/.test(fragment) ? fragment : '';
}
