import { isSameTask } from '@tab-organiser/suggestions';
import type { ParkedTab } from '../../park-list/park-list';
import type { RestoreCounts } from '../../park-list/restore-tabs';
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

/** What an undo of the whole run would act on: parked tabs, groups and saved groups still left. */
export function leftToUndo(run: LoggedRun, parkedTabs: readonly ParkedTab[]): LoggedPage[] {
  const parked = new Set(whatIsLeft(run, parkedTabs));
  return run.pages.filter((page) => (isParked(page) ? parked.has(page.url) : canUndo(page)));
}

/** The Chrome calls that undoing groups and saved groups needs, so tests can pass a fake. */
export type UndoGroupsApi = {
  readTabs(): Promise<{ id: number; url: string; groupTitle?: string }[]>;
  ungroup(tabIds: number[]): Promise<void>;
  /** Opens pages as one tab group, and returns those that opened. */
  reopen(urls: string[], group: string, sessionId: string | undefined): Promise<string[]>;
};

/**
 * Takes the tabs a run grouped out of that group, if they are still in it. `gone` pages were closed,
 * moved or changed by the user, so nothing is left to undo for them.
 */
export async function undoGroups(
  run: LoggedRun,
  { readTabs, ungroup }: Pick<UndoGroupsApi, 'readTabs' | 'ungroup'>,
): Promise<{ undone: LoggedPage[]; ungrouped: number; gone: number }> {
  const grouped = run.pages.filter((page) => page.action === 'group' && canUndo(page));
  if (grouped.length === 0) return { undone: [], ungrouped: 0, gone: 0 };
  const tabs = await readTabs();
  const tabsOf = ({ url, group }: LoggedPage) =>
    tabs.filter((tab) => url === tab.url && isSameTask(group, tab.groupTitle));
  const tabIds = [...new Set(grouped.flatMap(tabsOf).map(({ id }) => id))];
  if (tabIds.length > 0) await ungroup(tabIds);
  const gone = grouped.filter((page) => tabsOf(page).length === 0).length;
  return { undone: grouped, ungrouped: tabIds.length, gone };
}

/**
 * Opens the groups a run saved again. Pages that are open already are skipped, and the sessions
 * stay saved. Returns what is undone, without the pages that would not open.
 */
export async function undoSaves(
  run: LoggedRun,
  { readTabs, reopen }: Pick<UndoGroupsApi, 'readTabs' | 'reopen'>,
): Promise<{ undone: LoggedPage[]; opened: number; failed: number }> {
  const saved = run.pages.filter((page) => page.action === 'save' && canUndo(page));
  const result = { undone: [] as LoggedPage[], opened: 0, failed: 0 };
  if (saved.length === 0) return result;
  const openUrls = new Set((await readTabs()).map(({ url }) => url));
  const groups = new Map<string, LoggedPage[]>();
  for (const page of saved) {
    const key = JSON.stringify([page.sessionId, page.group]);
    groups.set(key, [...(groups.get(key) ?? []), page]);
  }
  for (const pages of groups.values()) {
    const [{ group = '', sessionId } = {}] = pages;
    const closed = pages.filter(({ url }) => !openUrls.has(url)).map(({ url }) => url);
    const opened = closed.length > 0 ? await reopen(closed, group, sessionId) : [];
    result.opened += opened.length;
    result.failed += closed.length - opened.length;
    result.undone.push(...pages.filter(({ url }) => openUrls.has(url) || opened.includes(url)));
  }
  return result;
}

// Clicking a sleeping tab wakes it, so sleeping needs no undo.
function canUndo({ action, isUndone }: LoggedPage): boolean {
  return (action === 'group' || action === 'save') && !isUndone;
}
