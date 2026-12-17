import type { TabSnapshot } from './tab-snapshot';

/** Params that only say where a visit came from. */
const TRACKING_PARAM =
  /^(utm_.*|fbclid|gclid|dclid|gbraid|wbraid|msclkid|yclid|mc_[ce]id|igshid|igsh|_ga|_gl|_hs.*|usp)$/i;

/** Params that usually pick which page, video, search or item is shown. */
const PAGE_PARAM =
  /^(.*id|v|q|query|search.*|s|k|keywords?|term|p|page|list|url|u|file|path|doc|article|post|story|item|product|sku|category|cat|tags?|topic|name|title|user|date)$/i;

/** What a tab's address and title say about which page it shows. */
export interface PageIdentity {
  /** Tabs can only be the same page if this matches. */
  key: string;
  /** Params that might pick other content, such as `?view=print`. The model is asked about these. */
  unclearParams: Map<string, string>;
}

/**
 * Works out which page a tab shows. Undefined if the tab isn't a web page.
 *
 * Merging closes tabs, so this is strict. Missing a merge costs little, but a wrong one loses a
 * page. The key has the site, the path, the title, and any params or fragment that look like they
 * pick the content.
 */
export function identifyPage({ url, title }: TabSnapshot): PageIdentity | undefined {
  const address = readAddress(url);
  if (!address) return undefined;
  // Sites add an unread count, such as "(3) Inbox".
  const plainTitle = title.replace(/^\(\d+\+?\)\s*/, '').trim();
  return {
    key: JSON.stringify([...address.parts, plainTitle]),
    unclearParams: address.unclearParams,
  };
}

/**
 * Names the page at an address, for saving its topic. Leaves out the title, tracking, places on the
 * page and params that rarely change the content. Undefined if it isn't a web page.
 */
export function pageKey(url: string): string | undefined {
  const address = readAddress(url);
  return address && JSON.stringify(address.parts);
}

/** The parts of an address that pick the page, and the params that might. */
function readAddress(
  url: string,
): { parts: unknown[]; unclearParams: Map<string, string> } | undefined {
  if (!URL.canParse(url)) return undefined;
  const { protocol, origin, pathname, searchParams, hash } = new URL(url);
  if (protocol !== 'https:' && protocol !== 'http:') return undefined;

  const pageParams: string[] = [];
  const unclearParams = new Map<string, string>();
  searchParams.forEach((value, name) => {
    if (TRACKING_PARAM.test(name)) return;
    // A number in a param we don't know is often an id.
    if (PAGE_PARAM.test(name) || /\d/.test(value)) {
      pageParams.push(JSON.stringify([name, value]));
    } else {
      const earlier = unclearParams.get(name);
      unclearParams.set(name, earlier === undefined ? value : `${earlier}, ${value}`);
    }
  });
  return { parts: [origin, pathname, pageParams.toSorted(), pageFragment(hash)], unclearParams };
}

/** Web apps put routes and settings in the fragment. A plain `#section` is a place on the page. */
function pageFragment(hash: string): string {
  // Everything after `:~:` is a browser instruction, such as which text to highlight.
  const fragment = hash.replace(/:~:.*$/, '');
  return /[/!=]/.test(fragment) ? fragment : '';
}
