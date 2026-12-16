/**
 * Reads a site the user typed, such as `example.com` or a pasted link, as a plain host name.
 * Drops the path, port, `www.` and `*.`. Returns undefined if there is no host name in it.
 */
export function parseSite(text: string): string | undefined {
  const site = text.trim().toLowerCase();
  const host = hostOf(site.includes('://') ? site : `https://${site.replace(/^\*\./, '')}`);
  return host?.replace(/^www\./, '') || undefined;
}

/** Makes a check for whether a URL is on one of the sites or their subdomains. */
export function createSiteMatcher(sites: string[]): (url: string) => boolean {
  const hosts = sites.flatMap((site) => parseSite(site) ?? []);
  return (url) => {
    const host = hostOf(url);
    if (!host) return false;
    return hosts.some(
      // A one-word name is matched exactly, so `com` can't protect every .com site.
      (site) => host === site || (site.includes('.') && host.endsWith(`.${site}`)),
    );
  };
}

function hostOf(url: string): string | undefined {
  try {
    return new URL(url).hostname.replace(/\.$/, '');
  } catch {
    return undefined;
  }
}
