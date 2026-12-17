/** Asks for access to one server. Call it first in a click handler, or Chrome refuses. */
export function requestServerAccess(baseUrl: string): Promise<boolean> {
  return browser.permissions.request({ origins: [accessPattern(baseUrl)] });
}

/** Whether the user has allowed access to a server. */
export function hasServerAccess(baseUrl: string): Promise<boolean> {
  return browser.permissions.contains({ origins: [accessPattern(baseUrl)] });
}

/**
 * Gives up access to every server except those in use: the text model's and the decision model's.
 * Pass nothing to give up all of them.
 */
export async function dropOtherServerAccess(...inUse: (string | undefined)[]): Promise<void> {
  const keep = new Set(inUse.flatMap((address) => (address ? [accessPattern(address)] : [])));
  const { origins = [] } = await browser.permissions.getAll();
  const unused = origins.filter((origin) => !keep.has(origin));
  // Chrome rejects removal of access that the manifest requires, so each one is tried alone.
  await Promise.allSettled(
    unused.map((origin) => browser.permissions.remove({ origins: [origin] })),
  );
}

function accessPattern(baseUrl: string): string {
  return `${new URL(baseUrl).origin}/*`;
}
