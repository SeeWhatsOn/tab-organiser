const MAX_PATH_LENGTH = 60;

/**
 * The part of an address a prompt may show: the site and the start of the path. Params and
 * fragments are left out, because they can hold logins, share keys and other private values.
 */
export function shortAddress(url: string): string {
  if (!URL.canParse(url)) return '';
  const { hostname, pathname } = new URL(url);
  return hostname.replace(/^www\./, '') + pathname.slice(0, MAX_PATH_LENGTH);
}
