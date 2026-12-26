import type { OpenTab } from '../open-tabs/open-tab';
import { saveOpenTabsAsSession, sessionList } from '../sessions/chrome-sessions';
import { readTabsWithTasks } from '../tab-groups/sort-open-tabs';
import type { LoggedPage } from './activity-log';
import { pickTabsToSave } from './pick-groups';
import type { AutopilotRules } from './pick-tabs-to-park';
import type { ActionResult } from './run-autopilot';

/**
 * Saves one whole tab group as a session, then closes it. It checks the group again first, and does
 * nothing if any of its tabs must stay open. Fails, with nothing closed, if it can't be saved.
 */
export async function saveOpenGroup(
  tabIds: readonly number[],
  rules: AutopilotRules,
  at: number,
): Promise<ActionResult> {
  const { saveAfterMs } = rules;
  const picked = pickTabsToSave(await readTabsWithTasks(), rules, at);
  const [first] = picked.filter(({ id }) => tabIds.includes(id));
  if (first?.groupId === undefined || saveAfterMs === undefined) return { done: [] };
  const tabs = picked.filter(({ groupId }) => groupId === first.groupId);
  // Straight from Chrome, because our own reading of the tabs leaves out this extension's pages.
  const inGroup = await browser.tabs.query({ groupId: first.groupId });
  if (inGroup.length !== tabs.length) return { done: [] };

  const name = nameOfGroup(first);
  const { session, saved, backUpError } = await saveOpenTabsAsSession(
    tabs.map(({ id }) => id),
    name,
    {
      now: at,
      whole: true,
      keepActive: true,
      unusedSince: at - saveAfterMs,
      task: name,
      needsTitle: !first.groupTitle,
    },
  );
  return {
    done: saved.map(({ url, title }) => ({
      url,
      title,
      group: name,
      ...(session && { sessionId: session.id }),
    })),
    ...(backUpError !== undefined && { problem: `Not copied to bookmarks: ${backUpError}` }),
  };
}

/** The group's name. One without a name goes by its first page. */
export function nameOfGroup({ groupTitle, title, url }: OpenTab): string {
  return groupTitle || title.trim() || url;
}

/** Of the pages a run planned to group or save, those that it did, for a run that was cut off. */
export async function findGroupedAndSaved(at: number, pages: LoggedPage[]): Promise<LoggedPage[]> {
  const tabs = await readTabsWithTasks();
  const sessions = (await sessionList.list()).filter(({ savedAt }) => savedAt === at);
  return pages.flatMap((page): LoggedPage[] => {
    const openTabs = tabs.filter(({ url }) => url === page.url);
    if (page.action === 'group') {
      const isGrouped = openTabs.some(({ groupTitle }) => groupTitle && groupTitle === page.group);
      return isGrouped ? [page] : [];
    }
    // Saved, but not closed before the run was cut off.
    if (page.action !== 'save' || openTabs.length > 0) return [];
    return sessions
      .filter((session) => session.pages.some(({ url }) => url === page.url))
      .map(({ id }) => ({ ...page, sessionId: id }));
  });
}
