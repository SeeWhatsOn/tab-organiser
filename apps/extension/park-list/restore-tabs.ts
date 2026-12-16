import type { ParkList } from './park-list';

/** How a restore went. `stillListed` tabs opened but could not be taken off the list. */
export type RestoreCounts = { opened: number; failed: number; stillListed: number };

/**
 * Opens parked tabs one at a time, and takes each off the list once it is open. A tab that won't
 * open stays on the list. Pages that aren't on the list are skipped.
 */
export async function restoreTabs(
  urls: readonly string[],
  list: ParkList,
  openTab: (url: string) => Promise<unknown>,
): Promise<RestoreCounts> {
  const counts: RestoreCounts = { opened: 0, failed: 0, stillListed: 0 };
  const listed = new Set((await list.list([])).map(({ url }) => url));
  for (const url of urls.filter((each) => listed.has(each))) {
    try {
      await openTab(url);
    } catch {
      counts.failed += 1;
      continue;
    }
    counts.opened += 1;
    await list.remove(url).catch(() => {
      counts.stillListed += 1;
    });
  }
  return counts;
}
