import type { ParkedTab } from '../park-list/park-list';
import type { RestoreCounts } from '../park-list/restore-tabs';
import type { LoggedPage, LoggedRun } from './activity-log';

/** How an undo went. `gone` tabs were already restored, removed or expired, or never closed. */
export type RunUndoCounts = RestoreCounts & { gone: number };

/**
 * The pages of a run that undo would bring back: those still parked since that run. Tabs it put to
 * sleep need no undo, because they are still open and wake when clicked.
 */
export function whatIsLeft({ at, pages }: LoggedRun, parkedTabs: readonly ParkedTab[]): string[] {
  // A page parked again since then belongs to that later park, so it stays.
  const parkedThen = new Set(
    parkedTabs.filter(({ parkedAt }) => parkedAt === at).map(({ url }) => url),
  );
  return pages
    .filter(isParked)
    .map(({ url }) => url)
    .filter((url) => parkedThen.has(url));
}

/** Undoes one run, by restoring the tabs from it that are still parked. */
export async function undoRun(
  run: LoggedRun,
  readParkedTabs: () => Promise<ParkedTab[]>,
  restore: (urls: string[]) => Promise<RestoreCounts>,
): Promise<RunUndoCounts> {
  const urls = whatIsLeft(run, await readParkedTabs());
  return { ...(await restore(urls)), gone: run.pages.filter(isParked).length - urls.length };
}

function isParked({ action }: LoggedPage): boolean {
  return action === 'park';
}
