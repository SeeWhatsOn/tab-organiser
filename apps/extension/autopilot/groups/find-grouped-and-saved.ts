import { isSameTask } from '@tab-organiser/suggestions';
import type { LoggedPage } from '../log/activity-log';

/** Of the pages a run planned to group or save, those that it did, for a run that was cut off. */
export function findGroupedAndSaved(
  at: number,
  pages: readonly LoggedPage[],
  tabs: readonly { url: string; groupTitle?: string }[],
  sessions: readonly { id: string; savedAt?: number; pages: readonly { url: string }[] }[],
): LoggedPage[] {
  return pages.flatMap((page): LoggedPage[] => {
    const openTabs = tabs.filter(({ url }) => url === page.url);
    if (page.action === 'group') {
      return openTabs.some(({ groupTitle }) => isSameTask(groupTitle, page.group)) ? [page] : [];
    }
    // Saved, but not closed before the run was cut off.
    if (page.action !== 'save' || openTabs.length > 0) return [];
    return sessions
      .filter(
        ({ savedAt, pages: inIt }) => savedAt === at && inIt.some(({ url }) => url === page.url),
      )
      .map(({ id }) => ({ ...page, sessionId: id }));
  });
}
